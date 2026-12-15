// EXTANT desktop shell: the creature-survival game's Electron entry. The same shell as ODDWORLD's (electron/main.cjs:
// the app:// scheme, the window modes, the preload bridge) with EXTANT's identity: its own app id and name (userData
// %APPDATA%\EXTANT, so its saves never meet the other games'), app://extant/extant.html, and the Vite build in
// dist-extant/ (npm run extant:build | extant:win). The icon is ODDWORLD's until EXTANT has its own.
'use strict';
globalThis.__oddShell = { title: 'EXTANT', appId: 'com.oddworld.extant', host: 'extant', dist: 'dist-extant', page: 'extant.html', iconDir: 'build' };
require('../main.cjs');
