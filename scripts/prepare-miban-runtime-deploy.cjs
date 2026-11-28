#!/usr/bin/env node
"use strict";
// Runs before all production DDL and dist switching. No session/user/order writes.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');
const { execFileSync } = require('node:child_process');
const gate = require('./prepare-miban-supplier-deploy.cjs');
const DEFAULTS = Object.freeze({
  AUTH_TRUSTED_ORIGINS: 'https://jiangyuchen.cn,https://www.jiangyuchen.cn',
  AUTH_TRUSTED_PROXY_CIDRS: '127.0.0.1/32,::1/128',
});
function plannedEnvironment(effective) {
  if (!effective.length) throw Error('Runtime workers unavailable');
  const updates = {};
  for (const [key, value] of Object.entries(DEFAULTS)) {
    const values = effective.map(env => env[key]);
    if (values.every(v => v === undefined)) updates[key] = value;
    else if (values.some(v => typeof v !== 'string' || !v.trim())) throw Error('Runtime configuration explicitly empty or inconsistent');
    else if (new Set(values).size !== 1) throw Error('Runtime configuration differs between workers');
  }
  return { updates, environments: effective.map(env => ({ ...env, ...updates })) };
}
function persistMissing(envFile, parse, updates) {
  if (!Object.keys(updates).length) return false;
  const stat = fs.lstatSync(envFile);
  if (!stat.isFile() || stat.isSymbolicLink()) throw Error('Unsafe runtime environment file');
  const before = fs.readFileSync(envFile, 'utf8');
  const current = parse(before);
  for (const key of Object.keys(updates)) if (Object.hasOwn(current, key)) throw Error('Runtime environment changed or overrides a configured value');
  const next = before.replace(/\n*$/, '\n') + Object.entries(updates).map(([key, value]) => `${key}=${value}\n`).join('');
  const temp = `${envFile}.runtime-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
  try {
    const fd = fs.openSync(temp, 'wx', 0o600);
    try { fs.writeFileSync(fd, next); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    if (fs.readFileSync(envFile, 'utf8') !== before) throw Error('Runtime environment changed concurrently');
    fs.renameSync(temp, envFile);
  } finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
  return true;
}
function verifyManifest(manifest, hash) {
  const { hash: expected, ...body } = manifest;
  if (body.format !== 1 || !Array.isArray(body.tables) || !body.tables.length || expected !== hash(body)) throw Error('Runtime manifest integrity failed');
}
async function checkRuntime({ effective, uri, api, manifest, connect }) {
  const plan = plannedEnvironment(effective);
  // NODE_ENV must be genuinely production; do not hide an incorrect PM2 mode.
  for (const env of plan.environments) {
    if (env.NODE_ENV !== 'production') throw Error('Runtime PM2 mode is not production');
    api.d07SecurityConfig(env); // exact startup function, not a weaker duplicate
    if (!env.AUTH_TRUSTED_PROXY_CIDRS?.trim()) throw Error('Runtime trusted HTTPS proxy missing');
  }
  verifyManifest(manifest, api.d08Hash);
  const db = await connect(uri);
  try { await api.d07CheckInfrastructure(db); } finally { await db.end(); }
  return plan;
}
async function main() {
  const appDir = path.resolve(process.argv[2] || '');
  const releaseDir = path.resolve(process.argv[3] || '');
  const envFile = path.join(appDir, '.env');
  const requireApp = createRequire(path.join(appDir, 'package.json'));
  const dotenv = requireApp('dotenv');
  process.chdir(appDir);
  const config = requireApp(path.join(appDir, 'ecosystem.config.cjs'));
  const running = JSON.parse(execFileSync('pm2', ['jlist'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }));
  const effective = gate.validateRuntime(appDir, config, running, dotenv.parse(fs.readFileSync(envFile)), process.env);
  const next = gate.bundleDatabaseFallback(fs.readFileSync(path.join(releaseDir, 'index.js'), 'utf8'));
  const previous = running.some(app => app.name === 'haoyouji-web') ? gate.bundleDatabaseFallback(fs.readFileSync(path.join(appDir, 'dist/index.js'), 'utf8')) : undefined;
  const uri = gate.verifiedMainDatabaseUrl(effective, next, previous);
  const api = require(path.join(releaseDir, 'miban-runtime-preflight.cjs'));
  const manifest = JSON.parse(fs.readFileSync(path.join(releaseDir, 'miban-architecture-d08-manifest.json'), 'utf8'));
  const mysql = requireApp('mysql2/promise');
  const plan = await checkRuntime({ effective, uri, api, manifest, connect: uri => mysql.createConnection({ uri, connectTimeout: 15000, multipleStatements: false, supportBigNumbers: true, bigNumberStrings: true, decimalNumbers: false, ssl: /(?:localhost|127\.0\.0\.1)/.test(uri) ? false : { rejectUnauthorized: false } }) });
  // No persistent change until every startup prerequisite above passes.
  const configured = persistMissing(envFile, dotenv.parse, plan.updates);
  console.log(JSON.stringify({ runtimeSecurityVerified: true, authInfrastructureVerified: true, versionedManifestVerified: true, canonicalConfigurationAdded: configured, databaseTargetUnchanged: true, databaseWrites: false }));
}
module.exports = { DEFAULTS, plannedEnvironment, persistMissing, verifyManifest, checkRuntime };
if (require.main === module) main().catch(error => {
  const code = typeof error.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? error.code : null;
  const known = /^(D07:|Runtime |Unsafe runtime)/.test(error.message || '');
  console.error(code ? `Runtime deployment preflight blocked (${code}); current release unchanged` : known ? `${error.message}; current release unchanged` : 'Runtime deployment preflight blocked (private details suppressed); current release unchanged');
  process.exitCode = 1;
});
