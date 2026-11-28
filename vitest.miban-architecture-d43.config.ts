import { defineConfig } from 'vitest/config';
import path from 'node:path';

// Explicit config avoids loading Vite plugins, dotenv loaders or unrelated tests.
export default defineConfig({
  root: path.resolve(import.meta.dirname),
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'client', 'src'),
      '@shared': path.resolve(import.meta.dirname, 'shared'),
    },
  },
  test: {
    environment: 'node',
    include: ['server/miban-architecture-d43*.test.ts'],
    maxWorkers: 1,
    minWorkers: 1,
    fileParallelism: false,
  },
});
