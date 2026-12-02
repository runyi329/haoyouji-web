import { fileURLToPath } from 'node:url';
export default {
  root: fileURLToPath(new URL('../../../', import.meta.url)),
  resolve: { alias: { '@shared': fileURLToPath(new URL('../../../shared', import.meta.url)) } },
  test: { environment: 'node', include: ['client/src/hooks/useLedgerIdentityQuery.frontend.test.ts'] },
};
