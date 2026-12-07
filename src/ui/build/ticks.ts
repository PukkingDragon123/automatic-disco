// PIXEL TICKS: the ✓ and ✗ of the room checklists ("Pen: trough ✓ straw bed ✗ 2/3") and of the "WORKSHOP ✓" pop, in
// the hand of the game's one pixel font. Alagard has neither glyph (the browser would set them in a smooth system face),
// so both are 1-bit glyphs on the font's 16 px grid with its 2 px diagonal stroke, baked as CSS masks at whole-number
// scales: they take the text's own colour (currentColor) and the kit's ink outline and step (ui/kit/style.ts).
//   pixelTicks(root, scale = 1, tint = true)   every ✓ / ✗ in root's text becomes the glyph (run it after the text is
//                                              set); tinted, a tick is green and a cross red, else the text's colour
const GLYPH: Record<'ok' | 'no', string[]> = {
  ok: [
    '........#',
    '.......##',
    '......##.',
    '#....##..',
    '##..##...',
    '.####....',
    '..##.....',
  ],
  no: [
    '#.....#',
    '##...##',
    '.##.##.',
    '..###..',
    '.##.##.',
    '##...##',
    '#.....#',
  ],
};
const CH: Record<string, 'ok' | 'no'> = { '✓': 'ok', '✗': 'no' };
const RX = /[✓✗]/;
const masks = new Map<string, { url: string; w: number; h: number }>();
function mask(k: 'ok' | 'no', s: number) {
  const key = k + s;
  let m = masks.get(key);
  if (!m) {
    const rows = GLYPH[k], w = rows[0].length * s, h = rows.length * s;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff';
    rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') x.fillRect(i * s, j * s, s, s); });
    m = { url: `url(${c.toDataURL()})`, w, h };
    masks.set(key, m);
  }
  return m;
}
/** one glyph: an outer span carries the ink outline (a filter sees the masked child), the inner one is the mask */
const TINT = { ok: '#9ee0a4', no: '#ff8a6e' };
function glyph(k: 'ok' | 'no', s: number, tint: boolean) {
  const m = mask(k, s), ink = 'var(--k7-ink, #08090c)';
  const o = document.createElement('span');
  o.className = 'px-tick';
  if (tint) o.style.color = TINT[k];
  o.style.cssText = `display:inline-block;vertical-align:baseline;margin:0 ${s}px;filter:drop-shadow(${s}px 0 0 ${ink}) drop-shadow(-${s}px 0 0 ${ink}) drop-shadow(0 ${s}px 0 ${ink}) drop-shadow(0 -${s}px 0 ${ink}) drop-shadow(${s}px ${2 * s}px 0 ${ink})`;
  const i = document.createElement('i');
  i.style.cssText = `display:block;width:${m.w}px;height:${m.h}px;background:currentColor;-webkit-mask:${m.url} no-repeat 0 0/${m.w}px ${m.h}px;mask:${m.url} no-repeat 0 0/${m.w}px ${m.h}px`;
  o.append(i);
  return o;
}
export function pixelTicks(root: Element | null, s = 1, tint = true) {
  if (!root || !RX.test(root.textContent ?? '')) return;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), hits: Text[] = [];
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (RX.test(n.nodeValue ?? '')) hits.push(n as Text);
  for (const t of hits) {
    const frag = document.createDocumentFragment();
    for (const p of (t.nodeValue ?? '').split(/([✓✗])/)) if (CH[p]) frag.append(glyph(CH[p], s, tint)); else if (p) frag.append(p);
    t.replaceWith(frag);
  }
}
