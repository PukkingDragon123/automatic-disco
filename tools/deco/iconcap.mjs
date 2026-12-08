// Capture the deco icon underpaint sheet: node tools/deco/iconcap.mjs [http://localhost:5187]
// (dev server running; take the browser lock first). Writes tools/icons/under/under_deco.png + names_deco.json, then:
//   tools/blender/.venv/bin/python tools/icons/make.py --only deco:
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire('/opt/node-tools/node_modules/');
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://localhost:5187';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
page.setDefaultTimeout(600000);
page.on('console', (m) => { if (m.type() !== 'log' && m.type() !== 'debug') console.log(`[${m.type()}] ${m.text()}`.slice(0, 300)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(base + '/src/deco/iconcap.html');
await page.waitForFunction(() => document.title.startsWith('deco icons done'), null, { timeout: 600000 });
const r = await page.evaluate(() => ({ meta: window.__px, png: document.getElementById('sheet').toDataURL('image/png') }));
fs.writeFileSync('tools/icons/under/under_deco.png', Buffer.from(r.png.split(',')[1], 'base64'));
fs.writeFileSync('tools/icons/under/names_deco.json', JSON.stringify(r.meta));
console.log('deco icons:', r.meta.subs.length, 'subjects,', r.meta.subs.filter((s) => s.kind === 'none').length, 'empty');
await browser.close();
