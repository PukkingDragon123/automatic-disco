// MERIDIAN desktop shell (V9 section 3): the space game's Electron entry. The same shell as ODDWORLD's
// (electron/main.cjs: the app:// scheme, the window modes, the preload bridge) with MERIDIAN's identity: its own
// app id and name (userData %APPDATA%\MERIDIAN, so its saves never meet ODDWORLD's), app://meridian/space.html, and
// the Vite build in dist-space/ (npm run space:build | space:win).
'use strict';
globalThis.__oddShell = { title: 'MERIDIAN', appId: 'com.oddworld.meridian', host: 'meridian', dist: 'dist-space', page: 'space.html', iconDir: 'space' };
require('../main.cjs');
