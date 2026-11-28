#!/usr/bin/env node
/** D43: no dotenv, shell, baseline regeneration, or green-wrapper exit conversion. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';

export const D43_FIXED_BASELINE = Object.freeze({
  head: '8581f0c0ecc64586d5ddfb394115b1088e74ecca',
  serverTotal: 3706, serverPassed: 3517, serverFailed: 189, serverExit: 1,
  typeTotal: 2446, typeExit: 2,
  hashes: {
    'server-baseline.json': 'b1267721b570ccfe8bf1ff71a8a3972717581ad0e62652dbb5202507154e2e99',
    'types-baseline.txt': '3d48023d75e611c8c046cc354cadbb896616bbc7a1bc0e374f705ecf5c0b9570',
    'baseline-source-manifest.json': 'cadd64c7ad16cb96f4873c3dde8afa20dc3f5fbcde72fda3a340a01f9256c618',
  },
});
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha = text => crypto.createHash('sha256').update(text).digest('hex');
const posix = value => value.replaceAll('\\', '/');
const testFile = value => /\.(test|spec)\.[cm]?[jt]sx?$/.test(value);
const sourceFile = value => /\.[cm]?[jt]sx?$/.test(value);
const multiset = values => {
  const out = new Map();
  for (const value of values) out.set(value, (out.get(value) || 0) + 1);
  return out;
};
function missingCounts(expected, current) {
  const actual = multiset(current);
  return Array.from(multiset(expected)).filter(([key, count]) => (actual.get(key) || 0) < count)
    .map(([key, count]) => ({ key, expected: count, actual: actual.get(key) || 0 }));
}
function repositoryFile(value) {
  const p = posix(value);
  const match = p.match(/(?:^|\/)((?:server|client|shared|drizzle)\/.*)$/);
  return match ? match[1] : p;
}
export function d43IsCritical(value) {
  return /(?:auth|identity|permission|wallet|funding|payment|checkout|refund|aftersale|inventory|stock|migration|transaction|settlement|reconciliation|身份|授权|权限|付款|支付|退款|资金|库存|迁移|结算|幂等|回滚)/i.test(value);
}

/** Identity includes suite path, ancestors, exact title and duplicate occurrence; never use counts alone. */
export function flattenVitest(report) {
  if (!report || !Array.isArray(report.testResults)) throw new Error('Malformed Vitest JSON');
  const seen = new Map();
  const rows = [];
  const collectionErrors = [];
  for (const suite of report.testResults) {
    const file = repositoryFile(suite.name || '');
    if (!Array.isArray(suite.assertionResults)) throw new Error(`Missing assertions: ${file}`);
    if (suite.status === 'failed' && !suite.assertionResults.some(a => a.status === 'failed')) {
      collectionErrors.push({ file, message: suite.message || 'Suite failed without a failing test' });
    }
    for (const a of suite.assertionResults) {
      const identity = JSON.stringify([file, a.ancestorTitles || [], a.title, a.fullName]);
      const occurrence = (seen.get(identity) || 0) + 1;
      seen.set(identity, occurrence);
      rows.push({ id: `${identity}#${occurrence}`, file, title: a.fullName || a.title,
        status: a.status, failureMessages: a.failureMessages || [] });
    }
  }
  if (rows.length !== report.numTotalTests) throw new Error('Vitest total does not match assertion identities');
  if (rows.filter(r => r.status === 'failed').length !== report.numFailedTests) throw new Error('Vitest failed total mismatch');
  return { rows, collectionErrors };
}

