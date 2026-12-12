import crypto from "node:crypto";
import type { Express, Request, Response } from "express";
import { ethers } from "ethers";
import { getDbConnection } from "./db";
import { sdk } from "./_core/sdk";
import { d07RequireRequestSession } from "./miban-architecture-d07-sessions";

const TABLE_NAME = "dapp_wallet_bindings";
const ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;
const NONCE_PATTERN = /^[a-f0-9]{32}$/;
const NONCE_TTL_MS = 10 * 60 * 1000;
const CHAIN_LABELS: Record<number, string> = { 1: "Ethereum", 56: "BSC" };

type PendingBinding = {
  userId: number;
  address: string;
  chainId: number;
  message: string;
  expiresAt: number;
};

type BindingRow = {
  address: string;
  chain_id?: number;
  bound_at?: Date | string;
  chainId?: number;
  boundAt?: Date | string;
};

const pendingBindings = new Map<string, PendingBinding>();
let tableReady = false;
let tablePromise: Promise<void> | null = null;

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
  const chainId = Number(value);
  return chainId === 1 || chainId === 56 ? chainId : null;
}

function pendingKey(userId: number, address: string, nonce: string): string {
  return `${userId}:${address}:${nonce}`;
}

function cleanupPendingBindings() {
  const now = Date.now();
  for (const [key, value] of pendingBindings.entries()) {
    if (value.expiresAt <= now) pendingBindings.delete(key);
  }
}

