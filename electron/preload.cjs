// ODDWORLD desktop bridge: the only thing the game sees of Electron (sandboxed, context-isolated).
//   window.oddDesktop.version            the app version (package.json)
//   window.oddDesktop.quit()             quit to the desktop (saves the window state; localStorage is flushed on exit)
//   window.oddDesktop.getDisplayMode()   'windowed' | 'borderless' | 'fullscreen' (sync, kept current)
//   window.oddDesktop.setDisplayMode(m)  switch modes; resolves with the mode now in force
//   window.oddDesktop.onDisplayMode(fn)  called on every change (F11, Alt+Enter, setDisplayMode); returns an unsubscribe
// The browser build has no window.oddDesktop: always call through a guard (src/desktop.ts).
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const init = ipcRenderer.sendSync('odd:init');
let mode = init.mode;
const fns = new Set();
ipcRenderer.on('odd:display-mode', (_e, m) => {
  mode = m;
  for (const f of fns) { try { f(m); } catch (err) { console.error('oddDesktop.onDisplayMode listener', err); } }
});

contextBridge.exposeInMainWorld('oddDesktop', Object.freeze({
  version: init.version,
  electron: init.electron,
  chrome: init.chrome,
  platform: init.platform,
  modes: init.modes.slice(),
  quit: () => ipcRenderer.send('odd:quit'),
  getDisplayMode: () => mode,
  setDisplayMode: (m) => ipcRenderer.invoke('odd:set-display-mode', String(m)).then((now) => (mode = now)),
  onDisplayMode: (fn) => { if (typeof fn !== 'function') return () => {}; fns.add(fn); return () => { fns.delete(fn); }; },
}));
