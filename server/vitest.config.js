import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    env: { NODE_ENV: 'test', JWT_SECRET: 'test-secret' },
    setupFiles: ['./tests/setup.js'],
    fileParallelism: false, // files share one in-memory MongoDB
    testTimeout: 20000,
    hookTimeout: 120000, // first run downloads a MongoDB binary
  },
});
