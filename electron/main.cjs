// ODDWORLD desktop shell (Electron main process). Loads the Vite production build (dist/) through a privileged
// app:// scheme, so fetch(), module workers, WebAudio decoding and localStorage behave exactly as on a web origin
// (file:// would break them). One game view (a WebContentsView) lives in a window that is swapped between a framed
// one (windowed, fullscreen) and a frameless one (borderless) without reloading the game.
//   F11 / Alt+Enter   toggle fullscreen (back to windowed)
//   window.oddDesktop the preload's small API (electron/preload.cjs; src/desktop.ts types it for the game)
// Env (dev and tests only): ODD_DEV_URL load a dev server instead of dist/; ODD_LOG=1 echo the page console;
//   ODD_USERDATA=<dir> use another profile; ODD_SMOKE=<out.png> capture the page after ODD_SMOKE_MS (default 15000) and
//   quit (exit code 1 if the page logged errors).
// V9: one shell, two games. MERIDIAN's entry (electron/space/main.cjs) sets globalThis.__oddShell (its name, app id,
// app:// host, build folder and page) and requires this file; ODDWORLD runs it with the defaults below.
'use strict';
const { app, BaseWindow, WebContentsView, Menu, protocol, net, screen, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const SHELL = Object.assign({ title: 'ODDWORLD', appId: 'com.oddworld.game', host: 'oddworld', dist: 'dist', page: 'index.html' }, globalThis.__oddShell || {});
const TITLE = SHELL.title;
const BG = '#000000';
const SCHEME = 'app', HOST = SHELL.host, ORIGIN = `${SCHEME}://${HOST}`;
const DEV_URL = process.env.ODD_DEV_URL || '';
const DEV = !app.isPackaged;
const DIST = path.join(__dirname, '..', SHELL.dist);
const ICON = path.join(__dirname, SHELL.iconDir || 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
const MODES = ['windowed', 'borderless', 'fullscreen'];
const BASE_W = 1920, BASE_H = 1080, MIN_W = 1024, MIN_H = 600;
const LOG = !!process.env.ODD_LOG || !!process.env.ELECTRON_ENABLE_LOGGING || !!process.env.ODD_SMOKE;

// ------------------------------------------------------------------ before ready: identity, GPU, scheme, one instance
app.setName(TITLE); // userData: %APPDATA%\<TITLE> on Windows (localStorage saves live there, under "Local Storage")
if (process.env.ODD_USERDATA) app.setPath('userData', path.resolve(process.env.ODD_USERDATA));
if (process.platform === 'win32') app.setAppUserModelId(SHELL.appId);
// the discrete GPU on dual-GPU laptops; keep WebGL2 on hardware even for drivers Chromium blocklists
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
// vsync stays on: no disable-gpu-vsync / disable-frame-rate-limit, so frames lock to the display's refresh rate
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true },
}]);

if (!app.requestSingleInstanceLock()) { app.quit(); return; }
Menu.setApplicationMenu(null);

