// The canopy over the land, for the sun flecks (post.ts): a top-down map of where the crowns of trees and tall shrubs
// hang (flora.ts paints it once the plants stand). Under a crown its soft shade breaks into patches of sun, the sun's
// pinhole images between the leaves; under anything else (a roof, a rock, the pod) a shadow stays whole.
//   tex: N x N texels over the region (a metre each), RG half floats: (crown bottom height (m) x cover, cover 0..1)
import type * as THREE from 'three';

export const canopy: { tex: THREE.DataTexture | null; N: number } = { tex: null, N: 1 };
