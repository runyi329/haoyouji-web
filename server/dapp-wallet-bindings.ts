import crypto from "node:crypto";
import type { Express, Request, Response } from "express";
import { ethers } from "ethers";
import { getDbConnection } from "./db";
import { sdk } from "./_core/sdk";
import { d07RequireRequestSession } from "./miban-architecture-d07-sessions";
import { DAPP_CHAIN_LABELS as CHAIN_LABELS, normalizeDappChainId } from "./dapp-chains";

const TABLE_NAME = "dapp_wallet_bindings";
const ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;
const NONCE_PATTERN = /^[a-f0-9]{32}$/;
const NONCE_TTL_MS = 10 * 60 * 1000;
// 链上股王测试版 1.0 的仲裁者地址。管理员或已绑定该地址的账号可以读取钱包目录。
const STOCK_KING_ARBITER_ADDRESS = String(
  process.env.STOCK_KING_ARBITER_ADDRESS || "0x988020506256952ee8b97c4c5649204b9093ce0e",
).toLowerCase();
const MAX_WALLETS_PER_USER = 5;
const MAX_LABEL_LENGTH = 24;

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
  label?: string | null;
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
  return normalizeDappChainId(value);
}

function normalizeLabel(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const label = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (Array.from(label).length > MAX_LABEL_LENGTH) return null;
  if (!/^[\p{Script=Han}A-Za-z0-9 ]*$/u.test(label)) return null;
  return label;
}

