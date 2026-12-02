import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['client/src/lib/ledger-account-priority.test.ts'],
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
  },
});
