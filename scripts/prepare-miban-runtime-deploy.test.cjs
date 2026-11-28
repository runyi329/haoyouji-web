const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const dotenv = require('dotenv');
const gate = require('./prepare-miban-runtime-deploy.cjs');
const { buildSync } = require('esbuild');
const built = buildSync({ entryPoints: [path.join(__dirname, 'miban-runtime-preflight-entry.ts')], platform: 'node', packages: 'external', bundle: true, format: 'cjs', write: false, logLevel: 'silent' });
const mod = { exports: {} };
new Function('require', 'module', 'exports', built.outputFiles[0].text)(require, mod, mod.exports);
const api = mod.exports;
const production = { NODE_ENV: 'production', JWT_SECRET: 'runtime-fixture-key-only-not-production-123456789' };
const body = { format: 1, tables: [{ name: 'fixture' }], unresolved: [] };
const manifest = { ...body, hash: api.d08Hash(body) };
function check(env = production, fail = false) {
  const calls = [];
  return { calls, run: () => gate.checkRuntime({ effective: [env], uri: 'fixture', api, manifest, connect: async () => ({ execute: async sql => { calls.push(sql); if (fail) throw Object.assign(Error('private data'), { code: 'ER_NO_SUCH_TABLE' }); return [[], []]; }, end: async () => { calls.push('END'); } }) }) };
}
test('exact real D07 startup checks reject missing configuration; bounded plan supplies existing canonical HTTPS hosts only', () => {
  assert.throws(() => api.d07SecurityConfig(production), /trusted origins required/);
  const plan = gate.plannedEnvironment([production]);
  assert.deepEqual(plan.updates, gate.DEFAULTS);
  assert.deepEqual(api.d07SecurityConfig(plan.environments[0]).origins, ['https://jiangyuchen.cn', 'https://www.jiangyuchen.cn']);
  assert.equal(plan.environments[0].JWT_SECRET, production.JWT_SECRET);
  assert.equal(plan.environments[0].AUTH_TRUSTED_PROXY_CIDRS, '127.0.0.1/32,::1/128');
});
test('existing configured values are preserved; explicit empty or mixed worker settings fail closed', () => {
  const set = { ...production, AUTH_TRUSTED_ORIGINS: 'https://existing.example', AUTH_TRUSTED_PROXY_CIDRS: '10.0.0.1/32' };
  assert.deepEqual(gate.plannedEnvironment([set]).updates, {});
  for (const key of Object.keys(gate.DEFAULTS)) {
    assert.throws(() => gate.plannedEnvironment([{ ...production, [key]: '' }]), /empty/);
    assert.throws(() => gate.plannedEnvironment([production, { ...production, [key]: gate.DEFAULTS[key] }]), /inconsistent/);
  }
});
test('preflight runs exactly the real two LIMIT 0 reads and closes its connection; no DDL or business write', async () => {
  const probe = check(); await probe.run();
  assert.equal(probe.calls.length, 3);
  assert(probe.calls.slice(0, 2).every(sql => /^SELECT .* FROM d07_auth_(versions|devices) LIMIT 0$/.test(sql)));
  assert.equal(probe.calls[2], 'END');
});
test('missing auth infrastructure rejects and closes connection rather than migrating', async () => {
  const probe = check(production, true); await assert.rejects(probe.run(), { code: 'ER_NO_SUCH_TABLE' });
  assert.equal(probe.calls.at(-1), 'END');
  assert(probe.calls.every(sql => sql === 'END' || sql.startsWith('SELECT ')));
});
test('wrong mode, weak key, bypass and unsafe configured origins reject before database connection', async () => {
  for (const env of [{ NODE_ENV: 'development' }, { JWT_SECRET: 'short' }, { DEV_BYPASS_AUTH: 'true' }, { AUTH_TRUSTED_ORIGINS: 'http://jiangyuchen.cn' }, { AUTH_TRUSTED_ORIGINS: 'https://jiangyuchen.cn/' }]) {
    const probe = check({ ...production, ...env }); await assert.rejects(probe.run()); assert.deepEqual(probe.calls, []);
  }
});
test('versioned manifest integrity is mandatory and never grants a write release', () => {
  gate.verifyManifest(manifest, api.d08Hash);
  for (const bad of [{ ...manifest, hash: 'bad' }, { ...manifest, format: 2 }, { ...manifest, tables: [] }]) assert.throws(() => gate.verifyManifest(bad, api.d08Hash));
});
function temporary(work) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'runtime-deploy-test-')); try { return work(dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); } }
test('atomic environment append changes only missing non-secret keys, keeps existing values and uses 0600', () => temporary(dir => {
  const file = path.join(dir, '.env'); const before = 'JWT_SECRET=existing-key\nDATABASE_URL=unchanged-target\nOTHER=keep\n'; fs.writeFileSync(file, before);
  assert.equal(gate.persistMissing(file, dotenv.parse, gate.DEFAULTS), true);
  const after = fs.readFileSync(file, 'utf8'); assert(after.startsWith(before)); assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.equal(dotenv.parse(after).DATABASE_URL, 'unchanged-target');
  assert.equal(gate.persistMissing(file, dotenv.parse, {}), false);
  assert.throws(() => gate.persistMissing(file, dotenv.parse, gate.DEFAULTS), /configured value/);
}));
test('symlink environment and explicit file settings are never replaced', () => temporary(dir => {
  const file = path.join(dir, '.env'); fs.writeFileSync(file, 'AUTH_TRUSTED_ORIGINS=\n'); const before = fs.readFileSync(file, 'utf8');
  assert.throws(() => gate.persistMissing(file, dotenv.parse, gate.DEFAULTS)); assert.equal(fs.readFileSync(file, 'utf8'), before);
  fs.symlinkSync(file, file + '.link'); assert.throws(() => gate.persistMissing(file + '.link', dotenv.parse, gate.DEFAULTS), /Unsafe/);
}));
function rollback(scenario) { temporary(dir => {
  for (const name of ['old', 'next', 'someone-else']) { fs.mkdirSync(path.join(dir, name, 'public'), { recursive: true }); fs.writeFileSync(path.join(dir, name, 'index.js'), 'fixture'); fs.writeFileSync(path.join(dir, name, 'public/index.html'), 'fixture'); }
  fs.symlinkSync(path.join(dir, 'old'), path.join(dir, 'dist'));
  const script = `set -euo pipefail\nAPP_DIR="$2"; CURRENT_DIST="$APP_DIR/old"; RELEASE_DIR="$APP_DIR/next"; EXPECTED_SHA=fixture; APP_PORT=1\nsource "$1"\nmiban_restart_existing_pm2(){ echo restarted >> "$APP_DIR/restarts"; }\ncurl(){ return 0; }\nmiban_install_rollback_guard\n${scenario.command}\n`;
  const result = spawnSync('bash', ['-c', script, 'fixture', path.join(__dirname, 'miban-deploy-rollback.sh'), dir], { encoding: 'utf8' });
  assert.equal(result.status, scenario.status, result.stderr); assert.equal(fs.realpathSync(path.join(dir, 'dist')), path.join(dir, scenario.target));
  assert.equal(fs.existsSync(path.join(dir, 'restarts')), !!scenario.restarted);
  if (scenario.restarted) assert.match(result.stdout, /ROLLBACK_HTTP_OK/);
}); }
const switchToNext = 'ln -s "$RELEASE_DIR" "$APP_DIR/new"; mv -Tf "$APP_DIR/new" "$APP_DIR/dist"; MIBAN_RELEASE_SWITCHED=1;';
test('failed switched deployment really restores prior symlink, restarts once, and remains failed', () => rollback({ command: `${switchToNext}\nexit 17`, status: 17, target: 'old', restarted: true }));
test('failure before switch leaves old service untouched', () => rollback({ command: 'exit 9', status: 9, target: 'old' }));
test('rollback cannot overwrite a newer release owned by someone else', () => rollback({ command: `${switchToNext}\nln -s "$APP_DIR/someone-else" "$APP_DIR/new"; mv -Tf "$APP_DIR/new" "$APP_DIR/dist"; exit 18`, status: 18, target: 'someone-else' }));
test('successful switched deployment stays on new release with no recovery restart', () => rollback({ command: `${switchToNext}\nexit 0`, status: 0, target: 'next' }));
test('workflow ships manifest and preflight, checks startup before DDL/switch, guards until every existing health check', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/deploy.yml'), 'utf8');
  assert(workflow.includes('cp scripts/miban-architecture-d08-manifest.json dist/miban-architecture-d08-manifest.json'));
  const runtime = workflow.indexOf('node "$RELEASE_DIR/prepare-miban-runtime-deploy.cjs"');
  assert(runtime > 0 && runtime < workflow.indexOf('node "$RELEASE_DIR/prepare-miban-supplier-deploy.cjs"'));
  assert(runtime < workflow.indexOf('mv -Tf "$APP_DIR/.dist-next"'));
  assert(workflow.indexOf('miban_install_rollback_guard') < workflow.indexOf('mv -Tf "$APP_DIR/.dist-next"'));
  assert(workflow.indexOf('trap - EXIT') > workflow.indexOf("data.get('mode') == 'close-confirmed'"));
  assert(workflow.includes('https://jiangyuchen.cn/api/auth/d07-csrf'));
});