async function canReadWalletDirectory(user: any): Promise<boolean> {
  const role = String(user?.role || "").toLowerCase();
  if (role === "admin" || role === "super_admin") return true;
  if (!user?.id || !STOCK_KING_ARBITER_ADDRESS) return false;
  const connection = await getDbConnection();
  if (!connection) return false;
  const [rows] = await connection.execute(
    `SELECT 1 FROM ${TABLE_NAME} WHERE user_id=? AND LOWER(address)=? LIMIT 1`,
    [user.id, STOCK_KING_ARBITER_ADDRESS],
  );
  return Array.isArray(rows) && rows.length > 0;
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
          label VARCHAR(64) NULL,
          bound_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          verified_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uniq_address (address),
          KEY idx_user (user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      const [labelColumns] = await connection.execute(
        `SHOW COLUMNS FROM ${TABLE_NAME} LIKE 'label'`,
      );
      if (!(labelColumns as any[]).length) {
        try {
          await connection.execute(`ALTER TABLE ${TABLE_NAME} ADD COLUMN label VARCHAR(64) NULL AFTER chain_id`);
        } catch (error: any) {
          if (error?.code !== "ER_DUP_FIELDNAME") throw error;
        }
      }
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

async function findBindingByAddress(address: string): Promise<{ address: string; userId: number; chainId: number; label: string | null; boundAt: Date | string } | null> {
  await ensureDappWalletBindingTable();
  const connection = await getDbConnection();
  if (!connection) throw new Error("数据库不可用");
  const [rows] = await connection.execute(
    `SELECT address, user_id, chain_id, label, bound_at FROM ${TABLE_NAME} WHERE address=? LIMIT 1`,
    [address],
  );
  const row = (rows as any[])[0];
  if (!row) return null;
  return {
    address: String(row.address || address).toLowerCase(),
    userId: Number(row.user_id),
    chainId: Number(row.chain_id),
    label: row.label == null ? null : String(row.label),
    boundAt: row.bound_at,
  };
}

async function assertCanAddBinding(userId: number, address: string) {
  const existing = await findBindingByAddress(address);
  if (existing) {
    if (existing.userId !== userId) {
      const error = new Error("这个钱包已经绑定其他脉动账号");
      (error as any).statusCode = 409;
      throw error;
    }
    return existing;
  }
  const connection = await getDbConnection();
  if (!connection) throw new Error("数据库不可用");
  const [rows] = await connection.execute(
    `SELECT COUNT(*) AS count FROM ${TABLE_NAME} WHERE user_id=?`,
    [userId],
  );
  const count = Number((rows as any[])[0]?.count || 0);
  if (count >= MAX_WALLETS_PER_USER) {
    const error = new Error(`每个脉动账号最多绑定 ${MAX_WALLETS_PER_USER} 个钱包`);
    (error as any).statusCode = 409;
    throw error;
  }
  return null;
}

async function upsertBinding(userId: number, address: string, chainId: number) {
  await ensureDappWalletBindingTable();
  const connection = await getDbConnection();
  if (!connection) throw new Error("数据库不可用");
  await assertCanAddBinding(userId, address);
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
    label: row.label == null ? "" : String(row.label),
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
      await assertCanAddBinding(user.id, address);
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
    } catch (error: any) {
      if (error?.statusCode === 409) {
        res.status(409).json({ error: error.message });
        return;
      }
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
        `SELECT address, chain_id, label, bound_at FROM ${TABLE_NAME} WHERE user_id=? ORDER BY bound_at DESC`,
        [user.id],
      );
      res.json({ authenticated: true, bindings: (rows as any[]).map((row) => serializeBinding(row as BindingRow)) });
    } catch (error) {
      console.error("[DApp钱包绑定] 读取失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "读取钱包绑定失败，请稍后重试" });
    }
  });

  // 创建轮次时，仲裁者需要从已绑定钱包中选择买卖双方。
  // 只返回公开资料：脉动用户名、钱包名称、地址，不返回手机号、账号 ID 等。
  app.get("/api/dapp/wallet-bindings/directory", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    const user = await requireNativeUser(req, res);
    if (!user) return;
    try {
      await ensureDappWalletBindingTable();
      if (!(await canReadWalletDirectory(user))) {
        res.status(403).json({ error: "只有仲裁者或管理员可以查看已绑定钱包目录" });
        return;
      }
      const connection = await getDbConnection();
      if (!connection) throw new Error("数据库不可用");
      const [rows] = await connection.execute(
        `SELECT b.address, b.chain_id, b.label, b.bound_at, u.name, u.username
         FROM ${TABLE_NAME} b
         LEFT JOIN users u ON u.id = b.user_id
         ORDER BY b.bound_at DESC
         LIMIT 500`,
      );
      const wallets = (rows as any[]).map((row) => {
        let address = String(row.address || "").toLowerCase();
        try {
          address = ethers.getAddress(address);
        } catch {
          // 保留原值，前端仍可显示和手动核对。
        }
        return {
          address,
          chainId: Number(row.chain_id),
          label: row.label == null ? "" : String(row.label),
          boundAt: row.bound_at ? new Date(row.bound_at).toISOString() : null,
          name: String(row.name || "").trim(),
          username: String(row.username || "").trim(),
        };
      });
      res.json({ authenticated: true, wallets });
    } catch (error) {
      console.error("[DApp钱包目录] 读取失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "读取已绑定钱包目录失败，请稍后重试" });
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
        `SELECT b.address, b.label AS wallet_label,
                COALESCE(NULLIF(TRIM(u.name), ''), NULLIF(TRIM(u.username), ''), '已绑定用户') AS display_name
           FROM ${TABLE_NAME} b
           INNER JOIN users u ON u.id = b.user_id
          WHERE b.address IN (${placeholders})`,
        addresses,
      );
      const found = new Map<string, { name: string; label: string }>();
      for (const row of rows as Array<{ address?: string; display_name?: string | null; wallet_label?: string | null }>) {
        const address = normalizeAddress(row.address);
        if (!address) continue;
        found.set(address, {
          name: String(row.display_name || "已绑定用户").trim() || "已绑定用户",
          label: row.wallet_label == null ? "" : String(row.wallet_label).trim(),
        });
      }
      res.json({
        authenticated: true,
        profiles: addresses
          .filter((address) => found.has(address))
          .map((address) => ({ address, ...found.get(address)! })),
      });
    } catch (error) {
      console.error("[DApp钱包绑定] 批量解析失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "读取钱包账号信息失败，请稍后重试" });
    }
  });

  app.patch("/api/dapp/wallet-bindings/:address", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    const user = await requireNativeUser(req, res);
    if (!user) return;
    const address = normalizeAddress(req.params.address);
    if (!address) {
      res.status(400).json({ error: "钱包地址不正确" });
      return;
    }
    const label = normalizeLabel(req.body?.label);
    if (label == null) {
      res.status(400).json({ error: `钱包名称仅支持中文、英文、数字和空格，最多 ${MAX_LABEL_LENGTH} 个字符` });
      return;
    }
    try {
      await ensureDappWalletBindingTable();
      const connection = await getDbConnection();
      if (!connection) throw new Error("数据库不可用");
      const existing = await findBindingByAddress(address);
      if (!existing || existing.userId !== user.id) {
        res.status(404).json({ error: "没有找到这个钱包绑定" });
        return;
      }
      await connection.execute(
        `UPDATE ${TABLE_NAME} SET label=? WHERE user_id=? AND address=?`,
        [label, user.id, address],
      );
      const binding = await findBindingByAddress(address);
      res.json({ ok: true, binding: binding ? serializeBinding(binding) : null });
    } catch (error) {
      console.error("[DApp钱包绑定] 保存名称失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "保存钱包名称失败，请稍后重试" });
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