export async function ensureDappWalletBindingTable(): Promise<void> {
  if (tableReady) return;
  if (!tablePromise) {
    tablePromise = (async () => {
      const connection = await getDbConnection();
      if (!connection) throw new Error("数据库不可用");
      await connection.execute(`
        CREATE TABLE IF NOT EXISTS ${TABLE_NAME} (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          user_id INT NOT NULL,
          address VARCHAR(42) NOT NULL,
          chain_id INT NOT NULL,
          bound_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          verified_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uniq_address (address),
          KEY idx_user (user_id)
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

async function requireNativeUser(req: Request, res: Response) {
  if (req.headers["x-view-as-user-id"]) {
    res.status(403).json({ error: "身份代入模式下不能绑定钱包" });
    return null;
  }
  try {
    const user = await sdk.authenticateRequest(req);
    const session = d07RequireRequestSession(req);
    if (session.mode !== "native") {
      res.status(403).json({ error: "只读支持会话不能绑定钱包" });
      return null;
    }
    return user;
  } catch {
    res.status(401).json({ authenticated: false, error: "请先登录脉动网账号" });
    return null;
  }
}

async function findBindingByAddress(address: string): Promise<{ address: string; userId: number; chainId: number; boundAt: Date | string } | null> {
  await ensureDappWalletBindingTable();
  const connection = await getDbConnection();
  if (!connection) throw new Error("数据库不可用");
  const [rows] = await connection.execute(
    `SELECT address, user_id, chain_id, bound_at FROM ${TABLE_NAME} WHERE address=? LIMIT 1`,
    [address],
  );
  const row = (rows as any[])[0];
  if (!row) return null;
  return {
    address: String(row.address || address).toLowerCase(),
    userId: Number(row.user_id),
    chainId: Number(row.chain_id),
    boundAt: row.bound_at,
  };
}

async function upsertBinding(userId: number, address: string, chainId: number) {
  await ensureDappWalletBindingTable();
  const connection = await getDbConnection();
  if (!connection) throw new Error("数据库不可用");
  const existing = await findBindingByAddress(address);
  if (existing && existing.userId !== userId) {
    const error = new Error("这个钱包已经绑定其他脉动账号");
    (error as any).statusCode = 409;
    throw error;
  }
  await connection.execute(
    `INSERT INTO ${TABLE_NAME} (user_id, address, chain_id)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE chain_id=VALUES(chain_id), verified_at=CURRENT_TIMESTAMP`,
    [userId, address, chainId],
  );
  const updated = await findBindingByAddress(address);
  return updated;
}

function serializeBinding(row: BindingRow) {
  let address = String(row.address || "").toLowerCase();
  try {
    address = ethers.getAddress(address);
  } catch {
    // Keep the stored value if it cannot be checksummed.
  }
  return {
    address,
    chainId: Number(row.chain_id != null ? row.chain_id : row.chainId),
    boundAt: (row.bound_at || row.boundAt) ? new Date(row.bound_at || row.boundAt).toISOString() : null,
  };
}

export function registerDappWalletBindings(app: Express) {
  app.post("/api/dapp/wallet-bindings/nonce", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    const user = await requireNativeUser(req, res);
    if (!user) return;
    const address = normalizeAddress(req.body?.address);
    const chainId = normalizeChainId(req.body?.chainId);
    if (!address || chainId == null) {
      res.status(400).json({ error: "钱包地址或网络不正确" });
      return;
    }
    try {
      const existing = await findBindingByAddress(address);
      if (existing && existing.userId !== user.id) {
        res.status(409).json({ error: "这个钱包已经绑定其他脉动账号" });
        return;
      }
      cleanupPendingBindings();
      const nonce = crypto.randomBytes(16).toString("hex");
      const expiresAt = Date.now() + NONCE_TTL_MS;
      const issuedAt = new Date().toISOString();
      const expiresAtText = new Date(expiresAt).toISOString();
      const chainLabel = CHAIN_LABELS[chainId] || String(chainId);
      const message = [
        "脉动网钱包绑定",
        "域名：jiangyuchen.cn",
        `账号：${user.id}`,
        `钱包：${ethers.getAddress(address)}`,
        `网络：${chainLabel}（ChainID ${chainId}）`,
        "用途：证明该钱包属于当前脉动网账号，不会发起转账或扣费。",
        `Nonce：${nonce}`,
        `签发时间：${issuedAt}`,
        `过期时间：${expiresAtText}`,
      ].join("\n");
      pendingBindings.set(pendingKey(user.id, address, nonce), {
        userId: user.id,
        address,
        chainId,
        message,
        expiresAt,
      });
      res.json({ message, nonce, expiresAt: expiresAtText });
    } catch (error) {
      console.error("[DApp钱包绑定] 生成签名消息失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "生成签名消息失败，请稍后重试" });
    }
  });

  app.post("/api/dapp/wallet-bindings/verify", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    const user = await requireNativeUser(req, res);
    if (!user) return;
    const address = normalizeAddress(req.body?.address);
    const chainId = normalizeChainId(req.body?.chainId);
    const nonce = String(req.body?.nonce || "").trim().toLowerCase();
    const signature = String(req.body?.signature || "").trim();
    if (!address || chainId == null || !NONCE_PATTERN.test(nonce) || !signature || signature.length > 500) {
      res.status(400).json({ error: "签名数据不完整" });
      return;
    }
    const key = pendingKey(user.id, address, nonce);
    const pending = pendingBindings.get(key);
    if (!pending || pending.expiresAt <= Date.now()) {
      pendingBindings.delete(key);
      res.status(400).json({ error: "验证已过期，请重新发起签名" });
      return;
    }
    if (pending.userId !== user.id || pending.address !== address || pending.chainId !== chainId) {
      res.status(400).json({ error: "签名消息与当前钱包不匹配" });
      return;
    }
    let recovered = "";
    try {
      recovered = ethers.verifyMessage(pending.message, signature).toLowerCase();
    } catch {
      res.status(400).json({ error: "签名校验失败，请重新签名" });
      return;
    }
    if (recovered !== address) {
      res.status(400).json({ error: "签名钱包与提交地址不一致" });
      return;
    }
    try {
      const binding = await upsertBinding(user.id, address, chainId);
      pendingBindings.delete(key);
      res.json({ ok: true, binding: binding ? serializeBinding(binding as any) : null });
    } catch (error: any) {
      if (error?.statusCode === 409) {
        res.status(409).json({ error: error.message });
        return;
      }
      console.error("[DApp钱包绑定] 保存失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "保存钱包绑定失败，请稍后重试" });
    }
  });

  app.get("/api/dapp/wallet-bindings", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    const user = await requireNativeUser(req, res);
    if (!user) return;
    try {
      await ensureDappWalletBindingTable();
      const connection = await getDbConnection();
      if (!connection) throw new Error("数据库不可用");
      const [rows] = await connection.execute(
        `SELECT address, chain_id, bound_at FROM ${TABLE_NAME} WHERE user_id=? ORDER BY bound_at DESC`,
        [user.id],
      );
      res.json({ authenticated: true, bindings: (rows as any[]).map((row) => serializeBinding(row as BindingRow)) });
    } catch (error) {
      console.error("[DApp钱包绑定] 读取失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "读取钱包绑定失败，请稍后重试" });
    }
  });

  // 工作台只展示已绑定账号的昵称，不返回用户 ID、账号、手机号等可枚举信息。
  // 需要原生登录会话，未登录访客无法把钱包地址批量解析成账号。
  app.get("/api/dapp/wallet-bindings/lookup", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    const user = await requireNativeUser(req, res);
    if (!user) return;

    const raw = Array.isArray(req.query.addresses)
      ? req.query.addresses.join(",")
      : String(req.query.addresses || "");
    const addresses = Array.from(
      new Set(
        raw
          .split(",")
          .map((value) => normalizeAddress(value))
          .filter((value): value is string => Boolean(value)),
      ),
    ).slice(0, 100);

    if (!addresses.length) {
      res.json({ authenticated: true, profiles: [] });
      return;
    }

    try {
      await ensureDappWalletBindingTable();
      const connection = await getDbConnection();
      if (!connection) throw new Error("数据库不可用");
      const placeholders = addresses.map(() => "?").join(",");
      const [rows] = await connection.execute(
        `SELECT b.address,
                COALESCE(NULLIF(TRIM(u.name), ''), NULLIF(TRIM(u.username), ''), '已绑定用户') AS display_name
           FROM ${TABLE_NAME} b
           INNER JOIN users u ON u.id = b.user_id
          WHERE b.address IN (${placeholders})`,
        addresses,
      );
      const found = new Map<string, string>();
      for (const row of rows as Array<{ address?: string; display_name?: string | null }>) {
        const address = normalizeAddress(row.address);
        if (!address) continue;
        found.set(address, String(row.display_name || "已绑定用户").trim() || "已绑定用户");
      }
      res.json({
        authenticated: true,
        profiles: addresses
          .filter((address) => found.has(address))
          .map((address) => ({ address, name: found.get(address) })),
      });
    } catch (error) {
      console.error("[DApp钱包绑定] 批量解析失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "读取钱包账号信息失败，请稍后重试" });
    }
  });

  app.delete("/api/dapp/wallet-bindings/:address", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    const user = await requireNativeUser(req, res);
    if (!user) return;
    const address = normalizeAddress(req.params.address);
    if (!address) {
      res.status(400).json({ error: "钱包地址不正确" });
      return;
    }
    try {
      await ensureDappWalletBindingTable();
      const connection = await getDbConnection();
      if (!connection) throw new Error("数据库不可用");
      const [result] = await connection.execute(
        `DELETE FROM ${TABLE_NAME} WHERE user_id=? AND address=?`,
        [user.id, address],
      );
      const affected = Number((result as any)?.affectedRows || 0);
      res.json({ ok: true, deleted: affected > 0 });
    } catch (error) {
      console.error("[DApp钱包绑定] 解除失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "解除钱包绑定失败，请稍后重试" });
    }
  });
}