export function compareVitest(baseline, current) {
  const old = flattenVitest(baseline);
  const now = flattenVitest(current);
  const index = new Map(now.rows.map(row => [row.id, row]));
  const oldIds = new Set(old.rows.map(row => row.id));
  const missing = [], regressed = [], changedFailures = [], fixed = [];
  for (const row of old.rows) {
    const next = index.get(row.id);
    if (!next) { missing.push(row.id); continue; }
    if (row.status === 'passed' && next.status !== 'passed') regressed.push(row.id);
    if (row.status === 'failed') {
      if (next.status === 'passed') fixed.push(row.id);
      else if (next.status !== 'failed' || JSON.stringify(next.failureMessages) !== JSON.stringify(row.failureMessages)) {
        changedFailures.push({ id: row.id, before: row.failureMessages, after: next.failureMessages, status: next.status });
      }
    }
  }
  const added = now.rows.filter(row => !oldIds.has(row.id));
  const newNonPassing = added.filter(row => row.status !== 'passed');
  const criticalFailures = now.rows.filter(row => row.status !== 'passed' && d43IsCritical(`${row.file} ${row.title}`));
  return {
    baselineTotal: old.rows.length, currentTotal: now.rows.length,
    missing, regressed, changedFailures, fixed, added: added.length, newNonPassing,
    collectionErrors: now.collectionErrors, criticalFailures,
    incrementalOk: !missing.length && !regressed.length && !changedFailures.length
      && !newNonPassing.length && !now.collectionErrors.length,
    criticalOk: criticalFailures.length === 0,
  };
}

/** Preserve full multi-line diagnostic text and multiplicity, not only file/error-code totals. */
export function parseTypeDiagnostics(text) {
  const rows = [];
  let current;
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const m = line.match(/^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/);
    if (m) {
      current = { file: repositoryFile(m[1]), line: Number(m[2]), column: Number(m[3]), code: m[4], message: m[5] };
      rows.push(current);
    } else if (/^\s+\S/.test(line) && current) current.message += `\n${line}`;
    else if (line.trim()) throw new Error(`Unparsed tsc output: ${line.slice(0, 160)}`);
  }
  return rows.map(row => ({ ...row, fingerprint: JSON.stringify([row.file, row.code, row.message]) }));
}
export function compareTypeDiagnostics(before, after) {
  const old = parseTypeDiagnostics(before), now = parseTypeDiagnostics(after);
  const fresh = missingCounts(now.map(row => row.fingerprint), old.map(row => row.fingerprint));
  return { baselineTotal: old.length, currentTotal: now.length, fresh,
    resolved: missingCounts(old.map(row => row.fingerprint), now.map(row => row.fingerprint)),
    incrementalOk: fresh.length === 0 };
}

/** AST printer ignores formatting, but preserves exact assertion operands, matcher chain, test title and timeout. */
export function assertionTokens(text, file = 'test.ts') {
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true,
    /tsx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  if (tree.parseDiagnostics.length) throw new Error(`Cannot parse protected test: ${file}`);
  const printer = ts.createPrinter({ removeComments: true });
  const print = node => printer.printNode(ts.EmitHint.Unspecified, node, tree);
  const names = new Set(['expect', 'assert']);
  for (const node of tree.statements) {
    if (ts.isImportDeclaration(node) && node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings)) {
      for (const item of node.importClause.namedBindings.elements) {
        if (['expect', 'assert'].includes((item.propertyName || item.name).text)) names.add(item.name.text);
      }
    }
  }
  function root(node) {
    while (ts.isCallExpression(node) || ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)
      || ts.isParenthesizedExpression(node) || ts.isAwaitExpression(node)) node = node.expression;
    return ts.isIdentifier(node) ? node.text : '';
  }
  const tokens = [];
  function controlContext(node) {
    const context = [];
    for (let parent = node.parent; parent; parent = parent.parent) {
      if (ts.isIfStatement(parent) || ts.isConditionalExpression(parent)) context.push(print(parent.expression || parent.condition));
      if (ts.isWhileStatement(parent) || ts.isDoStatement(parent)) context.push(print(parent.expression));
      if (ts.isBinaryExpression(parent) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(parent.operatorToken.kind)) {
        context.push(`${print(parent.left)}${parent.operatorToken.getText(tree)}`);
      }
    }
    return JSON.stringify(context);
  }
  function walk(node) {
    if (ts.isCallExpression(node)) {
      const name = root(node.expression);
      if (names.has(name)) tokens.push(`assert:${print(node)}${controlContext(node) === '[]' ? '' : ` under ${controlContext(node)}`}`);
      if (['test', 'it', 'describe', 'suite'].includes(name)) {
        tokens.push(`case:${print(node.expression)}(${node.arguments.filter(a => !ts.isArrowFunction(a) && !ts.isFunctionExpression(a)).map(print).join(',')})`);
      }
      if (['vi.setConfig', 'jest.setTimeout', 'vi.mock', 'vi.doMock', 'vi.stubGlobal', 'vi.stubEnv', 'vi.spyOn', 'jest.spyOn', 'jest.mock'].includes(print(node.expression))) {
        tokens.push(`test-control:${print(node)}`);
      }
    }
    if (ts.isPropertyAssignment(node) && /timeout|testTimeout|hookTimeout/i.test(print(node.name))) tokens.push(`timeout:${print(node)}`);
    ts.forEachChild(node, walk);
  }
  walk(tree);
  return tokens;
}
export function compareAssertionTokens(before, after, file) {
  const expected = assertionTokens(before, file), current = assertionTokens(after, file);
  const missing = missingCounts(expected, current);
  // New broad bypasses cannot be hidden amongst retained original asserts.
  const controls = value => value.filter(token => token.startsWith('test-control:'));
  const addedControls = missingCounts(controls(current), controls(expected));
  return { file, missing, addedControls, ok: !missing.length && !addedControls.length };
}

