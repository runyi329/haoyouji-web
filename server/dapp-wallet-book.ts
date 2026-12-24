import type { Express, Request, Response } from "express";
import { getDbConnection } from "./db";
import { sdk } from "./_core/sdk";
import { d07RequireRequestSession } from "./miban-architecture-d07-sessions";
import { normalizeDappChainId } from "./dapp-chains";

const MAX_WALLETS = 20;
const MAX_TOKENS = 40;
const MAX_LABEL_LENGTH = 24;
const ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;
const TABLE_NAME = "dapp_wallet_books";

type WalletEntry = { address: string; label: string };
type TokenEntry = { chainId: number; address: string };
type WalletBook = { wallets: WalletEntry[]; tokens: TokenEntry[] };

let tableReady = false;
let tablePromise: Promise<void> | null = null;

/**
 * 钱包地址簿使用独立小表，一行保存一个用户的完整地址簿。
 * 地址簿数据量很小，整行替换比多表关联更简单，也能保证一次保存的原子性。
 */
export async function ensureDappWalletBookTable(): Promise<void> {
  if (tableReady) return;
  if (!tablePromise) {
    tablePromise = (async () => {
      const connection = await getDbConnection();
      if (!connection) throw new Error("数据库不可用");
      await connection.execute(`
        CREATE TABLE IF NOT EXISTS ${TABLE_NAME} (
          user_id INT NOT NULL PRIMARY KEY,
          wallets_json LONGTEXT NOT NULL,
          tokens_json LONGTEXT NOT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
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

const TRON_ADDRESS_PATTERN = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;
const SOL_ADDRESS_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function normalizeAddress(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  // 波场、Solana 地址都是 Base58，大小写有意义，不能转小写。
  if (TRON_ADDRESS_PATTERN.test(trimmed) || SOL_ADDRESS_PATTERN.test(trimmed)) return trimmed;
  if (!ADDRESS_PATTERN.test(trimmed)) return null;
  return trimmed.toLowerCase();
}

function normalizeChainId(value: unknown): number | null {
  return normalizeDappChainId(value);
}

function cleanLabel(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_LABEL_LENGTH);
}

function normalizeBook(input: unknown, strict: boolean): WalletBook {
  if (!input || typeof input !== "object") {
    if (strict) throw new Error("数据格式不正确");
    return { wallets: [], tokens: [] };
  }
  const source = input as Record<string, unknown>;
  if (strict && (!Array.isArray(source.wallets) || !Array.isArray(source.tokens))) {
    throw new Error("钱包和代币列表格式不正确");
  }

  const walletRows = Array.isArray(source.wallets) ? source.wallets : [];
  const tokenRows = Array.isArray(source.tokens) ? source.tokens : [];
  if (walletRows.length > MAX_WALLETS) throw new Error(`最多保存 ${MAX_WALLETS} 个钱包`);
  if (tokenRows.length > MAX_TOKENS) throw new Error(`最多绑定 ${MAX_TOKENS} 个代币`);

  const wallets: WalletEntry[] = [];
  const seenWallets = new Set<string>();
  for (const row of walletRows) {
    if (!row || typeof row !== "object") {
      if (strict) throw new Error("钱包数据格式不正确");
      continue;
    }
    const item = row as Record<string, unknown>;
    const address = normalizeAddress(item.address);
    if (!address) {
      if (strict) throw new Error("钱包地址格式不正确");
      continue;
    }
    if (seenWallets.has(address)) continue;
    seenWallets.add(address);
    wallets.push({ address, label: cleanLabel(item.label) });
  }

  const tokens: TokenEntry[] = [];
  const seenTokens = new Set<string>();
  for (const row of tokenRows) {
    // 旧版只存 BEP-20 合约地址字符串，读取时按 BSC 迁移；新格式带 chainId。
    const source = row && typeof row === "object" ? (row as Record<string, unknown>) : null;
    const address = normalizeAddress(source ? source.address : row);
    const chainId = source ? normalizeChainId(source.chainId) : 56;
    if (!address || chainId == null) {
      if (strict) throw new Error("代币合约地址或网络格式不正确");
      continue;
    }
    const key = `${chainId}:${address}`;
    if (seenTokens.has(key)) continue;
    seenTokens.add(key);
    tokens.push({ chainId, address });
  }

  return { wallets, tokens };
}

async function readBook(userId: number): Promise<WalletBook & { updatedAt: string | null }> {
  await ensureDappWalletBookTable();
  const connection = await getDbConnection();
  if (!connection) throw new Error("数据库不可用");
  const [rows] = await connection.execute(
    `SELECT wallets_json, tokens_json, updated_at FROM ${TABLE_NAME} WHERE user_id=? LIMIT 1`,
    [userId],
  );
  const row = (rows as any[])[0];
  if (!row) return { wallets: [], tokens: [], updatedAt: null };

  let parsed: unknown = {};
  try {
    parsed = {
      wallets: JSON.parse(String(row.wallets_json || "[]")),
      tokens: JSON.parse(String(row.tokens_json || "[]")),
    };
  } catch {
    parsed = {};
  }
  const book = normalizeBook(parsed, false);
  const updatedAt = row.updated_at ? new Date(row.updated_at).toISOString() : null;
  return { ...book, updatedAt };
}

async function writeBook(userId: number, book: WalletBook): Promise<string> {
  await ensureDappWalletBookTable();
  const connection = await getDbConnection();
  if (!connection) throw new Error("数据库不可用");
  await connection.execute(
    `INSERT INTO ${TABLE_NAME} (user_id, wallets_json, tokens_json)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE
       wallets_json=VALUES(wallets_json),
       tokens_json=VALUES(tokens_json),
       updated_at=CURRENT_TIMESTAMP`,
    [userId, JSON.stringify(book.wallets), JSON.stringify(book.tokens)],
  );
  return new Date().toISOString();
}

async function requireNativeUser(req: Request, res: Response) {
    // 临时本地预览补丁（不提交）
    if (process.env.DEV_PREVIEW_USER) return { id: Number(process.env.DEV_PREVIEW_USER), name: "胡大叔", role: "admin" } as never;
  // 身份代入或只读支持会话不得读写被代入用户的地址簿。
  if (req.headers["x-view-as-user-id"]) {
    res.status(403).json({ error: "身份代入模式下不能管理钱包地址簿" });
    return null;
  }
  try {
    const user = await sdk.authenticateRequest(req);
    const session = d07RequireRequestSession(req);
    if (session.mode !== "native") {
      res.status(403).json({ error: "只读支持会话不能管理钱包地址簿" });
      return null;
    }
    return user;
  } catch {
    res.status(401).json({ authenticated: false, error: "请先登录脉动网账号" });
    return null;
  }
}

export function registerDappWalletBook(app: Express) {
  app.get("/api/dapp/wallet-book", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    const user = await requireNativeUser(req, res);
    if (!user) return;

    try {
      const book = await readBook(user.id);
      res.json({
        authenticated: true,
        userId: user.id,
        wallets: book.wallets,
        tokens: book.tokens,
        updatedAt: book.updatedAt,
      });
    } catch (error) {
      console.error("[DApp钱包簿] 读取失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "钱包地址簿读取失败，请稍后重试" });
    }
  });

  app.put("/api/dapp/wallet-book", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    const user = await requireNativeUser(req, res);
    if (!user) return;

    try {
      const book = normalizeBook(req.body, true);
      const updatedAt = await writeBook(user.id, book);
      res.json({ ok: true, userId: user.id, wallets: book.wallets, tokens: book.tokens, updatedAt });
    } catch (error) {
      const message = error instanceof Error ? error.message : "保存失败";
      const isValidationError = /格式|最多|地址/.test(message);
      if (!isValidationError) {
        console.error("[DApp钱包簿] 保存失败:", message);
      }
      res.status(isValidationError ? 400 : 500).json({
        error: isValidationError ? message : "钱包地址簿保存失败，请稍后重试",
      });
    }
  });
}
