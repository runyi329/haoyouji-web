import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
// Native ESM operational tool; tests exercise the same implementation used by the CLI.
import {
  D43_FIXED_BASELINE, readFixedPrivateBaseline, compareVitest, compareTypeDiagnostics,
  compareAssertionTokens, assertionTokens, d43PreservedExit, d43IsCritical,
  makeDebtRegister, validateDebtRegister, verifyOriginalTests, verifyNewAssertions,
} from '../scripts/miban-architecture-d43-quality.mjs';

const PRIVATE = '/home/ubuntu/miban-platform-architecture-implementation-20261128';
function report(rows: Array<{ title: string; status: string; failures?: string[] }>) {
  return { numTotalTests: rows.length, numFailedTests: rows.filter(r => r.status === 'failed').length,
    testResults: [{ name: '/repo/server/example.test.ts', status: rows.some(r => r.status === 'failed') ? 'failed' : 'passed',
      assertionResults: rows.map(row => ({ ancestorTitles: ['suite'], title: row.title,
        fullName: `suite ${row.title}`, status: row.status, failureMessages: row.failures || [] })) }] };
}

describe('D43 固定私有基线与原始失败精确比较', () => {
  it('loads real SHA-pinned 3706/189 and full 2446 multi-line diagnostics without running the full suite', () => {
    const baseline = readFixedPrivateBaseline(PRIVATE);
    expect(baseline.server.numTotalTests).toBe(3706);
    expect(baseline.server.numFailedTests).toBe(189);
    expect(compareVitest(baseline.server, baseline.server).incrementalOk).toBe(true);
    const types = compareTypeDiagnostics(baseline.types, baseline.types);
    expect(types.baselineTotal).toBe(2446);
    expect(types.incrementalOk).toBe(true);
    expect(D43_FIXED_BASELINE.serverExit).toBe(1);
    expect(D43_FIXED_BASELINE.typeExit).toBe(2);
  });
  it('rejects a baseline path inside the repository; private failure data is never public source', () => {
    expect(() => readFixedPrivateBaseline(process.cwd())).toThrow('outside the repository');
  });
  it('detects missing original test identity despite unchanged aggregate count', () => {
    const before = report([{ title: 'original', status: 'passed' }]);
    const after = report([{ title: 'replacement', status: 'passed' }]);
    const result = compareVitest(before, after);
    expect(result.missing).toHaveLength(1);
    expect(result.incrementalOk).toBe(false);
  });
  it('rejects passing-to-skipped and new todo instead of hiding a regression', () => {
    expect(compareVitest(report([{ title: 'old', status: 'passed' }]),
      report([{ title: 'old', status: 'pending' }])).regressed).toHaveLength(1);
    expect(compareVitest(report([]), report([{ title: 'new', status: 'todo' }])).newNonPassing).toHaveLength(1);
  });
  it('compares exact failure text and duplicate occurrences, not just failure count', () => {
    const before = report([{ title: 'old', status: 'failed', failures: ['expected exact anchor'] }]);
    const after = report([{ title: 'old', status: 'failed', failures: ['different failure'] }]);
    expect(compareVitest(before, after).changedFailures).toHaveLength(1);
    expect(compareVitest(before, after).incrementalOk).toBe(false);
    expect(compareVitest(report([{ title: 'same', status: 'passed' }, { title: 'same', status: 'passed' }]),
      report([{ title: 'same', status: 'passed' }])).missing).toHaveLength(1);
  });
  it('lists a real fix separately but never exempts a failing funds chain', () => {
    expect(compareVitest(report([{ title: 'old', status: 'failed', failures: ['x'] }]),
      report([{ title: 'old', status: 'passed' }])).fixed).toHaveLength(1);
    const failure = report([{ title: '退款支付资金', status: 'failed', failures: ['x'] }]);
    const result = compareVitest(failure, failure);
    expect(result.incrementalOk).toBe(true);
    expect(result.criticalOk).toBe(false);
    expect(d43IsCritical('server/miban-inventory.test.ts')).toBe(true);
    expect(d43IsCritical('migration')).toBe(true);
  });
  it('detects collection failure with no failed assertion', () => {
    const after = report([]);
    after.testResults[0].status = 'failed';
    expect(compareVitest(report([]), after).collectionErrors).toHaveLength(1);
    expect(compareVitest(report([]), after).incrementalOk).toBe(false);
  });
  it('does not hide a changed message or multiline type cause behind unchanged file/error-code counts', () => {
    const before = "server/x.ts(1,2): error TS2322: Type A incompatible\n  Cause: original\n";
    const moved = "server/x.ts(90,2): error TS2322: Type A incompatible\n  Cause: original\n";
    const changed = "server/x.ts(90,2): error TS2322: Type A incompatible\n  Cause: different\n";
    expect(compareTypeDiagnostics(before, moved).incrementalOk).toBe(true);
    expect(compareTypeDiagnostics(before, changed).incrementalOk).toBe(false);
    expect(compareTypeDiagnostics(before, before + before).fresh).toHaveLength(1);
    expect(() => compareTypeDiagnostics(before, 'error: heap crash')).toThrow('Unparsed');
  });
  it('keeps true exit 1 and true exit 2 even when incremental comparison passes', () => {
    expect(d43PreservedExit(1, 2, true)).toBe(1);
    expect(d43PreservedExit(0, 2, true)).toBe(2);
    expect(d43PreservedExit(0, 0, false)).toBe(1);
    expect(d43PreservedExit(0, 0, true)).toBe(0);
  });
});

