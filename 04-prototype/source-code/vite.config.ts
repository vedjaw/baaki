import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** The screens for `npm start`, where a server runs the agent. `npm run dev` proxies to that server. */
export default defineConfig({
  root: at('./src/web'),
  plugins: [react()],
  define: { __LOCAL__: 'false' },
  build: { outDir: at('../dist/web'), emptyOutDir: true, assetsInlineLimit: 0 },
  server: { port: 5173, proxy: { '/api': 'http://localhost:8787' } },
});