// ------------------------------------------------------------------ remembered window state
const STATE_FILE = () => path.join(app.getPath('userData'), 'window-state.json');
/** { mode, bounds (the windowed outer bounds), maximized } */
let state = { mode: 'windowed', bounds: null, maximized: false };
function loadState() {
  try {
    const s = JSON.parse(fs.readFileSync(STATE_FILE(), 'utf8'));
    if (MODES.includes(s.mode)) state.mode = s.mode;
    const b = s.bounds;
    if (b && [b.x, b.y, b.width, b.height].every(Number.isFinite) && b.width >= MIN_W / 2 && b.height >= MIN_H / 2) state.bounds = b;
    state.maximized = !!s.maximized;
  } catch { /* first run */ }
}
let saveTimer = null;
function saveState(now = false) {
  clearTimeout(saveTimer);
  const write = () => { try { fs.mkdirSync(path.dirname(STATE_FILE()), { recursive: true }); fs.writeFileSync(STATE_FILE(), JSON.stringify(state)); } catch (e) { console.error('window state', e); } };
  if (now) write(); else saveTimer = setTimeout(write, 400);
}
/** the display a rectangle is mostly on (the primary one for none) */
function displayOf(b) { return b ? screen.getDisplayMatching(b) : screen.getPrimaryDisplay(); }
/** the remembered windowed bounds if they are still on a screen, else 1920x1080 centred (clamped to the work area) */
function windowedBounds() {
  const b = state.bounds;
  if (b) {
    const w = displayOf(b).workArea;
    const visible = Math.min(b.x + b.width, w.x + w.width) - Math.max(b.x, w.x) >= 120 && Math.min(b.y + b.height, w.y + w.height) - Math.max(b.y, w.y) >= 80;
    if (visible) return { ...b, fresh: false };
  }
  const w = screen.getPrimaryDisplay().workArea;
  // a work area that cannot hold 1920x1080 plus the frame (a 1080p screen, or a scaled laptop): start maximized,
  // over a 16:9 window that fits (what un-maximizing returns to)
  const tooBig = w.width < BASE_W + 16 || w.height < BASE_H + 48;
  const width = tooBig ? Math.round(Math.min(w.width * 0.85, w.height * 0.85 * 16 / 9)) : BASE_W;
  const height = tooBig ? Math.round(width * 9 / 16) : BASE_H;
  return { x: Math.round(w.x + (w.width - width) / 2), y: Math.round(w.y + (w.height - height) / 2), width, height, fresh: true, tooBig };
}

// ------------------------------------------------------------------ app:// serves dist/
function serve(req) {
  const u = new URL(req.url);
  if (u.host !== HOST) return new Response('not found', { status: 404 });
  let rel = decodeURIComponent(u.pathname);
  if (rel === '/' || rel === '') rel = '/' + SHELL.page;
  const file = path.normalize(path.join(DIST, rel));
  if (!file.startsWith(DIST + path.sep)) return new Response('forbidden', { status: 403 });
  try { if (!fs.statSync(file).isFile()) throw 0; } catch { return new Response('not found', { status: 404 }); }
  return net.fetch(pathToFileURL(file).toString(), { bypassCustomProtocolHandlers: true });
}

// ------------------------------------------------------------------ the game view and its window
let view = null, win = null, mode = 'windowed', shown = false, quitting = false;
const errors = [];

function makeView() {
  view = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true,
      devTools: DEV, spellcheck: false, autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: true, v8CacheOptions: 'bypassHeatCheck',
    },
  });
  view.setBackgroundColor(BG);
  const wc = view.webContents;
  wc.setVisualZoomLevelLimits(1, 1).catch(() => {});
  wc.on('before-input-event', (e, inp) => {
    if (inp.type !== 'keyDown') return;
    const k = inp.key;
    if (k === 'F11' || (k === 'Enter' && inp.alt)) { e.preventDefault(); if (!inp.isAutoRepeat) setMode(mode === 'fullscreen' ? 'windowed' : 'fullscreen'); return; }
    if (DEV && (k === 'F12' || (k === 'I' && inp.control && inp.shift))) { e.preventDefault(); wc.toggleDevTools(); return; }
    if (DEV && k === 'F5') { e.preventDefault(); wc.reloadIgnoringCache(); }
  });
  // the game never leaves its own origin; links open in the system browser
  wc.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  wc.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN + '/') && !(DEV_URL && url.startsWith(DEV_URL))) e.preventDefault(); });
  wc.on('render-process-gone', (_e, d) => { console.error('renderer gone:', d.reason); if (!quitting && d.reason !== 'clean-exit') setTimeout(() => wc.reload(), 500); });
  wc.on('console-message', (ev) => {
    const lvl = ev.level, msg = ev.message;
    if (lvl === 'error') errors.push(msg);
    if (LOG) console.log(`[page ${lvl}] ${msg}${lvl === 'error' && ev.sourceId ? ` (${ev.sourceId}:${ev.lineNumber})` : ''}`);
  });
  wc.on('preload-error', (_e, p, err) => { errors.push('preload: ' + err); console.error('preload error', p, err); });
  wc.once('dom-ready', reveal);
  return view;
}

