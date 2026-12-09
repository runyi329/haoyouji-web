import { describe, expect, it, vi } from "vitest";

const dbMocks = vi.hoisted(() => ({
  getDbConnection: vi.fn(),
  getDbTransactionConnection: vi.fn(),
}));

vi.mock("./db", () => dbMocks);

import { setCommerceStoreOwner } from "./commerce-store-accounts";

function ddlConn(): any {
  return {
    execute: vi.fn(async () => [{}]),
    end: vi.fn(async () => undefined),
  };
}

function txConn(handler: (sql: string, params: any[]) => any): any {
  return {
    execute: vi.fn(async (sql: string, params: any[]) => handler(sql, params)),
    beginTransaction: vi.fn(async () => undefined),
    commit: vi.fn(async () => undefined),
    rollback: vi.fn(async () => undefined),
    release: vi.fn(),
  };
}

describe("setCommerceStoreOwner", () => {
  it("updates the store owner and promotes the member row in one transaction", async () => {
    dbMocks.getDbConnection.mockResolvedValueOnce(ddlConn());
    const conn = txConn((sql) => {
      if (sql.includes("FROM commerce_stores") && sql.includes("FOR UPDATE")) {
        return [[{ id: 3, name: "旺咔宠物" }]];
      }
      if (sql.includes("FROM users")) return [[{ id: 7, name: "胡大叔" }]];
      if (sql.startsWith("UPDATE commerce_stores SET owner_user_id")) return [{}];
      if (sql.includes("INSERT INTO commerce_store_members")) return [{}];
      if (sql.includes("UPDATE commerce_store_members SET role='admin'")) return [{}];
      throw new Error(`unexpected SQL: ${sql}`);
    });
    dbMocks.getDbTransactionConnection.mockResolvedValueOnce(conn);

    await expect(setCommerceStoreOwner({ storeId: 3, ownerUserId: 7 })).resolves.toEqual({
      storeId: 3,
      ownerUserId: 7,
    });
    expect(conn.beginTransaction).toHaveBeenCalledTimes(1);
    expect(conn.commit).toHaveBeenCalledTimes(1);
    expect(conn.rollback).not.toHaveBeenCalled();
    expect(conn.release).toHaveBeenCalled();
    const sqls = conn.execute.mock.calls.map((call: any[]) => String(call[0]));
    expect(sqls.some((sql: string) => sql.includes("INSERT INTO commerce_store_members"))).toBe(true);
    expect(sqls.some((sql: string) => sql.includes("role='admin'"))).toBe(true);
  });

  it("rolls back and reports NOT_FOUND for an unknown store", async () => {
    const conn = txConn((sql) => {
      if (sql.includes("FROM commerce_stores") && sql.includes("FOR UPDATE")) return [[]];
      throw new Error(`unexpected SQL: ${sql}`);
    });
    dbMocks.getDbTransactionConnection.mockResolvedValueOnce(conn);

    await expect(setCommerceStoreOwner({ storeId: 999, ownerUserId: 7 })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(conn.commit).not.toHaveBeenCalled();
    expect(conn.rollback).toHaveBeenCalledTimes(1);
  });

  it("rolls back and reports BAD_REQUEST for an unknown owner account", async () => {
    const conn = txConn((sql) => {
      if (sql.includes("FROM commerce_stores") && sql.includes("FOR UPDATE")) {
        return [[{ id: 3, name: "旺咔宠物" }]];
      }
      if (sql.includes("FROM users")) return [[]];
      throw new Error(`unexpected SQL: ${sql}`);
    });
    dbMocks.getDbTransactionConnection.mockResolvedValueOnce(conn);

    await expect(setCommerceStoreOwner({ storeId: 3, ownerUserId: 404 })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(conn.commit).not.toHaveBeenCalled();
    expect(conn.rollback).toHaveBeenCalledTimes(1);
  });
});
