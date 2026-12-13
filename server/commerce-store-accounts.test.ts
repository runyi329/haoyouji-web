import { describe, expect, it } from "vitest";
import {
  assertCommerceStoreWithdrawalRecipient,
  canCommerceStoreAdminWithdraw,
  creditCommerceStoreAccountInTransaction,
  debitCommerceStoreAccountInTransaction,
  getCommerceStoreAccountAccess,
  normalizeCommerceStoreAccountAmount,
  normalizeCommerceStoreAccountRequestId,
} from "./commerce-store-accounts";
import { creditUserCnyBalanceInTransaction } from "./db-recharge";

type Handler = (sql: string, params: any[]) => any;

function fakeConn(handler: Handler): any {
  return {
    execute: async (sql: string, params: any[]) => handler(sql, params),
  };
}

describe("commerce store account amount and request validation", () => {
  it("normalizes CNY amounts to two decimals", () => {
    expect(normalizeCommerceStoreAccountAmount("12.3")).toBe("12.30");
    expect(normalizeCommerceStoreAccountAmount("12.34")).toBe("12.34");
    expect(normalizeCommerceStoreAccountAmount("0.01")).toBe("0.01");
    expect(normalizeCommerceStoreAccountAmount("10000000")).toBe("10000000.00");
  });

  it.each(["0", "-1", "1.234", "abc", "1,000", "10000000.01"])("rejects invalid amount %s", (amount) => {
    expect(() => normalizeCommerceStoreAccountAmount(amount)).toThrow();
  });

  it("prefixes and validates idempotency keys", () => {
    expect(normalizeCommerceStoreAccountRequestId("abcdefgh")).toBe("storeacct:abcdefgh");
    expect(() => normalizeCommerceStoreAccountRequestId("short")).toThrow();
    expect(() => normalizeCommerceStoreAccountRequestId("has space")).toThrow();
  });
});

describe("commerce store account admin withdrawal permission", () => {
  it("allows the owner and store admins, not ordinary members", () => {
    expect(canCommerceStoreAdminWithdraw("owner")).toBe(true);
    expect(canCommerceStoreAdminWithdraw("admin")).toBe(true);
    expect(canCommerceStoreAdminWithdraw("member")).toBe(false);
    expect(canCommerceStoreAdminWithdraw(null)).toBe(false);
    expect(canCommerceStoreAdminWithdraw("member", true)).toBe(true);
  });

  it("requires the recipient to be an owner or admin of the same store", () => {
    expect(() => assertCommerceStoreWithdrawalRecipient("owner")).not.toThrow();
    expect(() => assertCommerceStoreWithdrawalRecipient("admin")).not.toThrow();
    expect(() => assertCommerceStoreWithdrawalRecipient("member")).toThrow();
    expect(() => assertCommerceStoreWithdrawalRecipient(null)).toThrow();
  });
});

describe("commerce store account access", () => {
  it("returns owner and member flags from the store row", async () => {
    const conn = fakeConn((sql) => {
      expect(sql).toContain("FROM commerce_stores");
      return [[{ id: 3, store_key: "wangka", name: "旺咔宠物", owner_user_id: 7, member_role: "admin", member_active: 1 }]];
    });
    await expect(getCommerceStoreAccountAccess(conn, 3, 7)).resolves.toMatchObject({
      storeId: 3,
      storeKey: "wangka",
      storeName: "旺咔宠物",
      ownerUserId: 7,
      isOwner: true,
      role: "admin",
      isAdmin: true,
      isMember: true,
    });
  });

  it("returns null for an unknown store", async () => {
    const conn = fakeConn(() => [[]]);
    await expect(getCommerceStoreAccountAccess(conn, 999, 7)).resolves.toBeNull();
  });

  it("marks an active store admin as able to withdraw even when not the owner", async () => {
    const conn = fakeConn(() => [[{ id: 3, store_key: "wangka", name: "旺咔宠物", owner_user_id: 7, member_role: "admin", member_active: 1 }]]);
    await expect(getCommerceStoreAccountAccess(conn, 3, 8)).resolves.toMatchObject({
      ownerUserId: 7,
      isOwner: false,
      role: "admin",
      isAdmin: true,
      isMember: true,
    });
  });
});

