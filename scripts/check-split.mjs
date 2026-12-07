#!/usr/bin/env node
// V9 split guard (src/game/V9.md section 3): ODDWORLD (src/**) and MERIDIAN (src/space/**) share libraries, never
// game code.
//   1. Nothing outside src/space imports src/space (static, dynamic, type-only or import.meta.glob).
//   2. Inside src/space, only compat.ts may import an ODDWORLD-only module. A space file may import src/space/**, the
//      shared libraries listed in SHARED below, and npm packages; everything else in src/ is ODDWORLD's.
// Usage: node scripts/check-split.mjs [--list]   (exit 1 on any violation; --list prints compat.ts's imports too)
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const SPACE = join(SRC, 'space');
/** the shared libraries (V9 section 3), as paths under src/ (a directory covers everything in it; a name ending in
 *  '*' is a prefix, so ui/cine* is every ui/cine*.ts) */
const SHARED = [
  'app', 'core', 'gfx', 'art', 'audio', 'models', 'limbo', 'ui/kit', 'ui/kit3d', 'ui/hud7/frame8', 'ui/cine*', 'ui/globe',
  'robots/kit', 'robots/atlas', 'settings', 'desktop',
];
const COMPAT = join(SPACE, 'compat.ts');

const walk = (d, out = []) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n), s = statSync(p);
    if (s.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|mts|js|mjs)$/.test(n) && !n.endsWith('.d.ts')) out.push(p);
  }
  return out;
};
const posix = (p) => p.split(sep).join('/');
/** every module specifier in a file: import/export from, import(), import.meta.glob(). Comment lines (// and the
 *  lines of a block comment) are blanked first, and a trailing // comment after code; strings are left alone. */
function specs(src) {
  const out = [];
  let inBlock = false;
  const code = src.split('\n').map((line) => {
    const t = line.trim();
    if (inBlock) { if (t.includes('*/')) { inBlock = false; return line.slice(line.indexOf('*/') + 2).replace(/./g, ' '); } return ''; }
    if (t.startsWith('//')) return '';
    if (t.startsWith('/*')) { if (!t.includes('*/')) inBlock = true; return ''; }
    // a trailing // comment: the first // outside quotes
    let q = '';
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
      if (c === "'" || c === '"' || c === '`') q = c;
      else if (c === '/' && line[i + 1] === '/' && line[i - 1] !== ':') return line.slice(0, i);
    }
    return line;
  }).join('\n');
  const res = [
    /^\s*(?:import|export)\s+(?:type\s+)?[^;'"`]*?\bfrom\s*(['"])([^'"\n]+)\1/gm,
    /^\s*import\s*(['"])([^'"\n]+)\1/gm,
    /\bimport\s*\(\s*(['"])([^'"\n]+)\1/g,
    /\bimport\.meta\.glob(?:<[^>]*>)?\s*\(\s*(['"])([^'"\n]+)\1/g,
    /\bimport\.meta\.glob(?:<[^>]*>)?\s*\(\s*\[([^\]]*)\]/g,
  ];
  for (const re of res) {
    let m;
    while ((m = re.exec(code))) {
      const at = code.slice(0, m.index + m[0].length).split('\n').length;
      if (m[2] !== undefined) out.push({ spec: m[2], at });
      else for (const q of m[1].matchAll(/(['"])([^'"]+)\1/g)) out.push({ spec: q[2].replace(/^!/, ''), at });
    }
  }
  return out;
}
/** where a relative specifier lands, as a path under src/ ('' when it leaves src/, null for packages) */
function target(file, spec) {
  if (!spec.startsWith('.') && !spec.startsWith('/')) return null;
  const clean = spec.replace(/\?.*$/, '');
  const abs = spec.startsWith('/') ? join(ROOT, clean) : resolve(dirname(file), clean);
  const rel = posix(relative(SRC, abs));
  return rel.startsWith('..') ? '' : rel;
}
const inSpace = (rel) => rel === 'space' || rel.startsWith('space/');
function shared(rel) {
  const r = rel.replace(/\.(ts|tsx|js|mjs)$/, '').replace(/\/index$/, '');
  return SHARED.some((s) => (s.endsWith('*') ? r.startsWith(s.slice(0, -1)) : r === s || r.startsWith(s + '/')));
}

const bad = [];
const compatUses = [];
for (const f of walk(SRC)) {
  const rf = posix(relative(SRC, f));
  const isSpace = inSpace(rf);
  const src = readFileSync(f, 'utf8');
  for (const { spec, at } of specs(src)) {
    const t = target(f, spec);
    if (t === null) continue;
    if (t === '') { if (isSpace) bad.push(`src/${rf}:${at}  imports '${spec}' from outside src/ (space files only use src/space and the shared libraries)`); continue; }
    // a glob's wildcard part may reach into src/space: test the fixed prefix
    const fixed = t.split('*')[0];
    if (!isSpace) {
      if (inSpace(t) || (spec.includes('*') && (fixed === '' || 'space/'.startsWith(fixed) || inSpace(fixed)) && globHitsSpace(f, spec))) bad.push(`src/${rf}:${at}  imports '${spec}': nothing outside src/space may import src/space`);
      continue;
    }
    if (inSpace(t) || shared(t)) continue;
    if (f === COMPAT) { compatUses.push(t); continue; }
    bad.push(`src/${rf}:${at}  imports '${spec}' (src/${t}): an ODDWORLD module; only src/space/compat.ts may import it`);
  }
}
/** does a glob from outside src/space match a file inside it */
function globHitsSpace(file, spec) {
  const pat = posix(resolve(dirname(file), spec));
  const re = new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '(?:.*/)?') + '$');
  return walk(SPACE).some((p) => re.test(posix(p)));
}

if (process.argv.includes('--list')) {
  const u = [...new Set(compatUses)].sort();
  console.log(`src/space/compat.ts reaches into ${u.length} ODDWORLD module${u.length === 1 ? '' : 's'}:`);
  for (const t of u) console.log('  src/' + t);
}
if (!existsSync(SPACE)) console.warn('check-split: no src/space yet');
if (bad.length) {
  console.error(`check-split: ${bad.length} violation${bad.length === 1 ? '' : 's'}`);
  for (const b of bad) console.error('  ' + b);
  process.exit(1);
}
console.log('check-split: ok (ODDWORLD does not import src/space; only src/space/compat.ts imports ODDWORLD modules)');
