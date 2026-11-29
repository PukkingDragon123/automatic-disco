// The programme line's engraved rules: a dark groove with a lit amber lip fading in, ending in a brass stud (canvas at
// the device ratio). The wordmark itself is 3D now (mechLogo.ts).
/** an engraved rule with a brass stud at its far end (for the programme line); w x 8 CSS px at the device ratio */
export function ruleCanvas(w: number, flip = false, dpr = Math.max(1, Math.min(3, devicePixelRatio || 1))): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = Math.round(w * dpr); c.height = Math.round(10 * dpr);
  c.style.width = w + 'px'; c.style.height = '10px';
  const g = c.getContext('2d')!; g.scale(dpr, dpr);
  const grad = g.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(flip ? 1 : 0, 'rgba(232,176,96,0)'); grad.addColorStop(flip ? 0.3 : 0.7, 'rgba(232,176,96,0.85)'); grad.addColorStop(flip ? 0 : 1, 'rgba(255,214,140,1)');
  g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillRect(0, 4, w, 3);
  g.fillStyle = grad; g.fillRect(0, 4, w, 1);
  g.fillStyle = 'rgba(255,230,180,0.25)'; g.fillRect(0, 6, w, 1);
  // the stud: a small brass diamond
  const x = flip ? 5 : w - 5;
  g.save(); g.translate(x, 5); g.rotate(Math.PI / 4);
  g.fillStyle = '#07080b'; g.fillRect(-4, -4, 8, 8);
  const sg = g.createLinearGradient(-3, -3, 3, 3); sg.addColorStop(0, '#ffe7a8'); sg.addColorStop(0.5, '#d89a3a'); sg.addColorStop(1, '#6a4416');
  g.fillStyle = sg; g.fillRect(-3, -3, 6, 6);
  g.restore();
  return c;
}
