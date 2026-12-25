import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: fileURLToPath(new URL('..', import.meta.url)),
  test: { include: ['tests/{unit,integration,server}/**/*.test.ts'], environment: 'node', testTimeout: 15_000 },
});
