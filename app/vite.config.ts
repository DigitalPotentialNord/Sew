import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // GitHub Pages serviert das Repo als Projekt-Seite unter /Sew/. Der Deploy-Workflow
  // setzt VITE_BASE_PATH=/Sew/; lokal bleibt der Default '/' (vite preview, dev).
  base: process.env.VITE_BASE_PATH ?? '/',
  server: { host: '0.0.0.0', port: 5173, strictPort: false, allowedHosts: true },
  preview: { host: '0.0.0.0', allowedHosts: true },
  build: {
    target: 'es2022',
    sourcemap: false,
    // pdf-lib ist ~500 kB und wird erst beim PDF-Klick gebraucht — eigener Chunk,
    // damit der Editor ohne PDF-Export schnell lädt. React/Zod landen im stabil
    // cachebaren Vendor-Chunk, damit der Editor-Chunk deutlich unter dem Budget bleibt.
    rollupOptions: {
      output: {
        // Vite 8/rolldown: native Chunk-Gruppen (advancedChunks). Die bisherige
        // manualChunks-Liste ist hierher übersetzt — Rolldown wertet die beiden
        // Optionen nicht gleichzeitig aus (manualChunks wird sonst ignoriert und
        // der Editor-Chunk wächst um catalog/nesting). Motivation unverändert:
        // pdf/vendor/catalog/nesting/parametric raus aus dem Editor-Chunk, damit
        // index-*.js im raw-Budget (scripts/check-bundle-size.mjs) bleibt, ohne
        // Funktionen zu verschieben.
        advancedChunks: {
          groups: [
            { name: 'parametric', test: /\/src\/core\/parametric\.ts$/ },
            // Layout-Stack (construct/relocate/Drop): größter Posten des
            // Editor-Chunks — eigener cachebarer Chunk nach demselben Muster
            // wie catalog/vendor, damit index-*.js im raw-Budget bleibt.
            { name: 'layout', test: /\/src\/core\/(construction|placement)\.ts$/ },
            { name: 'nesting', test: /\/src\/core\/nesting\.ts$/ },
            { name: 'catalog', test: /\/src\/core\/(forms|modules)\.ts$/ },
            { name: 'pdf', test: /(pdf-lib|\/src\/core\/pdf\.ts$)/ },
            {
              name: 'vendor',
              test: /node_modules\/(react|react-dom|scheduler|zustand|zod)\//,
            },
          ],
        },
      },
    },
  },
});
