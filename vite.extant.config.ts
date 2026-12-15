import { defineConfig } from 'vite';

// EXTANT (src/extant/DESIGN.md): the creature-survival game's own build. extant.html -> src/extant/main.ts, into
// dist-extant/ (the desktop shell electron/extant/main.cjs serves it as app://extant/extant.html).
// npm run extant:dev | extant:build | extant:win.
export default defineConfig({
  base: './',
  // NOHMR=1: no hot reload (stable headless screenshots while files change)
  server: { host: true, port: 5194, open: '/extant.html', hmr: process.env.NOHMR ? false : undefined },
  build: {
    target: 'es2022',
    outDir: 'dist-extant',
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 6000,
    rolldownOptions: { input: { extant: 'extant.html' } },
  },
});
