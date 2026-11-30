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
        manualChunks: (id: string) => {
          if (id.endsWith('/src/core/nesting.ts')) return 'nesting';
          if (id.endsWith('/src/core/forms.ts') || id.endsWith('/src/core/modules.ts')) return 'catalog';
          if (id.includes('pdf-lib') || id.includes('@pdf-lib') || id.endsWith('/src/core/pdf.ts')) return 'pdf';
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/scheduler/') ||
            id.includes('/node_modules/zustand/') ||
            id.includes('/node_modules/zod/')
          ) {
            return 'vendor';
          }
          return undefined;
        },
      },
    },
  },
});
