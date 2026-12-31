import { defineConfig } from 'vite';
const einzel = !!process.env.EINZEL; // Fassung als eine einzige HTML-Datei, siehe tools/einzeldatei.mjs
export default defineConfig({ base: './', build: { target: 'esnext', chunkSizeWarningLimit: 8000, assetsInlineLimit: 0, modulePreload: einzel ? false : undefined, rollupOptions: einzel ? { output: { codeSplitting: false } } : {} } });
