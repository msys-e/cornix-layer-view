import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: {
    minify: false,
    sourcemap: true,
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
  },
});