function outsideRepository(directory) {
  const real = fs.realpathSync(directory);
  const relative = path.relative(fs.realpathSync(ROOT), real);
  if (!relative || (!relative.startsWith('..' + path.sep) && !path.isAbsolute(relative))) {
    throw new Error('Private evidence/baselines must live outside the repository');
  }
  return real;
}
export function readFixedPrivateBaseline(directory) {
  const privateDir = outsideRepository(directory);
  const data = {};
  for (const [name, expected] of Object.entries(D43_FIXED_BASELINE.hashes)) {
    const bytes = fs.readFileSync(path.join(privateDir, name));
    if (sha(bytes) !== expected) throw new Error(`Fixed baseline SHA mismatch: ${name}`);
    data[name] = bytes.toString('utf8');
  }
  const server = JSON.parse(data['server-baseline.json']);
  const types = data['types-baseline.txt'];
  const manifest = JSON.parse(data['baseline-source-manifest.json']);
  if (server.numTotalTests !== 3706 || server.numFailedTests !== 189 || server.numPassedTests !== 3517
    || parseTypeDiagnostics(types).length !== 2446 || manifest.HEAD !== D43_FIXED_BASELINE.head) throw new Error('Fixed baseline count/HEAD mismatch');
  return { privateDir, server, types, manifest };
}
function safeSource(root, file) {
  if (path.isAbsolute(file) || file.split(/[\\/]/).some(part => part === '..' || part.startsWith('.env')) || !sourceFile(file)) {
    throw new Error(`Unsafe source path: ${file}`);
  }
  const base = fs.realpathSync(root), target = fs.realpathSync(path.join(base, file));
  if (!target.startsWith(base + path.sep)) throw new Error('Source symlink escapes snapshot/workspace');
  return fs.readFileSync(target, 'utf8');
}
export function verifyOriginalTests(privateBaseline, currentRoot = ROOT) {
  const changes = [];
  for (const [file, expectedHash] of Object.entries(privateBaseline.manifest.files)) {
    if (!testFile(file)) continue;
    const before = safeSource(path.join(privateBaseline.privateDir, 'baseline-source'), file);
    if (sha(before) !== expectedHash) throw new Error(`Snapshot source SHA mismatch: ${file}`);
    try {
      const after = safeSource(currentRoot, file);
      const comparison = compareAssertionTokens(before, after, file);
      if (!comparison.ok) changes.push(comparison);
    } catch (error) { changes.push({ file, error: String(error) }); }
  }
  // Compiler/test defaults are not an allowlist mechanism. Never auto-rewrite their baseline.
  for (const file of ['tsconfig.json', 'vitest.config.ts']) {
    const full = path.join(currentRoot, file);
    if (sha(fs.readFileSync(full)) !== privateBaseline.manifest.files[file]) changes.push({ file, error: 'Protected configuration changed: explicit integration review required' });
  }
  return { ok: changes.length === 0, changes };
}
function findTestFiles(root, prefix = '') {
  const files = [];
  for (const entry of fs.readdirSync(path.join(root, prefix), { withFileTypes: true })) {
    if (entry.name.startsWith('.') || ['node_modules', 'dist', 'attached_assets'].includes(entry.name)) continue;
    const file = posix(path.join(prefix, entry.name));
    if (entry.isDirectory()) files.push(...findTestFiles(root, file));
    else if (entry.isFile() && testFile(file)) files.push(file);
  }
  return files.sort();
}
export function newAssertionManifest(privateBaseline, root = ROOT, scope = 'all') {
  const files = {};
  for (const file of findTestFiles(root)) {
    if (scope === 'd43' && !file.includes('d43')) continue;
    if (!privateBaseline.manifest.files[file]) files[file] = assertionTokens(safeSource(root, file), file);
    else {
      const before = assertionTokens(safeSource(path.join(privateBaseline.privateDir, 'baseline-source'), file), file);
      const after = assertionTokens(safeSource(root, file), file);
      const available = multiset(before);
      const added = [];
      for (const token of after) {
        const count = available.get(token) || 0;
        if (count) available.set(token, count - 1); else added.push(token);
      }
      if (added.length) files[file] = after;
    }
  }
  return { version: 1, baselineHead: D43_FIXED_BASELINE.head, scope, sealedAtEpochMs: Date.now(), files };
}
export function verifyNewAssertions(sealed, root = ROOT) {
  if (sealed.version !== 1 || sealed.baselineHead !== D43_FIXED_BASELINE.head || !Number.isSafeInteger(sealed.sealedAtEpochMs)) throw new Error('Invalid new-assertion seal');
  const changes = [];
  for (const [file, expected] of Object.entries(sealed.files)) {
    try {
      const actual = assertionTokens(safeSource(root, file), file);
      const missing = missingCounts(expected, actual);
      const addedControls = missingCounts(actual.filter(token => token.startsWith('test-control:')),
        expected.filter(token => token.startsWith('test-control:')));
      if (missing.length || addedControls.length) changes.push({ file, missing, addedControls });
    } catch (error) { changes.push({ file, error: String(error) }); }
  }
  return { ok: changes.length === 0, sealedFiles: Object.keys(sealed.files).length, changes };
}
export function makeDebtRegister(baseline) {
  const failures = flattenVitest(baseline.server).rows.filter(row => row.status === 'failed');
  const types = parseTypeDiagnostics(baseline.types);
  const rows = failures.map(row => ({ id: row.id, kind: 'test', file: row.file, evidence: row.failureMessages,
    critical: d43IsCritical(`${row.file} ${row.title}`), count: 1 }));
  for (const [fingerprint, count] of multiset(types.map(row => row.fingerprint))) {
    const row = types.find(item => item.fingerprint === fingerprint);
    rows.push({ id: fingerprint, kind: 'type', file: row.file, evidence: row.message,
      critical: d43IsCritical(row.file), count });
  }
  return { version: 1, baselineHead: D43_FIXED_BASELINE.head, createdAtEpochMs: Date.now(),
    entries: rows.map(row => ({ ...row, reason: '原始失败/诊断已固定；根因尚未由负责人核定，不推定环境噪音',
      owner: null, reviewedAtEpochMs: null, status: 'pending-review', waiver: false,
      reviewCondition: row.critical ? '关键身份/资金/库存/迁移链不可豁免；原用例与新增安全用例真实通过并复核' : '责任人核定根因；保留原断言/标题/超时，实际修复后重跑原用例/诊断精确复核' })) };
}
export function validateDebtRegister(register, baseline) {
  const expected = makeDebtRegister(baseline).entries;
  if (register.version !== 1 || register.baselineHead !== D43_FIXED_BASELINE.head || !Array.isArray(register.entries)) throw new Error('Invalid debt register');
  const index = new Map(register.entries.map(row => [row.id, row]));
  const blockers = [];
  if (index.size !== register.entries.length) blockers.push({ reason: 'Duplicate debt identity' });
  for (const row of expected) {
    const entry = index.get(row.id);
    if (!entry || entry.count !== row.count || entry.kind !== row.kind || JSON.stringify(entry.evidence) !== JSON.stringify(row.evidence)) {
      blockers.push({ id: row.id, reason: 'Missing/changed historical evidence' }); continue;
    }
    if (row.critical && entry.waiver !== false) blockers.push({ id: row.id, reason: 'Critical chain cannot be waived' });
    if (!entry.reason?.trim() || !entry.owner?.trim() || !Number.isSafeInteger(entry.reviewedAtEpochMs)
      || !entry.reviewCondition?.trim() || entry.status === 'pending-review') blockers.push({ id: row.id, reason: 'Reason/owner/actual review unresolved' });
  }
  return { ok: blockers.length === 0, entries: expected.length, blockers };
}

