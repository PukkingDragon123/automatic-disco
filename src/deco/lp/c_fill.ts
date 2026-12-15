// The few item textures LIMBOPHOBIA drew elsewhere (its brass and herb sheets): small stand-ins in the same style
import { tex } from './kit';
import type { PixelCanvas } from '../../gfx/mat/pixel';
import type { Rng } from '../../gfx/mat/rng';

const noisy = (base: number[], spread: number) => (pc: PixelCanvas, rng: Rng) => {
  for (let y = 0; y < pc.h; y++) for (let x = 0; x < pc.w; x++) {
    const k = 1 + (rng.next() - 0.5) * spread + (((x + y) & 3) === 0 ? 0.08 : 0);
    pc.set(x, y, (Math.min(255, base[0] * k) << 16) | (Math.min(255, base[1] * k) << 8) | Math.min(255, base[2] * k));
  }
};
tex('i_brass', 8, 8, noisy([200, 160, 80], 0.25));
tex('ec_mint', 8, 8, noisy([88, 150, 72], 0.3));
tex('ec_mould', 8, 8, noisy([150, 160, 120], 0.35));
tex('ec_bluecap', 8, 8, noisy([70, 96, 150], 0.3));
tex('ec_pepper', 8, 8, noisy([170, 52, 40], 0.3));
tex('ec_cress', 8, 8, noisy([110, 160, 70], 0.3));
