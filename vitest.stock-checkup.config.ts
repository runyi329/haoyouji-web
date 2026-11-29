import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { environment: 'node', include: ['server/stock-checkup*.test.ts'], testTimeout: 10_000 } });