function options(args) {
  const out = {};
  for (let i = 0; i < args.length; i += 2) {
    if (!args[i]?.startsWith('--') || !args[i + 1]) throw new Error('Expected --key value pairs');
    out[args[i].slice(2)] = args[i + 1];
  }
  return out;
}
function privateWrite(file, value) {
  outsideRepository(path.dirname(path.resolve(file)));
  fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
}
function rawExit(file) {
  const value = fs.readFileSync(file, 'utf8').trim();
  if (!/^(0|[1-9]\d*)$/.test(value)) throw new Error('Missing raw exit code evidence');
  const result = Number(value);
  if (result > 255) throw new Error('Invalid process exit code');
  return result;
}
export function d43PreservedExit(serverExit, typeExit, gateOk) {
  // 1 and 2 remain visible even when the independent incremental comparison is clean.
  if (serverExit !== 0) return serverExit;
  if (typeExit !== 0) return typeExit;
  return gateOk ? 0 : 1;
}

export function main(argv = process.argv.slice(2)) {
  const [command, ...args] = argv;
  const opts = options(args);
  if (command === 'capture-server' || command === 'capture-types') {
    const directory = outsideRepository(opts['out-dir']);
    const kind = command === 'capture-server' ? 'server' : 'types';
    const stem = path.join(directory, `D43-${kind}`);
    for (const suffix of ['.log', '.exit', '.capture.json', ...(kind === 'server' ? ['.json'] : [])]) {
      if (fs.existsSync(stem + suffix)) throw new Error(`Refusing to overwrite evidence: ${stem + suffix}`);
    }
    const commandArgs = kind === 'server'
      ? ['node_modules/vitest/vitest.mjs', 'run', '--maxWorkers=1', '--minWorkers=1', '--fileParallelism=false', '--reporter=json', `--outputFile=${stem}.json`]
      : ['--max-old-space-size=8192', 'node_modules/typescript/bin/tsc', '--noEmit', '--pretty', 'false'];
    const child = spawnSync(process.execPath, commandArgs, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, NODE_OPTIONS: '', NETWORK_FAIL_CLOSED: '1', DATABASE_URL: '', ORIGINAL_DATABASE_URL: '', DEV_DATABASE_URL: '',
        DEV_BYPASS_AUTH: 'false', KUAIDI100_SUBSCRIPTION_ENABLED: 'false', DOTENV_CONFIG_PATH: '/dev/null', D43_IMPORT_INTEGRATED: '1' } });
    if (child.error || child.signal || child.status === null) throw new Error(`Capture did not complete normally: ${child.error || child.signal}`);
    privateWrite(stem + '.log', (child.stdout || '') + (child.stderr || ''));
    privateWrite(stem + '.exit', `${child.status}\n`);
    privateWrite(stem + '.capture.json', { command: process.execPath, args: commandArgs, rawExit: child.status, epochMs: Date.now(),
      outputSha256: sha((child.stdout || '') + (child.stderr || '')), noDotenvLoader: true });
    console.log(JSON.stringify({ rawExit: child.status, evidence: stem, allGreen: child.status === 0 }));
    return child.status;
  }
  const baseline = readFixedPrivateBaseline(opts['private-dir']);
  if (command === 'init-debt-register') {
    privateWrite(path.join(baseline.privateDir, 'D43-history-register.json'), makeDebtRegister(baseline));
    return 0;
  }
  if (command === 'seal-new-assertions') {
    if (opts.scope && !['all', 'd43'].includes(opts.scope)) throw new Error('scope must be all or d43');
    privateWrite(opts.output || path.join(baseline.privateDir, 'D43-new-assertions.json'), newAssertionManifest(baseline, ROOT, opts.scope || 'all'));
    return 0;
  }
  if (command !== 'verify') throw new Error('Commands: capture-server, capture-types, init-debt-register, seal-new-assertions, verify');
  const server = JSON.parse(fs.readFileSync(opts['server-result'], 'utf8'));
  const types = fs.readFileSync(opts['types-result'], 'utf8');
  const serverExit = rawExit(opts['server-exit']), typeExit = rawExit(opts['types-exit']);
  if (![0, 1].includes(serverExit) || ![0, 2].includes(typeExit)) throw new Error('Tool/crash exit is not a historical failure');
  const testComparison = compareVitest(baseline.server, server);
  const typeComparison = compareTypeDiagnostics(baseline.types, types);
  if ((server.numFailedTests > 0 || testComparison.collectionErrors.length > 0) !== (serverExit !== 0)) throw new Error('Vitest evidence/exit mismatch');
  if ((typeComparison.currentTotal > 0) !== (typeExit !== 0)) throw new Error('tsc evidence/exit mismatch');
  const originalAssertions = verifyOriginalTests(baseline);
  const seal = JSON.parse(fs.readFileSync(opts['assertion-seal'] || path.join(baseline.privateDir, 'D43-new-assertions.json'), 'utf8'));
  const addedAssertions = verifyNewAssertions(seal);
  if (seal.scope !== 'all') {
    addedAssertions.ok = false;
    addedAssertions.changes.push({ error: 'Final integration requires a separately reviewed all-scope new assertion seal' });
  }
  const liveNewAssertions = newAssertionManifest(baseline);
  const unsealedFiles = Object.keys(liveNewAssertions.files).filter(file => !Object.hasOwn(seal.files, file));
  if (unsealedFiles.length) { addedAssertions.ok = false; addedAssertions.changes.push({ unsealedFiles }); }
  const criticalChangedDiagnostics = parseTypeDiagnostics(types).filter(row => {
    if (!d43IsCritical(row.file)) return false;
    const originalSha = baseline.manifest.files[row.file];
    return !originalSha || sha(safeSource(ROOT, row.file)) !== originalSha;
  });
  const history = validateDebtRegister(JSON.parse(fs.readFileSync(path.join(baseline.privateDir, 'D43-history-register.json'), 'utf8')), baseline);
  const incrementalOk = testComparison.incrementalOk && typeComparison.incrementalOk && originalAssertions.ok && addedAssertions.ok;
  const releaseReady = incrementalOk && testComparison.criticalOk && criticalChangedDiagnostics.length === 0 && history.ok;
  const allGreen = serverExit === 0 && typeExit === 0;
  const result = { epochMs: Date.now(), rawExitCodes: { server: serverExit, types: typeExit }, incrementalOk, releaseReady, allGreen,
    testComparison, typeComparison, criticalChangedDiagnostics, originalAssertions, addedAssertions, history,
    notice: '增量比较与全仓原始状态分开；关键链不可豁免，历史责任人未确认不能宣称闭环。' };
  privateWrite(opts.output, result);
  console.log(JSON.stringify({ incrementalOk, releaseReady, rawExitCodes: result.rawExitCodes, output: opts.output }));
  return d43PreservedExit(serverExit, typeExit, releaseReady);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(); }
  catch (error) { console.error(`[D43] ${error instanceof Error ? error.message : error}`); process.exitCode = 1; }
}
