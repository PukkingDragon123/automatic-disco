// ICONS · export every icon subject's model as a .glb for the Cycles renderer (tools/icons/blcap.py):
//   node tools/icons/export.mjs [port=5211] [only=item:,machine:smelter]
// opens /src/ui/icons8/r3dexp.html on a running dev server and writes tools/icons/r3d/src/<key>.glb plus subjects.json
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire('/opt/node-tools/node_modules/');
const { chromium } = require('playwright');
const port = process.argv[2] || '5211', only = process.argv[3] || '';
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), 'r3d', 'src');
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
page.setDefaultTimeout(600000);
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') console.log('[' + m.type() + ']', m.text().slice(0, 200)); });
await page.goto(`http://localhost:${port}/src/ui/icons8/r3dexp.html${only ? '?only=' + only : ''}`, { waitUntil: 'load' });
await page.waitForFunction(() => document.title.startsWith('r3dexp ready'), null, { timeout: 600000 });
const subs = await page.evaluate(() => window.__subs);
const meta = fs.existsSync(path.join(OUT, '..', 'subjects.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, '..', 'subjects.json'), 'utf8')) : {};
let n = 0;
for (let i = 0; i < subs.length; i++) {
  const s = subs[i]; if (!s.ok) { console.log('  - no model', s.key); continue; }
  const b64 = await page.evaluate((j) => window.__exp(j), i);
  if (!b64) { console.log('  - empty', s.key); continue; }
  fs.writeFileSync(path.join(OUT, s.key.replace(':', '_') + '.glb'), Buffer.from(b64, 'base64'));
  meta[s.key] = { pose: s.pose }; n++;
}
fs.writeFileSync(path.join(OUT, '..', 'subjects.json'), JSON.stringify(meta, null, 1));
console.log('exported', n, 'of', subs.length);
await browser.close();
