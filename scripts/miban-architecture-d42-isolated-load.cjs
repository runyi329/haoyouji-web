#!/usr/bin/env node
"use strict";
const { spawnSync } = require("node:child_process");
const { resolve } = require("node:path");
const root = resolve(__dirname, "..");
const output = process.argv[2] || "/home/ubuntu/miban-platform-architecture-implementation-20261128/d42-isolated-load-metrics.json";
if (!/^\/home\/ubuntu\/miban-platform-architecture-implementation-20261128\/d42-[a-z0-9-]+\.json$/.test(output)) throw new Error("D42 only writes an owned result path");
for (const key of ["DATABASE_URL", "ORIGINAL_DATABASE_URL", "DEV_DATABASE_URL"]) if (process.env[key]) throw new Error("D42 refuses configured database URLs; explicitly clear all three before running");
if (process.env.NODE_OPTIONS && /(?:--require|--import|--env-file|-r\s)/.test(process.env.NODE_OPTIONS)) throw new Error("D42 refuses preloaded modules/env files");
const result = spawnSync(process.execPath, ["node_modules/vitest/vitest.mjs", "run", "server/miban-architecture-d42-load.test.ts", "--maxWorkers=1", "--minWorkers=1", "--no-file-parallelism"], {
  cwd: root, stdio: "inherit", env: { ...process.env, NETWORK_FAIL_CLOSED: "1", DATABASE_URL: "", ORIGINAL_DATABASE_URL: "", DEV_DATABASE_URL: "", DEV_BYPASS_AUTH: "false", KUAIDI100_SUBSCRIPTION_ENABLED: "false", D42_LOAD_RESULT_PATH: output },
});
if (result.error) throw result.error;
process.exit(result.status === null ? 1 : result.status);
