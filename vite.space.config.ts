import { defineConfig } from 'vite';

// MERIDIAN (V9 section 3): the space game's own build. space.html -> src/space/main.ts, into dist-space/ (the desktop
// shell electron/space/main.cjs serves it as app://meridian/space.html). npm run space:dev | space:build | space:win.
export default defineConfig({
  base: './',
  // NOHMR=1: no hot reload (stable headless screenshots while files change)
  server: { host: true, port: 5190, open: '/space.html', hmr: process.env.NOHMR ? false : undefined },
  build: {
    target: 'es2022',
    outDir: 'dist-space',
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 6000,
    rolldownOptions: { input: { space: 'space.html' } },
  },
});
