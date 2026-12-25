import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** One HTML file that opens with a double click. The agent runs in the page with recorded Claude output. */
export default defineConfig({
  root: at('./src/web'),
  plugins: [react(), viteSingleFile()],
  define: { __LOCAL__: 'true' },
  build: { outDir: at('../dist/demo'), emptyOutDir: true, assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 2000 },
});
