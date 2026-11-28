import type { D41Connection } from "./miban-architecture-d41-security";
export class D41SqlFixture implements D41Connection {
  actors = new Map<string, { id: string; role: string; isLocked: number }>([["1", { id: "1", role: "user", isLocked: 0 }], ["2", { id: "2", role: "admin", isLocked: 0 }]]);
  sessions = new Map<string, { bound_user_id: string | null; expires_at_ms: number }>();
  cart: { id: string; userId: string | null; sessionId: string | null; riceId: string; riceName?: string }[] = [];
  budgets = new Map<string, number>();
  locks = new Set<string>();
  calls: { sql: string; values: unknown[] }[] = [];
  committed = 0; rolledBack = 0; released = 0;
  failure: string | null = null;
  snapshot: Pick<D41SqlFixture, "sessions" | "cart" | "budgets"> | null = null;
  async beginTransaction() { this.snapshot = { sessions: structuredClone(this.sessions), cart: structuredClone(this.cart), budgets: structuredClone(this.budgets) }; }
  async commit() { this.committed++; this.snapshot = null; }
  async rollback() { this.rolledBack++; if (this.snapshot) { this.sessions = this.snapshot.sessions; this.cart = this.snapshot.cart; this.budgets = this.snapshot.budgets; this.snapshot = null; } }
  release() { this.released++; }
  async execute(sql: string, values: unknown[] = []): Promise<any> {
    this.calls.push({ sql, values });
    if (this.failure && sql.includes(this.failure)) throw new Error("injected low-level SQL error");
    const str = (i: number) => String(values[i]);
    const result = (v: unknown) => [v, []];
    if (sql.startsWith("SELECT id,role FROM users")) { const a = this.actors.get(str(0)); return result(a ? [a] : []); }
    if (sql.startsWith("SELECT isLocked FROM users")) { const a = this.actors.get(str(0)); return result(a ? [a] : []); }
    if (sql.startsWith("INSERT INTO miban_d41_cart_sessions")) { this.sessions.set(str(0), { bound_user_id: null, expires_at_ms: Number(values[1]) }); return result({ affectedRows: 1 }); }
    if (sql.startsWith("SELECT bound_user_id,expires_at_ms")) { const s = this.sessions.get(str(0)); return result(s ? [s] : []); }
    if (sql.startsWith("UPDATE miban_d41_cart_sessions")) { const s = this.sessions.get(str(1)); if (s && (s.bound_user_id === null || s.bound_user_id === str(2))) s.bound_user_id = str(0); return result({ affectedRows: s ? 1 : 0 }); }
    if (sql.startsWith("INSERT INTO miban_cart_items")) { this.cart.push({ id: String(this.cart.length + 1), userId: values[0] == null ? null : str(0), sessionId: values[1] == null ? null : str(1), riceId: str(2), riceName: str(3) }); return result({ affectedRows: 1 }); }
    const matches = (r: typeof this.cart[number], offset = 0) => sql.includes("userId IS NULL AND sessionId=?") ? r.userId === null && r.sessionId === str(offset) : r.userId === str(offset);
    if (sql.startsWith("SELECT CAST(id AS CHAR)")) return result(this.cart.filter(r => matches(r)).map(r => ({ ...r, userId: undefined, sessionId: undefined })));
    if (sql.startsWith("DELETE FROM miban_cart_items")) {
      const before = this.cart.length;
      this.cart = this.cart.filter(r => !(sql.includes("WHERE id=?") ? r.id === str(0) && matches(r, 1) : matches(r)));
      return result({ affectedRows: before - this.cart.length });
    }
    if (sql.startsWith("UPDATE miban_cart_items SET userId=")) {
      let affectedRows = 0;
      this.cart.forEach(r => { if (r.userId === null && r.sessionId === str(1)) { r.userId = str(0); r.sessionId = null; affectedRows++; } });
      return result({ affectedRows });
    }
    const budgetKey = `${str(0)}:${str(1)}`;
    if (sql.startsWith("INSERT INTO miban_d41_public_budgets")) { if (!this.budgets.has(budgetKey)) this.budgets.set(budgetKey, 0); return result({ affectedRows: 1 }); }
    if (sql.startsWith("SELECT used_count")) { const v = this.budgets.get(budgetKey); return result(v === undefined ? [] : [{ used_count: v }]); }
    if (sql.startsWith("UPDATE miban_d41_public_budgets")) { this.budgets.set(budgetKey, this.budgets.get(budgetKey)! + 1); return result({ affectedRows: 1 }); }
    if (sql.startsWith("SELECT GET_LOCK")) { const locked = this.locks.has(str(0)); if (!locked) this.locks.add(str(0)); return result([{ acquired: locked ? 0 : 1 }]); }
    if (sql.startsWith("SELECT RELEASE_LOCK")) return result([{ released: this.locks.delete(str(0)) ? 1 : 0 }]);
    throw new Error(`Unexpected fixture SQL: ${sql}`);
  }
}
