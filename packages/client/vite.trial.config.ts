import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
// Throwaway (spike/arena-size): one script and one stylesheet, for tools/trial-page.mjs to put into one HTML file.
export default defineConfig({
  base: './',
  publicDir: false,
  assetsInclude: ['**/*.glb'],
  build: {
    outDir: fileURLToPath(new URL('../../trial-dist', import.meta.url)),
    emptyOutDir: true,
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 4000,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
