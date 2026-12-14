import type { Express, Request, Response } from "express";
import { ethers } from "ethers";
import { getDbConnection } from "./db";
import { sdk } from "./_core/sdk";
import { d07RequireRequestSession } from "./miban-architecture-d07-sessions";
import { normalizeDappChainId } from "./dapp-chains";
import { ensureDappWalletBindingTable } from "./dapp-wallet-bindings";

const TABLE_NAME = "dapp_wallet_connections";
const ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;

let tableReady = false;
let tablePromise: Promise<void> | null = null;

export async function ensureDappWalletConnectionTable(): Promise<void> {
  if (tableReady) return;
  if (!tablePromise) {
    tablePromise = (async () => {
      const connection = await getDbConnection();
      if (!connection) throw new Error("数据库不可用");
      await connection.execute(`
        CREATE TABLE IF NOT EXISTS ${TABLE_NAME} (
          user_id INT NOT NULL PRIMARY KEY,
          address VARCHAR(42) NOT NULL,
          chain_id INT NOT NULL,
          connected_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      tableReady = true;
    })().catch((error) => {
      tablePromise = null;
      throw error;
    });
  }
  return tablePromise;
}

function normalizeAddress(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!ADDRESS_PATTERN.test(trimmed)) return null;
  try {
    return ethers.getAddress(trimmed).toLowerCase();
  } catch {
    return null;
  }
}

function normalizeChainId(value: unknown): number | null {
  return normalizeDappChainId(value);
}

function checksumAddress(value: unknown): string {
  const address = String(value || "").toLowerCase();
  try {
    return ethers.getAddress(address);
  } catch {
    return address;
  }
}

async function requireNativeUser(req: Request, res: Response) {
  if (req.headers["x-view-as-user-id"]) {
    res.status(403).json({ error: "身份代入模式下不能管理钱包连接状态" });
    return null;
  }
  try {
    const user = await sdk.authenticateRequest(req);
    const session = d07RequireRequestSession(req);
    if (session.mode !== "native") {
      res.status(403).json({ error: "只读支持会话不能管理钱包连接状态" });
      return null;
    }
    return user;
  } catch {
    res.status(401).json({ authenticated: false, error: "请先登录脉动网账号" });
    return null;
  }
}

async function readConnection(userId: number) {
  await ensureDappWalletConnectionTable();
  await ensureDappWalletBindingTable();
  const connection = await getDbConnection();
  if (!connection) throw new Error("数据库不可用");
  const [rows] = await connection.execute(
    `SELECT address, chain_id, connected_at FROM ${TABLE_NAME} WHERE user_id=? LIMIT 1`,
    [userId],
  );
  const row = (rows as any[])[0];
  if (!row) return { connected: false, address: null, chainId: null, connectedAt: null };
  const [bindingRows] = await connection.execute(
    `SELECT 1 FROM dapp_wallet_bindings WHERE user_id=? AND LOWER(address)=? LIMIT 1`,
    [userId, String(row.address || "").toLowerCase()],
  );
  if (!(bindingRows as any[]).length) {
    return { connected: false, address: null, chainId: null, connectedAt: null };
  }
  return {
    connected: true,
    address: checksumAddress(row.address),
    chainId: Number(row.chain_id),
    connectedAt: row.connected_at ? new Date(row.connected_at).toISOString() : null,
  };
}

export function registerDappWalletConnections(app: Express) {
  app.get("/api/dapp/wallet-connections/status", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    const user = await requireNativeUser(req, res);
    if (!user) return;
    try {
      res.json(await readConnection(user.id));
    } catch (error) {
      console.error("[DApp钱包连接] 读取失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "钱包连接状态读取失败，请稍后重试" });
    }
  });

  app.post("/api/dapp/wallet-connections", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    const user = await requireNativeUser(req, res);
    if (!user) return;
    const address = normalizeAddress(req.body?.address);
    const chainId = normalizeChainId(req.body?.chainId);
    if (!address || chainId == null) {
      res.status(400).json({ error: "钱包地址或网络不正确" });
      return;
    }
    try {
      await ensureDappWalletConnectionTable();
      await ensureDappWalletBindingTable();
      const connection = await getDbConnection();
      if (!connection) throw new Error("数据库不可用");
      const [bindingRows] = await connection.execute(
        `SELECT user_id FROM dapp_wallet_bindings WHERE LOWER(address)=? LIMIT 1`,
        [address],
      );
      const boundUserId = Number((bindingRows as any[])[0]?.user_id || 0);
      if (boundUserId && boundUserId !== user.id) {
        res.status(409).json({ error: "这个钱包已关联其他脉动账号，不能保存为当前账号的连接钱包" });
        return;
      }
      await connection.execute(
        `INSERT INTO ${TABLE_NAME} (user_id, address, chain_id)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE address=VALUES(address), chain_id=VALUES(chain_id), connected_at=CURRENT_TIMESTAMP`,
        [user.id, address, chainId],
      );
      res.json({ ok: true, ...(await readConnection(user.id)) });
    } catch (error) {
      console.error("[DApp钱包连接] 保存失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "钱包连接状态保存失败，请稍后重试" });
    }
  });

  app.delete("/api/dapp/wallet-connections", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    const user = await requireNativeUser(req, res);
    if (!user) return;
    try {
      await ensureDappWalletConnectionTable();
      const connection = await getDbConnection();
      if (!connection) throw new Error("数据库不可用");
      await connection.execute(`DELETE FROM ${TABLE_NAME} WHERE user_id=?`, [user.id]);
      res.json({ ok: true, connected: false });
    } catch (error) {
      console.error("[DApp钱包连接] 清除失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "钱包连接状态清除失败，请稍后重试" });
    }
  });
}
