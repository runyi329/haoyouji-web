import { vi } from "vitest";

process.env.DATABASE_URL = "";
process.env.DEV_BYPASS_AUTH = "false";
const reject = vi.hoisted(() => () => { throw new Error("ROOT REGRESSION: REAL DATABASE/DRIVER FORBIDDEN"); });
vi.mock("./db", () => ({ getDb: reject, getDbConnection: reject, getDbTransactionConnection: reject,
  getActiveZidingLoginBlock: reject, setCurrentIsGuest: () => {} }));
vi.mock("mysql2", () => ({ default: { createConnection: reject, createPool: reject }, createConnection: reject, createPool: reject }));
vi.mock("mysql2/promise", () => ({ default: { createConnection: reject, createPool: reject }, createConnection: reject, createPool: reject }));
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "root-regression-isolated-nonproduction-key" } }));
