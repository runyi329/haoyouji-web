import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

/**
 * Offline regression: only AST-extracted production function bodies execute.
 * No import of miban.ts, router initialization, credentials, network, or DB.
 * The fixture models committed rows, transaction-local writes/movements, and
 * FIFO exclusive SKU locks held until commit/rollback. Collection policy is
 * injected as active; this is not an integration test of MySQL gap locks,
 * deadlocks, DDL, tRPC authentication/input parsing, or a complete checkout.
 */
const source = readFileSync(new URL("./miban.ts", import.meta.url), "utf8");
const ast = ts.createSourceFile("miban.ts", source, ts.ScriptTarget.Latest, true);

function mutationNode(name: string): ts.ArrowFunction {
  const matches: ts.ArrowFunction[] = [];
  function visit(node: ts.Node) {
    if (ts.isPropertyAssignment(node) && node.name.getText(ast) === name) {
      const call = node.initializer;
      assert.ok(ts.isCallExpression(call), `${name} must be a call`);
      assert.ok(ts.isPropertyAccessExpression(call.expression));
      assert.equal(call.expression.name.text, "mutation");
      assert.equal(call.arguments.length, 1);
      const handler = call.arguments[0];
      assert.ok(ts.isArrowFunction(handler), `${name} must have an inline handler`);
      matches.push(handler);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.equal(matches.length, 1, `expected exactly one ${name}.mutation handler`);
  return matches[0];
}

function functionNode(name: string): ts.FunctionDeclaration {
  const matches = ast.statements.filter(
    (node): node is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(node) && node.name?.text === name
  );
  assert.equal(matches.length, 1, `expected exactly one ${name} declaration`);
  return matches[0];
}

const adminNode = mutationNode("adminUpdateSkuState");
function evaluate<T>(node: ts.ArrowFunction | ts.FunctionDeclaration, deps: Record<string, unknown>): T {
  const expression = ts.isArrowFunction(node)
    ? `const extracted = (${node.getText(ast)});`
    : `${node.getText(ast)}; const extracted = ${node.name!.text};`;
  const compiled = ts.transpileModule(expression, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
    reportDiagnostics: true,
  });
  assert.equal(
    compiled.diagnostics?.filter(d => d.category === ts.DiagnosticCategory.Error).length ?? 0,
    0,
    "extracted production code must transpile"
  );
  // This context has no process, require, import, fetch, or backend globals.
  // Unknown new production dependencies fail instead of importing the backend.
  return runInNewContext(`${compiled.outputText}\nextracted;`, { ...deps }, {
    timeout: 1000,
    contextCodeGeneration: { strings: false, wasm: false },
  }) as T;
}

const PRODUCT = "offline-product";
const SKU = "offline-sku";
const KEY = `${PRODUCT}:${SKU}`;
const ADMIN_ID = 42;
const BUYER_ID = 7;
const product = { key: PRODUCT, skus: [{ id: SKU }] };

type State = {
  is_active: number;
  stock_qty: number;
  commission_enabled: number;
  updated_by: number;
};
type Movement = {
  product_key: string;
  sku_id: string;
  event_type: "manual_adjust" | "order_deduct";
  delta_qty: number;
  stock_before: number;
  stock_after: number;
  operator_user_id: number;
  note: string;
};
type AdminInput = {
  productKey: string;
  skuId: string;
  isActive?: boolean;
  stockQty?: number;
  commissionEnabled?: boolean;
  note?: string;
};
type AdminResult = {
  success: boolean;
  isActive: boolean;
  stockQty: number;
  commissionEnabled: boolean;
};
type AdminHandler = (args: { input: AdminInput; ctx: { user: { id: number } } }) => Promise<AdminResult>;

class OfflineTRPCError extends Error {
  code: string;
  constructor(options: { code: string; message: string }) {
    super(options.message);
    this.code = options.code;
  }
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
function barrier() {
  const entered = deferred();
  const resumed = deferred();
  return { entered: entered.promise, resume: resumed.resolve, reach: async () => {
    entered.resolve();
    await resumed.promise;
  } };
}

// Strict SQL fixtures intentionally fail closed on new SQL, missing FOR UPDATE,
// DDL, altered WHERE predicates, or connection calls outside the transaction.
const SQL = {
  adminSelect: "SELECT is_active, stock_qty, commission_enabled FROM miban_limited_sku_state WHERE product_key = ? AND sku_id = ? LIMIT 1 FOR UPDATE",
  checkoutSelect: "SELECT is_active, stock_qty FROM miban_limited_sku_state WHERE product_key = ? AND sku_id = ? LIMIT 1 FOR UPDATE",
  upsert: "INSERT INTO miban_limited_sku_state (product_key, sku_id, is_active, stock_qty, commission_enabled, updated_by) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE is_active = VALUES(is_active), stock_qty = VALUES(stock_qty), commission_enabled = VALUES(commission_enabled), updated_by = VALUES(updated_by)",
  deduct: "UPDATE miban_limited_sku_state SET stock_qty = stock_qty - ? WHERE product_key = ? AND sku_id = ? AND is_active = 1 AND stock_qty >= ?",
  cartDeduct: "UPDATE miban_limited_sku_state SET stock_qty = ? WHERE product_key = ? AND sku_id = ?",
  manualMovement: "INSERT INTO miban_limited_stock_movements (product_key, sku_id, event_type, delta_qty, stock_before, stock_after, operator_user_id, note) VALUES (?, ?, 'manual_adjust', ?, ?, ?, ?, ?)",
  orderMovement: "INSERT INTO miban_limited_stock_movements (product_key, sku_id, event_type, delta_qty, stock_before, stock_after, operator_user_id, note) VALUES (?, ?, 'order_deduct', ?, ?, ?, ?, ?)",
};

class MemoryStore {
  rows = new Map<string, State>();
  movements: Movement[] = [];
  owners = new Map<string, MemoryConnection>();
  waiters = new Map<string, Array<{ conn: MemoryConnection; ready: ReturnType<typeof deferred> }>>();
  trace: string[] = [];
  private signals = new Map<string, ReturnType<typeof deferred>>();

  constructor(initial?: State) {
    if (initial) this.rows.set(KEY, { ...initial });
  }
  row() { const row = this.rows.get(KEY); return row ? { ...row } : undefined; }
  mark(conn: MemoryConnection, event: string) {
    const key = `${conn.name}:${event}`;
    this.trace.push(key);
    this.signals.get(key)?.resolve();
  }
  waitFor(conn: MemoryConnection, event: string) {
    const key = `${conn.name}:${event}`;
    if (this.trace.includes(key)) return Promise.resolve();
    let signal = this.signals.get(key);
    if (!signal) { signal = deferred(); this.signals.set(key, signal); }
    return signal.promise;
  }
  async acquire(conn: MemoryConnection, key: string) {
    assert.ok(conn.active, "row lock must be acquired inside transaction");
    const owner = this.owners.get(key);
    if (owner && owner !== conn) {
      const ready = deferred();
      const queue = this.waiters.get(key) ?? [];
      queue.push({ conn, ready });
      this.waiters.set(key, queue);
      this.mark(conn, "lock:wait");
      await ready.promise;
    } else {
      this.owners.set(key, conn);
      conn.locks.add(key);
    }
    assert.equal(this.owners.get(key), conn);
    this.mark(conn, "lock:acquired");
  }
  unlock(conn: MemoryConnection) {
    // Array.from deliberately supports the repository's low tsconfig target.
    for (const key of Array.from(conn.locks)) {
      assert.equal(this.owners.get(key), conn);
      const next = this.waiters.get(key)?.shift();
      if (next) {
        this.owners.set(key, next.conn);
        next.conn.locks.add(key);
        next.ready.resolve();
      } else {
        this.owners.delete(key);
        this.waiters.delete(key);
      }
    }
    conn.locks.clear();
  }
}

type Fault = "begin" | "select" | "upsert" | "manual_adjust" | "commit";
class MemoryConnection {
  active = false;
  released = 0;
  locks = new Set<string>();
  writes = new Map<string, State>();
  pendingMovements: Movement[] = [];
  reads: Array<State | undefined> = [];
  calls: string[] = [];
  queries: Array<{ sql: string; params: unknown[] }> = [];
  pauses = new Map<string, ReturnType<typeof barrier>>();
  fault?: Fault;
  readonly failure = new Error("injected transaction failure");

  constructor(readonly db: MemoryStore, readonly name: string) {}
  pauseAt(event: string) { const gate = barrier(); this.pauses.set(event, gate); return gate; }
  async step(event: string) {
    this.calls.push(event);
    this.db.mark(this, event);
    if (this.fault === event) throw this.failure;
    await this.pauses.get(event)?.reach();
  }
  async beginTransaction() {
    assert.equal(this.released, 0);
    assert.equal(this.active, false);
    await this.step("begin");
    this.active = true;
  }
  private read(key: string) {
    const row = this.writes.get(key) ?? this.db.rows.get(key);
    return row ? { ...row } : undefined;
  }
  private requireLock(key: string) {
    assert.ok(this.active, "write must be inside transaction");
    assert.equal(this.db.owners.get(key), this, "write requires the SELECT row lock");
  }
  async execute(rawSql: string, params: unknown[]) {
    assert.ok(this.active, "SQL must follow beginTransaction");
    assert.equal(this.released, 0);
    const sql = rawSql.replace(/\s+/g, " ").trim();
    const kind = (Object.keys(SQL) as Array<keyof typeof SQL>).find(k => SQL[k] === sql);
    assert.ok(kind, `unsupported SQL (DDL/nonlocking reads forbidden): ${sql}`);
    this.queries.push({ sql, params: [...params] });
    if (kind === "adminSelect" || kind === "checkoutSelect") {
      // Production arrays belong to the isolated VM realm; compare host arrays.
      assert.deepEqual(Array.from(params), [PRODUCT, SKU]);
      await this.db.acquire(this, KEY);
      const row = this.read(KEY);
      this.reads.push(row ? { ...row } : undefined);
      await this.step("select");
      return [row ? [{ ...row }] : [], []];
    }
    this.requireLock(KEY);
    if (kind === "upsert") {
      assert.equal(params.length, 6);
      assert.deepEqual(Array.from(params).slice(0, 2), [PRODUCT, SKU]);
      this.writes.set(KEY, {
        is_active: Number(params[2]), stock_qty: Number(params[3]),
        commission_enabled: Number(params[4]), updated_by: Number(params[5]),
      });
      await this.step("upsert");
    } else if (kind === "deduct" || kind === "cartDeduct") {
      assert.deepEqual(Array.from(params).slice(1, 3), [PRODUCT, SKU]);
      const row = this.read(KEY)!;
      if (kind === "deduct") {
        assert.equal(params.length, 4);
        assert.equal(params[0], params[3]);
        if (row.is_active !== 1 || row.stock_qty < Number(params[3])) {
          await this.step("deduct");
          return [{ affectedRows: 0 }, []];
        }
        row.stock_qty -= Number(params[0]);
      } else {
        assert.equal(params.length, 3);
        row.stock_qty = Number(params[0]);
      }
      this.writes.set(KEY, row);
      await this.step("deduct");
    } else {
      assert.equal(params.length, 7);
      assert.deepEqual(Array.from(params).slice(0, 2), [PRODUCT, SKU]);
      const event = kind === "manualMovement" ? "manual_adjust" : "order_deduct";
      this.pendingMovements.push({
        product_key: String(params[0]), sku_id: String(params[1]), event_type: event,
        delta_qty: Number(params[2]), stock_before: Number(params[3]), stock_after: Number(params[4]),
        operator_user_id: Number(params[5]), note: String(params[6]),
      });
      await this.step(event);
    }
    return [{ affectedRows: 1 }, []];
  }
  async commit() {
    assert.ok(this.active);
    // Barrier is before atomic publication, while both stock and movement are staged.
    await this.step("commit");
    for (const [key, row] of Array.from(this.writes.entries())) this.db.rows.set(key, { ...row });
    this.db.movements.push(...this.pendingMovements);
    this.finish();
  }
  async rollback() { await this.step("rollback"); this.finish(); }
  private finish() {
    this.writes.clear();
    this.pendingMovements = [];
    this.active = false;
    this.db.unlock(this);
  }
  release() {
    assert.equal(this.active, false, "transaction must end before release");
    assert.equal(this.locks.size, 0, "release must not leak a row lock");
    assert.equal(this.released, 0, "release must occur exactly once");
    this.released++;
    this.calls.push("release");
    this.db.mark(this, "release");
  }
}

const initialState = (overrides: Partial<State> = {}): State => ({
  is_active: 1, stock_qty: 8, commission_enabled: 0, updated_by: 9, ...overrides,
});
const closeConnection = evaluate<(conn: MemoryConnection) => Promise<void>>(
  functionNode("closeLimitedStockTransactionConnection"), {}
);

function fixture(initial: State | undefined = initialState(), names = ["admin"]) {
  const db = new MemoryStore(initial);
  const connections = names.map(name => new MemoryConnection(db, name));
  const available = [...connections];
  const getConnection = vi.fn(async () => {
    const conn = available.shift();
    assert.ok(conn, "unexpected connection acquisition");
    conn.calls.push("get");
    db.mark(conn, "get");
    return conn;
  });
  const getProduct = vi.fn((key: string) => key === PRODUCT ? product : null);
  const getSku = vi.fn((candidate: typeof product, id: string) => candidate.skus.find(sku => sku.id === id) ?? null);
  const close = vi.fn(closeConnection);
  const deps = {
    TRPCError: OfflineTRPCError,
    getMibanLimitedProduct: getProduct,
    getMibanLimitedProductSku: getSku,
    getLimitedStockTransactionConnection: getConnection,
    closeLimitedStockTransactionConnection: close,
    // Collection policy is separate from the SKU lock regression under test.
    getMibanLimitedProductCollectionSlug: () => "offline-collection",
    assertMibanLimitedCollectionActive: vi.fn(async (_conn: unknown, _slug: string, locked: boolean) => { assert.equal(locked, true); }),
    readMibanLimitedCollectionStates: vi.fn(async (_conn: unknown, locked: boolean) => { assert.equal(locked, true); return new Map(); }),
    isMibanLimitedProductCollectionActive: () => true,
  };
  const handler = evaluate<AdminHandler>(adminNode, deps);
  const single = evaluate<(p: string, s: string, q: number, user: number, order: string) => Promise<boolean>>(
    functionNode("reserveLimitedSkuStock"), deps
  );
  const cart = evaluate<(lines: Array<{ productKey: string; skuId: string; quantity: number }>, user: number, order: string) => Promise<unknown[]>>(
    functionNode("reserveLimitedSkuStocks"), deps
  );
  return {
    db, connections, getConnection, getProduct, getSku, close,
    admin: (input: Partial<AdminInput> = {}) => handler({
      input: { productKey: PRODUCT, skuId: SKU, ...input }, ctx: { user: { id: ADMIN_ID } },
    }),
    checkout: async (actor: "single" | "cart", quantity = 1) => actor === "single"
      ? single(PRODUCT, SKU, quantity, BUYER_ID, "OFFLINE-ORDER")
      : cart([{ productKey: PRODUCT, skuId: SKU, quantity }], BUYER_ID, "OFFLINE-ORDER"),
  };
}
function assertReleased(f: ReturnType<typeof fixture>) {
  expect(f.connections.map(conn => conn.released)).toEqual(f.connections.map(() => 1));
  expect(f.connections.every(conn => !conn.active && conn.locks.size === 0 && conn.writes.size === 0 && conn.pendingMovements.length === 0)).toBe(true);
  expect(f.db.owners.size).toBe(0);
  expect(f.db.waiters.size).toBe(0);
  expect(f.close).toHaveBeenCalledTimes(f.connections.length);
  f.connections.forEach(conn => expect(f.close).toHaveBeenCalledWith(conn));
}
const toggles = [
  { label: "上架", state: initialState({ is_active: 0 }), input: { isActive: true }, active: 1, commission: 0 },
  { label: "开启奖金", state: initialState(), input: { commissionEnabled: true }, active: 1, commission: 1 },
  { label: "关闭奖金", state: initialState({ commission_enabled: 1 }), input: { commissionEnabled: false }, active: 1, commission: 0 },
];
const actors = ["single", "cart"] as const;

describe("adminUpdateSkuState: AST-extracted production handler, offline transactional SKU locks", () => {
  for (const actor of actors) {
    it.each(toggles)(`管理员先锁/$label，${actor} checkout 等待，8→7 不回写成8`, async scenario => {
      const f = fixture(scenario.state, ["admin", "checkout"]);
      const [admin, checkout] = f.connections;
      const gate = admin.pauseAt("select");
      const adminResult = f.admin(scenario.input);
      let checkoutResult: Promise<unknown> | undefined;
      try {
        await gate.entered;
        checkoutResult = f.checkout(actor);
        await f.db.waitFor(checkout, "lock:wait");
        expect(admin.reads[0]?.stock_qty).toBe(8);
        expect(checkout.reads).toEqual([]);
        expect(checkout.calls).not.toContain("deduct");
        expect(f.db.row()).toEqual(scenario.state);
        expect(f.db.owners.get(KEY)).toBe(admin);
      } finally { gate.resume(); }
      expect(await adminResult).toEqual({ success: true, isActive: true, stockQty: 8, commissionEnabled: Boolean(scenario.commission) });
      await checkoutResult;
      expect(checkout.reads[0]).toMatchObject({ stock_qty: 8, is_active: scenario.active, commission_enabled: scenario.commission });
      expect(f.db.row()).toMatchObject({ stock_qty: 7, is_active: scenario.active, commission_enabled: scenario.commission });
      expect(f.db.movements).toHaveLength(1);
      expect(f.db.movements[0]).toMatchObject({ event_type: "order_deduct", delta_qty: -1, stock_before: 8, stock_after: 7 });
      expect(admin.calls).toEqual(["get", "begin", "select", "upsert", "commit", "release"]);
      expect(f.db.trace.indexOf("admin:commit")).toBeLessThan(f.db.trace.indexOf("checkout:select"));
      assertReleased(f);
    });

    it.each([
      { label: "下架", input: { isActive: false }, active: 0, commission: 0 },
      { label: "开启奖金", input: { commissionEnabled: true }, active: 1, commission: 1 },
    ])(`checkout ${actor} 先锁并扣减，管理员$label等待读到7，不恢复成8`, async scenario => {
      const f = fixture(initialState(), ["checkout", "admin"]);
      const [checkout, admin] = f.connections;
      const gate = checkout.pauseAt("deduct");
      const checkoutResult = f.checkout(actor);
      let adminResult: Promise<AdminResult> | undefined;
      try {
        await gate.entered;
        expect(checkout.writes.get(KEY)?.stock_qty).toBe(7);
        expect(f.db.row()?.stock_qty).toBe(8); // uncommitted deduction is invisible
        adminResult = f.admin(scenario.input);
        await f.db.waitFor(admin, "lock:wait");
        expect(admin.reads).toEqual([]);
        expect(admin.calls).not.toContain("upsert");
        expect(f.db.owners.get(KEY)).toBe(checkout);
      } finally { gate.resume(); }
      await checkoutResult;
      expect(await adminResult).toEqual({ success: true, isActive: Boolean(scenario.active), stockQty: 7, commissionEnabled: Boolean(scenario.commission) });
      expect(admin.reads[0]?.stock_qty).toBe(7);
      expect(f.db.row()).toMatchObject({ stock_qty: 7, is_active: scenario.active, commission_enabled: scenario.commission });
      expect(f.db.movements.map(m => m.event_type)).toEqual(["order_deduct"]);
      expect(f.db.trace.indexOf("checkout:commit")).toBeLessThan(f.db.trace.indexOf("admin:select"));
      assertReleased(f);
    });

    it(`管理员先下架，${actor} checkout 等锁后拒绝，不扣库存`, async () => {
      const f = fixture(initialState(), ["admin", "checkout"]);
      const [admin, checkout] = f.connections;
      const gate = admin.pauseAt("select");
      const adminResult = f.admin({ isActive: false });
      let rejection: Promise<void> | undefined;
      try {
        await gate.entered;
        // Attach rejection assertion before unblocking to avoid unhandled rejection.
        rejection = expect(f.checkout(actor)).rejects.toMatchObject({ code: "NOT_FOUND" });
        await f.db.waitFor(checkout, "lock:wait");
        expect(checkout.reads).toEqual([]);
      } finally { gate.resume(); }
      await adminResult;
      await rejection;
      expect(checkout.reads[0]).toMatchObject({ is_active: 0, stock_qty: 8 });
      expect(checkout.calls).toEqual(["get", "begin", "select", "rollback", "release"]);
      expect(f.db.row()).toMatchObject({ is_active: 0, stock_qty: 8 });
      expect(f.db.movements).toEqual([]);
      assertReleased(f);
    });
  }

  it.each([
    { after: 11, delta: 3, note: "盘点补货", expectedNote: "盘点补货" },
    { after: 3, delta: -5, note: undefined, expectedNote: "管理员调整库存" },
    { after: 0, delta: -8, note: "", expectedNote: "管理员调整库存" },
  ])("手调8→$after，库存与准确manual_adjust流水仅在同一次commit发布", async scenario => {
    const f = fixture();
    const conn = f.connections[0];
    const gate = conn.pauseAt("commit");
    const result = f.admin({ stockQty: scenario.after, isActive: false, commissionEnabled: true, note: scenario.note });
    const movement: Movement = {
      product_key: PRODUCT, sku_id: SKU, event_type: "manual_adjust", delta_qty: scenario.delta,
      stock_before: 8, stock_after: scenario.after, operator_user_id: ADMIN_ID, note: scenario.expectedNote,
    };
    try {
      await gate.entered;
      expect(f.db.row()).toEqual(initialState());
      expect(f.db.movements).toEqual([]);
      expect(conn.writes.get(KEY)).toEqual(initialState({ stock_qty: scenario.after, is_active: 0, commission_enabled: 1, updated_by: ADMIN_ID }));
      expect(conn.pendingMovements).toEqual([movement]);
      expect(f.db.owners.get(KEY)).toBe(conn);
    } finally { gate.resume(); }
    expect(await result).toMatchObject({ success: true, stockQty: scenario.after, isActive: false, commissionEnabled: true });
    expect(f.db.row()?.stock_qty).toBe(scenario.after);
    expect(f.db.movements).toEqual([movement]);
    expect(conn.calls).toEqual(["get", "begin", "select", "upsert", "manual_adjust", "commit", "release"]);
    assertReleased(f);
  });

  it("流水插入失败，库存/上下架/奖金/updated_by整体rollback，保留原异常并release", async () => {
    const f = fixture();
    const conn = f.connections[0];
    conn.fault = "manual_adjust";
    await expect(f.admin({ stockQty: 2, isActive: false, commissionEnabled: true })).rejects.toBe(conn.failure);
    expect(f.db.row()).toEqual(initialState());
    expect(f.db.movements).toEqual([]);
    expect(conn.calls).toEqual(["get", "begin", "select", "upsert", "manual_adjust", "rollback", "release"]);
    expect(conn.calls).not.toContain("commit");
    assertReleased(f);
  });

  it.each(["begin", "select", "upsert", "commit"] as const)("%s失败仍rollback和release，不提交库存或流水", async fault => {
    const f = fixture();
    const conn = f.connections[0];
    conn.fault = fault;
    await expect(f.admin({ stockQty: 12, isActive: false, commissionEnabled: true })).rejects.toBe(conn.failure);
    expect(f.db.row()).toEqual(initialState());
    expect(f.db.movements).toEqual([]);
    expect(conn.calls.slice(-2)).toEqual(["rollback", "release"]);
    assertReleased(f);
  });

  it.each([
    { productKey: "missing-product", skuId: SKU },
    { productKey: PRODUCT, skuId: "missing-sku" },
  ])("invalid SKU $productKey/$skuId在获取连接前拒绝", async input => {
    const f = fixture();
    await expect(f.admin(input)).rejects.toMatchObject({ code: "NOT_FOUND", message: "商品规格不存在" });
    expect(f.getConnection).not.toHaveBeenCalled();
    expect(f.close).not.toHaveBeenCalled();
    expect(f.connections[0].calls).toEqual([]);
    expect(f.connections[0].released).toBe(0);
    expect(f.db.row()).toEqual(initialState());
    expect(f.db.movements).toEqual([]);
  });

  it("同值手调与无参数状态更新不产生虚假的manual_adjust", async () => {
    const f = fixture(initialState(), ["same-stock", "no-op"]);
    await f.admin({ stockQty: 8 });
    await f.admin();
    expect(f.db.row()).toEqual(initialState({ updated_by: ADMIN_ID }));
    expect(f.db.movements).toEqual([]);
    expect(f.connections.map(conn => conn.calls)).toEqual([
      ["get", "begin", "select", "upsert", "commit", "release"],
      ["get", "begin", "select", "upsert", "commit", "release"],
    ]);
    assertReleased(f);
  });

  it("缺省SKU状态使用生产handler的active=true/stock=-1/commission=false", async () => {
    const f = fixture();
    f.db.rows.clear();
    expect(await f.admin()).toEqual({ success: true, isActive: true, stockQty: -1, commissionEnabled: false });
    expect(f.db.row()).toEqual(initialState({ stock_qty: -1, updated_by: ADMIN_ID }));
    expect(f.db.movements).toEqual([]);
    assertReleased(f);
  });

  it.each([
    { before: 8, after: -1, delta: 0 },
    { before: -1, after: 5, delta: 0 },
    { before: -1, after: 0, delta: 0 },
    { before: 0, after: -1, delta: 0 },
    { before: 0, after: 4, delta: 4 },
  ])("不限/售罄转换$before→$after保留精确before/after，delta=$delta", async scenario => {
    const f = fixture(initialState({ stock_qty: scenario.before }));
    const result = await f.admin({ stockQty: scenario.after });
    expect(result.stockQty).toBe(scenario.after);
    expect(f.db.row()?.stock_qty).toBe(scenario.after);
    expect(f.db.movements).toHaveLength(1);
    expect(f.db.movements[0]).toMatchObject({ event_type: "manual_adjust", delta_qty: scenario.delta, stock_before: scenario.before, stock_after: scenario.after });
    assertReleased(f);
  });

  for (const actor of actors) {
    it(`${actor} checkout：-1不限库存，运营切换保持-1且不扣减、不产生库存流水`, async () => {
      const f = fixture(initialState({ stock_qty: -1 }), ["admin", "checkout"]);
      expect((await f.admin({ commissionEnabled: true })).stockQty).toBe(-1);
      expect(await f.checkout(actor, 100)).toEqual(actor === "single" ? false : []);
      expect(f.db.row()).toMatchObject({ stock_qty: -1, commission_enabled: 1 });
      expect(f.db.movements).toEqual([]);
      expect(f.connections[1].calls).not.toContain("deduct");
      assertReleased(f);
    });

    it(`${actor} checkout：0售罄，运营切换保持0，拒绝订单且不扣成负库存`, async () => {
      const f = fixture(initialState({ stock_qty: 0 }), ["admin", "checkout"]);
      expect((await f.admin({ commissionEnabled: true })).stockQty).toBe(0);
      await expect(f.checkout(actor)).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(f.db.row()).toMatchObject({ stock_qty: 0, commission_enabled: 1 });
      expect(f.db.movements).toEqual([]);
      expect(f.connections[1].calls).toEqual(["get", "begin", "select", "rollback", "release"]);
      assertReleased(f);
    });
  }

  it("真实连接关闭辅助兼容无release连接的end回退，并吞掉清理异常", async () => {
    const closeAny = evaluate<(conn: object) => Promise<void>>(functionNode("closeLimitedStockTransactionConnection"), {});
    const end = vi.fn(async () => {});
    await closeAny({ end });
    expect(end).toHaveBeenCalledTimes(1);
    const release = vi.fn(() => { throw new Error("release failure"); });
    const unusedEnd = vi.fn(async () => {});
    await expect(closeAny({ release, end: unusedEnd })).resolves.toBeUndefined();
    expect(release).toHaveBeenCalledTimes(1);
    expect(unusedEnd).not.toHaveBeenCalled();
    const failedEnd = vi.fn(async () => { throw new Error("end failure"); });
    await expect(closeAny({ end: failedEnd })).resolves.toBeUndefined();
    expect(failedEnd).toHaveBeenCalledTimes(1);
  });
});
