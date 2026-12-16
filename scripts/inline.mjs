// Fold dist-artifact into one self-contained page body (no doctype/html/head/body: the host wraps it).
//   npx vite build --config vite.artifact.config.ts && node scripts/inline.mjs [out.html]
// - the CSS is inlined, every url() it makes to a file (fonts, the planner's and node map's PNG frames) becomes a data
//   URI (a missing file is dropped with a warning: it 404s on a server too);
// - everything else travels in ONE gzip pack (base64 in the page), unpacked by a small bootstrap before the game starts:
//   the JS module (the creature build worker folded in as a blob), every big data URI Vite embedded in it (the hub's
//   .glb props, pictures, lab parts) and every runtime file the game fetches from public/ (sounds, .glb models, PNG
//   icons and art). Each asset becomes a blob: URL; the module's data URIs are swapped for them, and a resolver in front
//   of fetch(), <img>.src and <audio>.src answers the public paths ('sfx/ui/ui_click_1.mp3' ...) from them, whatever
//   base the page is served from (it matches the path's tail). Then the module is injected and runs.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const dir = 'dist-artifact', out = process.argv[2] || 'dist-artifact/oddworld.html';
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const assets = path.join(dir, 'assets');
const files = fs.readdirSync(assets);
const workers = files.filter((f) => f.endsWith('.js') && f.includes('.worker-'));
const js = files.filter((f) => f.endsWith('.js') && !f.includes('.worker-'));
if (js.length !== 1) throw new Error('expected one JS chunk, got ' + js.join(','));
const MIME = { woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', glb: 'model/gltf-binary', json: 'application/json' };
const mimeOf = (f) => MIME[path.extname(f).slice(1).toLowerCase()] || 'application/octet-stream';
const kb = (n) => (n / 1024).toFixed(0) + ' KB';

// ---- the CSS, its url()s as data URIs
let css = files.filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(assets, f), 'utf8')).join('\n');
let cssN = 0;
css = css.replace(/url\((['"]?)([^)'"]+)\1\)/g, (m, q, u) => {
  if (/^(data:|blob:|#)/.test(u)) return m;
  const clean = u.replace(/[?#].*$/, '');
  const p = [path.join(assets, clean), path.join(dir, clean.replace(/^(\.\.\/)+/, '')), path.join(dir, clean.replace(/^\.?\//, ''))].find((x) => fs.existsSync(x) && fs.statSync(x).isFile());
  if (!p) { console.warn('css url not found (dropped):', u); return 'none'; }
  cssN++;
  return `url(data:${mimeOf(p)};base64,${fs.readFileSync(p).toString('base64')})`;
});

// ---- the module
let code = fs.readFileSync(path.join(assets, js[0]), 'utf8');
for (const w of workers) {
  const src = fs.readFileSync(path.join(assets, w), 'utf8');
  const re = new RegExp('new URL\\(new URL\\(`' + w.replace(/[.]/g, '\\.') + '`,import\\.meta\\.url\\)\\.href,``\\+import\\.meta\\.url\\)', 'g');
  const n = (code.match(re) || []).length; if (!n) throw new Error('worker reference not found ' + w);
  code = code.replace(re, () => `URL.createObjectURL(new Blob([${JSON.stringify(src)}],{type:'text/javascript'}))`);
}
const left = (code.match(/new URL\(`[^`]+\.(png|glb|mp3|ttf|woff2|otf|jpg|json|wasm)`,import\.meta\.url\)/g) || []);
if (left.length) throw new Error('unresolved asset URLs in the bundle: ' + left.slice(0, 5).join(' '));

// ---- the pack: [path or #index, bytes, type] entries
const entries = [];
// the data URIs Vite embedded in the module (over 1 KB): out as bytes, in as a placeholder string the bootstrap swaps
// for the asset's blob URL (identical ones share one entry)
const seen = new Map();
let embedded = 0;
code = code.replace(/data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]{1400,})/g, (m, type, b64) => {
  let i = seen.get(b64);
  if (i === undefined) { i = entries.length; seen.set(b64, i); const b = Buffer.from(b64, 'base64'); entries.push({ name: '#' + i, type, b }); embedded += b.length; }
  return `__OWA_${i}__`;
});
// the runtime files from public/ (vite copies it into dist-artifact)
const RUNTIME = [/^sfx\/.+\.mp3$/, /^music\/.+\.mp3$/, /^inv\/[^/]+\.glb$/, /^inv\/ui\/.+\.png$/, /^models\/.+\.glb$/, /^icons\/colony\/.+\.png$/, /^icons\/r3d\/.+\.webp$/, /^ui\/build\/art\/.+\.png$/, /^ui\/ind\/.+\.png$/, /^fonts\/(silkscreen-700\.woff2|departure-mono\/.+\.(otf|woff2))$/];
const walk = (d, pre = '') => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name), pre + e.name + '/') : [pre + e.name]));
// SLIM=1: the page under the 16 MB Artifact limit (the desktop build keeps everything). Kept: the machines, flora and
// props the colony is built from, the UI kit and the short sound effects. Dropped: music, sound files over 30 KB, EXTANT and
// MERIDIAN models, the creature models (the game draws the animals with its sculpted fallback, src/life/sculpt.ts),
// the Blender flora (the game grows its procedural plants instead, world/flora.ts), the Poly Haven room furniture,
// the inventory's 3D items, and any other model over 40 KB. Whatever the pack lacks is fetched from the page's own
// folder (the resolver passes unknown paths through). The Artifact host does not serve .glb, so every model left out
// is also written to slim-files/ beside the page as standard glTF JSON (the binary chunk as a data: URI) under
// '<name>.glb.json', and the slim resolver asks for that name when '<name>.glb' is not in the pack: publish slim-files/
// as the page's supporting files and the machines, creatures and flora arrive in full.
const SLIM = process.env.SLIM === '1';
const SLIM_SKIP = [/^ui\/ind\/v11\/mock\.png$/, /^icons\/r3d\/atlas128\.webp$/, /^music\//, /^models\/creatures\//, /^models\/v9\/space\//, /^models\/v9\/creatures\//, /^models\/v9\/flora\//, /^models\/deco\/ph\//, /^inv\/[^/]+\.glb$/];
const slimOK = (f) => {
  if (!SLIM) return true;
  if (SLIM_SKIP.some((re) => re.test(f))) return false;
  const n = fs.statSync(path.join(dir, f)).size;
  return !(f.startsWith('models/') && n > 40 * 1024) && !(f.startsWith('sfx/') && n > 30 * 1024);
};
const pub = walk(dir).filter((f) => RUNTIME.some((re) => re.test(f)) && slimOK(f));
if (SLIM) {
  const side = path.join(path.dirname(out), 'slim-files');
  fs.rmSync(side, { recursive: true, force: true });
  let n = 0, bytes = 0;
  for (const f of walk(dir).filter((f) => f.endsWith('.glb') && RUNTIME.some((re) => re.test(f)) && !slimOK(f) && !/^models\/(creatures|v9\/space)\//.test(f))) {
    const b = fs.readFileSync(path.join(dir, f)), jl = b.readUInt32LE(12), gl = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
    if (gl.buffers?.[0] && 20 + jl < b.length) gl.buffers[0].uri = 'data:application/octet-stream;base64,' + b.subarray(28 + jl, 28 + jl + gl.buffers[0].byteLength).toString('base64');
    const o = path.join(side, f + '.json'), t = JSON.stringify(gl);
    fs.mkdirSync(path.dirname(o), { recursive: true }); fs.writeFileSync(o, t); n++; bytes += t.length;
  }
  // and, as they are, the sounds and music left out and the pictures and fonts the game loads by path (wall posters,
  // the Poly Haven prints, the kit's stencil faces)
  const BESIDE = [/^posters\//, /^models\/(?!creatures\/).+\.(png|webp|jpg|json)$/, /^ui\/ind\/fonts\//];
  for (const f of walk(dir).filter((f) => (/\.mp3$/.test(f) && RUNTIME.some((re) => re.test(f)) && !slimOK(f)) || BESIDE.some((re) => re.test(f)))) {
    const o = path.join(side, f); fs.mkdirSync(path.dirname(o), { recursive: true }); fs.copyFileSync(path.join(dir, f), o); n++; bytes += fs.statSync(o).size;
  }
  console.log(`slim-files: ${n} files to publish beside the page, ${(bytes / 1e6).toFixed(1)} MB`);
}
let pubBytes = 0;
for (const f of pub) { const b = fs.readFileSync(path.join(dir, f)); entries.push({ name: f, type: mimeOf(f), b }); pubBytes += b.length; }
const codeB = Buffer.from(code, 'utf8');
const index = []; let off = 0;
for (const e of entries) { index.push([e.name, off, e.b.length, e.type]); off += e.b.length; }
const head = { files: index, code: [off, codeB.length] };
const hb = Buffer.from(JSON.stringify(head)), hl = Buffer.alloc(4); hl.writeUInt32LE(hb.length, 0);
const raw = Buffer.concat([hl, hb, ...entries.map((e) => e.b), codeB]);
const gz = zlib.gzipSync(raw, { level: 9 });

// ---- the bootstrap: unpack, make blob URLs, install the resolver, run the module
const boot = `(async()=>{
const B64="${gz.toString('base64')}";
const bar=document.createElement('div');bar.style.cssText='position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);font:18px \"OW Text\",monospace;color:#d8ccb0;letter-spacing:2px;z-index:1;text-shadow:0 2px 0 #000';bar.textContent='LOADING';document.body.append(bar);
try{
const bin=typeof Uint8Array.fromBase64==='function'?Uint8Array.fromBase64(B64):(()=>{const s=atob(B64),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;})();
const ab=await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
const dv=new DataView(ab),hn=dv.getUint32(0,true),H=JSON.parse(new TextDecoder().decode(new Uint8Array(ab,4,hn))),b0=4+hn;
const urls=[],PUB=new Map();
H.files.forEach(([n,o,l,t],i)=>{const u=URL.createObjectURL(new Blob([new Uint8Array(ab,b0+o,l)],{type:t}));urls[i]=u;if(n[0]!=='#')PUB.set(n,u);});
let code=new TextDecoder().decode(new Uint8Array(ab,b0+H.code[0],H.code[1]));
code=code.replace(/__OWA_(\\d+)__/g,(m,i)=>urls[+i]);
const hits={};
const key=(u)=>{if(typeof u!=='string'||/^(data:|blob:)/.test(u))return null;let p=u.replace(/^[a-z][a-z0-9+.-]*:\\/\\/[^/]*/i,'').replace(/[?#].*$/,'');try{p=decodeURIComponent(p)}catch{}
const parts=p.split('/').filter((x)=>x&&x!=='.');for(let i=0;i<parts.length;i++){const k=parts.slice(i).join('/');if(PUB.has(k)){hits[k]=(hits[k]||0)+1;return PUB.get(k);}}return null;};
const raw=window.fetch.bind(window);
window.fetch=(input,init)=>{const u=typeof input==='string'?input:input instanceof URL?input.href:input&&input.url;const b=key(u);if(!b&&${SLIM}&&typeof u==='string'&&/\\.glb([?#]|$)/.test(u))return raw(u.replace(/\\.glb(?=[?#]|$)/,'.glb.json'));return b?raw(b):raw(input,init);};
for(const C of [HTMLImageElement,HTMLMediaElement,HTMLSourceElement]){const d=Object.getOwnPropertyDescriptor(C.prototype,'src');if(!d||!d.set)continue;
Object.defineProperty(C.prototype,'src',{configurable:true,enumerable:d.enumerable,get(){return d.get.call(this)},set(v){const b=key(v);return d.set.call(this,b||v);}});}
// markup and styles built as strings (innerHTML with <img src=...>, url(...) in a style or a <style>'s text) name the same public paths:
// rewrite them before the parser sees them, so nothing is ever requested from a server that is not there
const AS=/[^"'()\\s=]*(?:sfx|inv|models|icons|ui)\\/[^"'()\\s]+\\.(?:png|mp3|glb|jpg|webp)/g;
const fix=(v)=>typeof v==='string'&&(v.indexOf('.png')>=0||v.indexOf('.mp3')>=0||v.indexOf('.glb')>=0||v.indexOf('.jpg')>=0||v.indexOf('.webp')>=0)?v.replace(AS,(m)=>key(m)||m):v;
for(const [C,prop] of [[Element,'innerHTML'],[Element,'outerHTML']]){const d=Object.getOwnPropertyDescriptor(C.prototype,prop);if(!d||!d.set)continue;
Object.defineProperty(C.prototype,prop,{configurable:true,enumerable:d.enumerable,get(){return d.get.call(this)},set(v){return d.set.call(this,fix(v));}});}
{const ia=Element.prototype.insertAdjacentHTML;Element.prototype.insertAdjacentHTML=function(p,h){return ia.call(this,p,fix(h));};
const sa=Element.prototype.setAttribute;Element.prototype.setAttribute=function(n,v){return sa.call(this,n,(n==='src'||n==='style'||n==='href'||n==='poster')?fix(v):v);};
const sp=CSSStyleDeclaration.prototype.setProperty;CSSStyleDeclaration.prototype.setProperty=function(n,v,pr){return sp.call(this,n,fix(v),pr);};
for(const prop of ['backgroundImage','background','cssText','borderImage','borderImageSource','listStyleImage','content','maskImage']){const d=Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype,prop);if(!d||!d.set)continue;
Object.defineProperty(CSSStyleDeclaration.prototype,prop,{configurable:true,enumerable:d.enumerable,get(){return d.get.call(this)},set(v){return d.set.call(this,fix(v));}});}}
{const d=Object.getOwnPropertyDescriptor(Node.prototype,'textContent');Object.defineProperty(HTMLStyleElement.prototype,'textContent',{configurable:true,enumerable:d.enumerable,get(){return d.get.call(this)},set(v){d.set.call(this,fix(v));}});}
window.__owAssets={files:PUB.size,embedded:H.files.length-PUB.size,hits};
bar.remove();
const s=document.createElement('script');s.type='module';s.textContent=code;document.body.append(s);
}catch(e){bar.textContent='THIS BROWSER CANNOT UNPACK THE GAME ('+(e&&e.message||e)+')';console.error(e);}
})();`;
const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || 'ODDWORLD';
const page = `<title>${title}</title>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover">
<meta name="description" content="ODDWORLD: crash a pod on an alien world, befriend the stranded explorer, and build a settlement from nothing.">
<style>${css}</style>
<canvas id="view"></canvas>
<div id="ui"></div>
<script>${boot.replace(/<\/script/gi, '<\\/script')}</script>
`;
fs.writeFileSync(out, page);
console.log(`css ${kb(css.length)} (${cssN} urls) · module ${kb(codeB.length)} · ${seen.size} embedded assets ${kb(embedded)} · ${pub.length} public files ${kb(pubBytes)} · pack ${kb(raw.length)} -> gzip ${kb(gz.length)}`);
console.log('wrote', out, (page.length / 1e6).toFixed(2), 'MB');
