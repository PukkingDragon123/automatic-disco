// Rapier, loaded once. The compat build carries its wasm as base64 inside the JS module, so it works offline and in
// the single-file build (vite.artifact.config.ts folds the dynamic import into the one bundle; scripts/inline.mjs packs
// it with everything else). The module is imported on first use, so a page that never simulates never pays for it.
import type * as RAPIER from '@dimforge/rapier3d-compat';

export type Rapier = typeof RAPIER;
let mod: Rapier | null = null;
let loading: Promise<Rapier> | null = null;

/** load and initialise Rapier (memoised) */
export function loadRapier(): Promise<Rapier> {
  loading ??= import('@dimforge/rapier3d-compat').then(async (m) => {
    const r = ((m as unknown as { default?: Rapier }).default ?? m) as Rapier;
    await r.init();
    mod = r;
    return r;
  });
  return loading;
}
/** Rapier if it has finished loading, else null */
export const rapierNow = (): Rapier | null => mod;