describe("commerce store account ledger", () => {
  it("credits an account once and returns the new balance", async () => {
    const calls: string[] = [];
    const conn = fakeConn((sql) => {
      calls.push(sql);
      if (sql.includes("SELECT id, store_id, amount, balance_after FROM commerce_store_account_entries")) return [[]];
      if (sql.includes("INSERT IGNORE INTO commerce_store_accounts")) return [{}];
      if (sql.includes("SELECT id, available_balance, pending_balance")) return [[{ id: 11, available_balance: "10.00", pending_balance: "0.00" }]];
      if (sql.startsWith("UPDATE commerce_store_accounts SET available_balance = available_balance +")) return [{ affectedRows: 1 }];
      if (sql.includes("SELECT available_balance FROM commerce_store_accounts")) return [[{ available_balance: "15.00" }]];
      if (sql.includes("INSERT INTO commerce_store_account_entries")) return [{ insertId: 91 }];
      throw new Error(`unexpected SQL: ${sql}`);
    });
    const result = await creditCommerceStoreAccountInTransaction(conn, {
      storeId: 3,
      amount: "5.00",
      requestId: "credit-0001",
      eventType: "order_settlement",
      commerceOrderId: 88,
    });
    expect(result).toEqual({ entryId: 91, balanceAfter: "15.00", alreadyCompleted: false });
    expect(calls.some((sql) => sql.includes("FOR UPDATE"))).toBe(true);
  });

  it("returns the existing entry for a repeated credit request", async () => {
    const conn = fakeConn((sql) => {
      if (sql.includes("SELECT id, store_id, amount, balance_after FROM commerce_store_account_entries")) return [[{ id: 91, store_id: 3, amount: "5.00", balance_after: "15.00" }]];
      throw new Error(`unexpected SQL: ${sql}`);
    });
    await expect(creditCommerceStoreAccountInTransaction(conn, {
      storeId: 3,
      amount: "5.00",
      requestId: "credit-0001",
    })).resolves.toEqual({ entryId: 91, balanceAfter: "15.00", alreadyCompleted: true });
  });

  it("refuses a debit above the available balance", async () => {
    const conn = fakeConn((sql) => {
      if (sql.includes("SELECT id, store_id, amount, balance_after FROM commerce_store_account_entries")) return [[]];
      if (sql.includes("INSERT IGNORE INTO commerce_store_accounts")) return [{}];
      if (sql.includes("SELECT id, available_balance, pending_balance")) return [[{ id: 11, available_balance: "10.00", pending_balance: "0.00" }]];
      if (sql.startsWith("UPDATE commerce_store_accounts") && sql.includes("available_balance >= CAST")) return [{ affectedRows: 0 }];
      throw new Error(`unexpected SQL: ${sql}`);
    });
    await expect(debitCommerceStoreAccountInTransaction(conn, {
      storeId: 3,
      amount: "10.01",
      requestId: "debit-0001",
    })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("rejects reusing a credit request key for another store", async () => {
    const conn = fakeConn((sql) => {
      if (sql.includes("SELECT id, store_id, amount, balance_after FROM commerce_store_account_entries")) {
        return [[{ id: 91, store_id: 4, amount: "5.00", balance_after: "15.00" }]];
      }
      throw new Error(`unexpected SQL: ${sql}`);
    });
    await expect(creditCommerceStoreAccountInTransaction(conn, {
      storeId: 3,
      amount: "5.00",
      requestId: "credit-0001",
    })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("allows a refund reversal to make the store balance negative", async () => {
    const conn = fakeConn((sql, params) => {
      if (sql.includes("SELECT id, store_id, amount, balance_after FROM commerce_store_account_entries")) return [[]];
      if (sql.includes("INSERT IGNORE INTO commerce_store_accounts")) return [{}];
      if (sql.includes("SELECT id, available_balance, pending_balance")) return [[{ id: 11, available_balance: "10.00", pending_balance: "0.00" }]];
      if (sql.startsWith("UPDATE commerce_store_accounts")) {
        expect(sql).not.toContain("available_balance >= CAST");
        expect(params).toEqual(["70.00", 11]);
        return [{ affectedRows: 1 }];
      }
      if (sql.includes("SELECT available_balance FROM commerce_store_accounts")) return [[{ available_balance: "-60.00" }]];
      if (sql.includes("INSERT INTO commerce_store_account_entries")) return [{ insertId: 93 }];
      throw new Error(`unexpected SQL: ${sql}`);
    });
    await expect(debitCommerceStoreAccountInTransaction(conn, {
      storeId: 3,
      amount: "70.00",
      requestId: "refund-reversal-0001",
      allowNegative: true,
      eventType: "refund",
    })).resolves.toEqual({ entryId: 93, balanceAfter: "-60.00", alreadyCompleted: false });
  });

  it("rejects reusing a debit request key for another amount", async () => {
    const conn = fakeConn((sql) => {
      if (sql.includes("SELECT id, store_id, amount, balance_after FROM commerce_store_account_entries")) {
        return [[{ id: 92, store_id: 3, amount: "5.00", balance_after: "5.00" }]];
      }
      throw new Error(`unexpected SQL: ${sql}`);
    });
    await expect(debitCommerceStoreAccountInTransaction(conn, {
      storeId: 3,
      amount: "6.00",
      requestId: "debit-0002",
    })).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("commerce store withdrawal personal wallet currency", () => {
  it("credits the store withdrawal to the CNY wallet, never to USDT", async () => {
    const calls: Array<{ sql: string; params: any[] }> = [];
    const conn = fakeConn((sql, params) => {
      calls.push({ sql, params });
      if (sql.includes("FROM users WHERE id = ? LIMIT 1 FOR UPDATE")) {
        return [[{ id: 4958143, cny_balance: "3950.00" }]];
      }
      if (sql.includes("FROM af_manual_balances")) {
        return [[{ total: "0.00" }]];
      }
      if (sql.includes("INSERT INTO af_manual_balances")) {
        return [{ insertId: 3000 }];
      }
      throw new Error(`unexpected SQL: ${sql}`);
    });

    await expect(creditUserCnyBalanceInTransaction(
      4958143,
      45,
      "店铺账户提现：旺咔宠物 #1（操作人 章）",
      52,
      conn,
    )).resolves.toBe(3995);

    expect(calls.some(({ sql }) => sql.includes("UPDATE users SET balance"))).toBe(false);
    const insert = calls.find(({ sql }) => sql.includes("INSERT INTO af_manual_balances"));
    expect(insert?.params).toEqual([
      52,
      4958143,
      "45.00000000",
      "[CNY]店铺账户提现：旺咔宠物 #1（操作人 章）",
    ]);
  });

  it("rejects non-positive CNY credits", async () => {
    const conn = fakeConn(() => {
      throw new Error("invalid amount must not reach SQL");
    });
    await expect(creditUserCnyBalanceInTransaction(1, 0, "测试", 52, conn)).rejects.toThrow("人民币入账金额必须大于 0");
  });
});