describe('D43 assertion/title/timeout and explicit debt review', () => {
  const original = "import { expect, it } from 'vitest'; it('anchor', () => { expect(value).not.toEqual(false); }, 1200);";
  it('preserves entire expectation chain and original title/timeout', () => {
    expect(compareAssertionTokens(original, original + '\n// formatting', 'x.test.ts').ok).toBe(true);
    for (const changed of [original.replace('.not.toEqual(false)', '.toBeTruthy()'), original.replace("'anchor'", "'renamed'"), original.replace('1200', '12000')]) {
      expect(compareAssertionTokens(original, changed, 'x.test.ts').ok).toBe(false);
    }
  });
  it('does not accept a global mock safety bypass or removed aliased assert', () => {
    expect(compareAssertionTokens(original, original + "\nvi.mock('./guard', () => ({ allow: () => true }));", 'x.test.ts').ok).toBe(false);
    const aliased = "import { expect as verify } from 'vitest'; verify(value).toEqual(1);";
    expect(assertionTokens(aliased)).toContain('assert:verify(value).toEqual(1)');
    expect(compareAssertionTokens(aliased, '', 'x.test.ts').ok).toBe(false);
  });
  it('rejects retaining an assertion string inside a new always-false branch', () => {
    const changed = original.replace('expect(value).not.toEqual(false);', 'if (false) { expect(value).not.toEqual(false); }');
    expect(compareAssertionTokens(original, changed, 'x.test.ts').ok).toBe(false);
  });
  it('validates all original snapshot tests against the actual private source manifest', () => {
    const result = verifyOriginalTests(readFixedPrivateBaseline(PRIVATE));
    expect(result.ok).toBe(true);
    expect(result.changes).toEqual([]);
  }, 30_000);
  it('checks new assertions against a private seal and detects a missing new expectation', () => {
    const file = 'server/miban-architecture-d43-quality.test.ts';
    const seal = { version: 1, baselineHead: D43_FIXED_BASELINE.head, sealedAtEpochMs: Date.now(),
      files: { [file]: ['assert:expect(nonexistent).toEqual("must remain")'] } };
    expect(verifyNewAssertions(seal).ok).toBe(false);
    const actual = assertionTokens(fs.readFileSync(file, 'utf8'), file);
    expect(verifyNewAssertions({ ...seal, files: { [file]: actual } }).ok).toBe(true);
  });
  it('records evidence without inventing root cause or a responsible human; unresolved review blocks closure', () => {
    const baseline = readFixedPrivateBaseline(PRIVATE);
    const register = makeDebtRegister(baseline);
    expect(register.entries.filter((row: { kind: string }) => row.kind === 'test')).toHaveLength(189);
    expect(register.entries.filter((row: { kind: string }) => row.kind === 'type')
      .reduce((sum: number, row: { count: number }) => sum + row.count, 0)).toBe(2446);
    expect(register.entries.every((row: { owner: unknown; waiver: boolean }) => row.owner === null && row.waiver === false)).toBe(true);
    expect(validateDebtRegister(register, baseline).ok).toBe(false);
    const critical = register.entries.find((row: { critical: boolean }) => row.critical);
    expect(critical).toBeDefined();
    critical.waiver = true;
    expect(validateDebtRegister(register, baseline).blockers.some((row: { reason: string }) => row.reason.includes('cannot be waived'))).toBe(true);
  });
});
