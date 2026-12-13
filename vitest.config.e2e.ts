import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    env: loadEnv('test', process.cwd(), 'CLAIMS_TEST_'),
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
  },
});
