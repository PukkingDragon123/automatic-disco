// npm run desktop:icon: renders the app icon from the game's planet (electron/icon/icon.ts) in Electron and writes
// electron/build/icon.png (512), icon-256.png, icon.ico (16..256, PNG entries). Run once after changing the look;
// the outputs are committed. Linux needs a display (xvfb-run) and, as root, --no-sandbox.
'use strict';
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const log = (...a) => fs.writeSync(2, a.join(' ') + '\n');
const out = path.join(root, 'electron', 'build');
const seed = process.env.ODD_ICON_SEED || '31337';

/** an .ico holding PNG images (Vista+ reads PNG entries at every size) */
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = head.length;
  pngs.forEach(({ size, buf }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, e); head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3); head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(buf.length, e + 8); head.writeUInt32LE(off, e + 12);
    off += buf.length;
  });
  return Buffer.concat([head, ...pngs.map((p) => p.buf)]);
}

app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.whenReady().then(main).catch((e) => { log('icon render failed:', e?.stack ?? e); app.exit(1); });
async function main() {
log('[icon] ready');
const { createServer } = await import('vite');
const server = await createServer({ root, logLevel: 'warn', server: { port: 5182, strictPort: false, hmr: false } });
await server.listen();
log('[icon] vite up');
const url = `${server.resolvedUrls.local[0]}electron/icon/index.html?seed=${seed}${process.env.ODD_ICON_V ? '&v=' + encodeURIComponent(process.env.ODD_ICON_V) : ''}`;
const win = new BrowserWindow({ width: 560, height: 560, show: !!process.env.ODD_ICON_SHOW, webPreferences: { backgroundThrottling: false } });
win.webContents.on('console-message', (e) => log(`[icon ${e.level}] ${e.message}`));
await win.loadURL(url);
log('[icon] page loaded', url);
let res = null;
for (let i = 0; i < 400 && !res; i++) {
  res = await win.webContents.executeJavaScript('window.__icon ? window.__icon : window.__iconErr ? { err: window.__iconErr } : null');
  if (!res) await new Promise((r) => setTimeout(r, 250));
}
let code = 0;
if (!res || res.err) { log('icon render failed:', res?.err ?? 'timeout'); code = 1; }
else {
  // every look to ODD_ICON_LOOKS/<n>/ when asked; the first look is the icon
  const sets = process.env.ODD_ICON_LOOKS ? res.map((r, i) => [r, path.join(process.env.ODD_ICON_LOOKS, String(i))]) : [[res[0], out]];
  for (const [r, dir] of sets) {
    const png = (s) => Buffer.from(r[s].split(',')[1], 'base64');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'icon.png'), png(512));
    fs.writeFileSync(path.join(dir, 'icon-256.png'), png(256));
    fs.writeFileSync(path.join(dir, 'icon.ico'), ico([16, 24, 32, 48, 64, 128, 256].map((size) => ({ size, buf: png(size) }))));
    if (process.env.ODD_ICON_LOOKS) fs.writeFileSync(path.join(dir, 'icon-1024.png'), png(1024));
    log('icon', r.look, 'written to', dir);
  }
}
await server.close();
app.exit(code);
}