function makeWindow(m) {
  const frameless = m === 'borderless';
  const wb = windowedBounds();
  // fullscreen opens over the windowed bounds, so leaving it lands back in the window
  const b = frameless ? displayOf(state.bounds).bounds : wb;
  const fresh = !frameless && wb.fresh && !wb.tooBig, wantMax = !frameless && (wb.tooBig || (state.maximized && !wb.fresh));
  const w = new BaseWindow({
    title: TITLE, icon: fs.existsSync(ICON) ? ICON : undefined, backgroundColor: BG, show: false,
    ...(fresh ? { center: true } : { x: b.x, y: b.y }), width: b.width, height: b.height, useContentSize: fresh,
    minWidth: MIN_W, minHeight: MIN_H, frame: !frameless, resizable: !frameless, maximizable: !frameless,
    fullscreen: m === 'fullscreen', fullscreenable: true, autoHideMenuBar: true,
  });
  w.removeMenu?.();
  w.contentView.addChildView(view);
  const fit = () => { if (w.isDestroyed()) return; const c = w.getContentBounds(); view.setBounds({ x: 0, y: 0, width: c.width, height: c.height }); };
  fit();
  w.on('resize', fit);
  w.on('enter-full-screen', () => { fit(); if (w === win && mode !== 'fullscreen') { mode = 'fullscreen'; changed(); } });
  let maxPending = wantMax && m === 'fullscreen';
  w.on('leave-full-screen', () => {
    fit();
    if (maxPending) { maxPending = false; if (!w.isMaximized()) w.maximize(); }
    if (w === win && mode === 'fullscreen') { mode = 'windowed'; changed(); }
  });
  const remember = () => {
    if (w !== win || mode !== 'windowed' || w.isFullScreen() || w.isMinimized()) return;
    state.maximized = w.isMaximized();
    if (!state.maximized) state.bounds = w.getNormalBounds();
    saveState();
  };
  if (!frameless) { w.on('resized', remember); w.on('moved', remember); w.on('maximize', remember); w.on('unmaximize', remember); }
  w.on('close', () => { if (w === win) { remember(); quitting = true; saveState(true); } });
  w.on('closed', () => { if (w === win) app.quit(); });
  w.on('focus', () => { if (w === win && !view.webContents.isDestroyed()) view.webContents.focus(); });
  if (m === 'windowed' && wantMax) w.maximize();
  return w;
}

function reveal() {
  if (shown || !win || win.isDestroyed()) return;
  shown = true; win.show(); win.focus(); view.webContents.focus();
}

function changed() {
  state.mode = mode; saveState();
  if (view && !view.webContents.isDestroyed()) view.webContents.send('odd:display-mode', mode);
}

/** move the game to a display mode; frame changes swap the window, the game view (and the running game) stays */
function setMode(next) {
  if (!MODES.includes(next) || !win || next === mode) return mode;
  const frameless = (m) => m === 'borderless';
  if (frameless(next) === frameless(mode)) {
    // windowed <-> fullscreen on the framed window
    win.setFullScreen(next === 'fullscreen');
  } else {
    const old = win;
    if (mode === 'windowed' && !old.isFullScreen() && !old.isMinimized()) { state.maximized = old.isMaximized(); if (!state.maximized) state.bounds = old.getNormalBounds(); }
    // the new window opens on the display the old one is on
    const here = displayOf(old.getBounds());
    if (!state.bounds || displayOf(state.bounds).id !== here.id) {
      const wa = here.workArea, width = Math.min(BASE_W, wa.width), height = Math.min(BASE_H, wa.height);
      state.bounds = { x: Math.round(wa.x + (wa.width - width) / 2), y: Math.round(wa.y + (wa.height - height) / 2), width, height };
    }
    old.contentView.removeChildView(view);
    win = makeWindow(next);
    win.show(); win.focus(); view.webContents.focus();
    old.destroy();
  }
  mode = next; changed();
  return mode;
}

