import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const text = readFileSync(new URL('../client/src/main.tsx', import.meta.url), 'utf8');
const source = ts.createSourceFile('main.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let method: ts.MethodDeclaration | undefined;
function find(node: ts.Node): void {
  if (ts.isMethodDeclaration(node) && node.name.getText(source) === 'condition') method = node;
  ts.forEachChild(node, find);
}
find(source);
if (!method) throw new Error('Real splitLink condition not found');
const js = ts.transpileModule(`const holder = { ${method.getText(source)} }; return holder.condition;`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;
const condition = new Function('isAdminWalletRequest', 'isT0JournalRequest', js)(
  (path: string) => path.startsWith('adminWallet.'),
  (path: string) => path.startsWith('ledger.t0Journal'),
) as (op: { path: string; input?: unknown }) => boolean;

describe('R1 lightweight reads use real independent splitLink condition', () => {
  it.each(['ledger.getById', 'ledger.getMembers', 'ledger.getLedger37PresentationContext', 'ledger.getMyStockTagOverview'])('isolates %s for ledger 37', (path) => {
    expect(condition({ path, input: { ledgerId: 37 } })).toBe(true);
    expect(condition({ path, input: { ledgerId: 52 } })).toBe(false);
    expect(condition({ path, input: { ledgerId: 36 } })).toBe(false);
    expect(condition({ path })).toBe(false);
  });
  it('does not change historical valuation routes or isolation for unrelated mutations', () => {
    expect(condition({ path: 'ledger.getStockTagPortfolio', input: { ledgerId: 37 } })).toBe(true);
    expect(condition({ path: 'ledger.getStockTagDailySnapshots', input: { ledgerId: 37 } })).toBe(true);
    expect(condition({ path: 'ledger.adminSetStockLotDownsideRule', input: { ledgerId: 37 } })).toBe(false);
    expect(condition({ path: 'ledger.funderCreateAssetOrder', input: { ledgerId: 52 } })).toBe(false);
  });
  it.each(['ledger.funderGetFunderUsers', 'ledger.funderGetAssetOrders', 'ledger.funderAdminGetOrderViews'])('isolates only ledger 52 for %s', (path) => {
    expect(condition({ path, input: { ledgerId: 52 } })).toBe(true);
    expect(condition({ path, input: { ledgerId: 37 } })).toBe(false);
    expect(condition({ path })).toBe(false);
  });
  it('recognizes getLedger id input without changing other ledgers or unrelated FX', () => {
    expect(condition({ path: 'ledger.getLedger', input: { id: 52 } })).toBe(true);
    expect(condition({ path: 'ledger.getLedger', input: { id: 37 } })).toBe(false);
    expect(condition({ path: 'exchange.getRate', input: { id: 52 } })).toBe(false);
  });
  it('retains preexisting wallet, T0 and participant-save routing', () => {
    expect(condition({ path: 'adminWallet.read' })).toBe(true);
    expect(condition({ path: 'ledger.t0JournalRead' })).toBe(true);
    expect(condition({ path: 'ledger.funderUpdateParticipantOrder' })).toBe(true);
  });
});