// ------------------------------------------------------------------ the bridge (preload.cjs)
ipcMain.on('odd:init', (e) => { e.returnValue = { version: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome, platform: process.platform, mode, modes: MODES }; });
ipcMain.handle('odd:set-display-mode', (_e, m) => setMode(String(m)));
ipcMain.on('odd:quit', () => { quitting = true; app.quit(); });

app.on('second-instance', () => { if (!win || win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { quitting = true; saveState(true); });

app.whenReady().then(() => {
  protocol.handle(SCHEME, serve);
  loadState();
  mode = state.mode;
  makeView();
  win = makeWindow(mode);
  setTimeout(reveal, 3000); // a slow first load still shows the (black) window
  view.webContents.loadURL(DEV_URL || `${ORIGIN}/${SHELL.page}`);
  if (process.env.ODD_SMOKE) smoke(process.env.ODD_SMOKE, Number(process.env.ODD_SMOKE_MS || 15000));
});

// ------------------------------------------------------------------ headless check (tests only)
function smoke(out, ms) {
  setTimeout(async () => {
    try {
      const wc = view.webContents;
      const info = await wc.executeJavaScript(`({ title: document.title, url: location.href, desktop: !!window.oddDesktop && { version: oddDesktop.version, mode: oddDesktop.getDisplayMode() }, canvas: (() => { const c = document.getElementById('view'); return c ? [c.width, c.height] : null; })(), ui: document.getElementById('ui')?.childElementCount ?? 0, ls: (() => { try { const k = 'oddworld.desktop.probe'; const n = Number(localStorage.getItem(k) || 0) + 1; localStorage.setItem(k, String(n)); return n; } catch (e) { return String(e); } })() })`);
      const img = await wc.capturePage();
      fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
      fs.writeFileSync(out, img.toPNG());
      console.log('[smoke]', JSON.stringify({ ...info, userData: app.getPath('userData'), mode, size: img.getSize(), errors: errors.length }));
      for (const e of errors) console.log('[smoke error]', e);
      // the frame swap (windowed -> borderless -> windowed) keeps the running page
      if (process.env.ODD_SMOKE_SWAP !== '0') {
        const wait = (t) => new Promise((r) => setTimeout(r, t));
        await wc.executeJavaScript('window.__swapProbe = performance.now(); 1');
        const m1 = await wc.executeJavaScript("oddDesktop.setDisplayMode('borderless')");
        await wait(2500);
        const b1 = win.getBounds(), frame1 = view.getBounds();
        fs.writeFileSync(out.replace(/\.png$/, '') + '-borderless.png', (await wc.capturePage()).toPNG());
        const m2 = await wc.executeJavaScript("oddDesktop.setDisplayMode('windowed')");
        await wait(1500);
        const kept = await wc.executeJavaScript('typeof window.__swapProbe === "number" && performance.now() > window.__swapProbe');
        console.log('[smoke swap]', JSON.stringify({ m1, m2, borderlessBounds: b1, viewBounds: frame1, pageKept: kept, mode: await wc.executeJavaScript('oddDesktop.getDisplayMode()'), windowed: win.getBounds(), errors: errors.length }));
      }
      process.exitCode = errors.length ? 1 : 0;
    } catch (e) { console.error('[smoke] failed', e); process.exitCode = 2; }
    // leave through the page's own bridge (oddDesktop.quit), as the game's QUIT does
    setTimeout(() => { console.log('[smoke] bridge quit did not exit'); process.exitCode = 3; app.quit(); }, 4000).unref();
    view.webContents.executeJavaScript('window.oddDesktop.quit()').catch(() => app.quit());
  }, ms);
}
