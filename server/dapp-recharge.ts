import type { Express, Request, Response } from "express";
import { sdk } from "./_core/sdk";
import { d07RequireRequestSession } from "./miban-architecture-d07-sessions";
import {
  MIN_RECHARGE_AMOUNT,
  cancelPendingRechargeOrder,
  createRechargeOrder,
  getRechargeOrderForUser,
  getUserBalance,
  submitTransferConfirmation,
} from "./db-recharge";

const DAPP_RECHARGE_NETWORKS = [
  { code: "BEP20", chainId: 56, label: "BSC", tokenSymbol: "USDT", decimals: 18 },
  { code: "ERC20", chainId: 1, label: "Ethereum", tokenSymbol: "USDT", decimals: 6 },
] as const;

type DappRechargeNetwork = (typeof DAPP_RECHARGE_NETWORKS)[number]["code"];

function isDappRechargeNetwork(value: unknown): value is DappRechargeNetwork {
  return value === "BEP20" || value === "ERC20";
}

function networkMeta(network: string) {
  return DAPP_RECHARGE_NETWORKS.find((item) => item.code === network) || null;
}

async function requireNativeUser(req: Request, res: Response) {
  if (req.headers["x-view-as-user-id"]) {
    res.status(403).json({ error: "身份代入模式下不能创建充值订单" });
    return null;
  }
  try {
    const user = await sdk.authenticateRequest(req);
    const session = d07RequireRequestSession(req);
    if (session.mode !== "native") {
      res.status(403).json({ error: "只读支持会话不能创建充值订单" });
      return null;
    }
    return user;
  } catch {
    res.status(401).json({ authenticated: false, error: "请先登录脉动网账号" });
    return null;
  }
}

function serializeOrder(order: any) {
  if (!order) return null;
  const expiresAt = order.expiresAt ? new Date(order.expiresAt) : null;
  const remainingSeconds = expiresAt && !Number.isNaN(expiresAt.getTime())
    ? Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000))
    : 0;
  const network = networkMeta(String(order.network || ""));
  const rawStatus = String(order.status || "pending");
  const status = rawStatus === "pending" && remainingSeconds <= 0 ? "expired" : rawStatus;
  return {
    orderNo: String(order.orderNo || ""),
    amount: Number(order.amount || 0),
    currency: String(order.currency || "USDT"),
    network: String(order.network || ""),
    chainId: network ? network.chainId : null,
    networkLabel: network ? network.label : String(order.network || ""),
    tokenSymbol: network ? network.tokenSymbol : "USDT",
    tokenDecimals: network ? network.decimals : null,
    walletAddress: String(order.walletAddress || ""),
    status,
    txnHash: order.txnHash ? String(order.txnHash) : null,
    userTxnHash: order.userTxnHash ? String(order.userTxnHash) : null,
    createdAt: order.createdAt || null,
    completedAt: order.completedAt || null,
    expiresAt: expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt.toISOString() : null,
    remainingSeconds,
  };
}

export function registerDappRecharge(app: Express) {
  app.get("/api/dapp/recharge/config", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    const user = await requireNativeUser(req, res);
    if (!user) return;
    try {
      const balance = await getUserBalance(user.id);
      res.json({
        authenticated: true,
        minAmount: MIN_RECHARGE_AMOUNT,
        balance: Number(balance || 0),
        networks: DAPP_RECHARGE_NETWORKS.map((item) => ({ ...item })),
      });
    } catch (error) {
      console.error("[DApp充值] 读取配置失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "读取充值配置失败，请稍后重试" });
    }
  });

  app.post("/api/dapp/recharge/orders", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    const user = await requireNativeUser(req, res);
    if (!user) return;
    const amount = Number(req.body?.amount);
    const network = String(req.body?.network || "").trim();
    if (!Number.isFinite(amount) || amount < MIN_RECHARGE_AMOUNT || amount > 100000) {
      res.status(400).json({ error: `充值金额需在 ${MIN_RECHARGE_AMOUNT} 到 100000 USDT 之间` });
      return;
    }
    if (!isDappRechargeNetwork(network)) {
      res.status(400).json({ error: "请选择 BSC 或 Ethereum 网络" });
      return;
    }
    try {
      const requestedLedgerId = Number(req.body?.ledgerId);
      const ledgerId = requestedLedgerId === 52 ? 52 : undefined;
      const order = await createRechargeOrder(user.id, amount, network, ledgerId);
      res.status(201).json({ order: serializeOrder(order) });
    } catch (error) {
      const message = error instanceof Error ? error.message : "创建充值订单失败";
      const status = /已有|处理中|待支付|确认中/.test(message) ? 409 : 400;
      res.status(status).json({ error: message });
    }
  });

  app.get("/api/dapp/recharge/orders/:orderNo", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    const user = await requireNativeUser(req, res);
    if (!user) return;
    const orderNo = String(req.params.orderNo || "").trim();
    if (!orderNo || orderNo.length > 80) {
      res.status(400).json({ error: "充值订单号不正确" });
      return;
    }
    try {
      const order = await getRechargeOrderForUser(orderNo, user.id);
      if (!order) {
        res.status(404).json({ error: "充值订单不存在" });
        return;
      }
      res.json({ order: serializeOrder(order) });
    } catch (error) {
      console.error("[DApp充值] 查询订单失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "查询充值订单失败，请稍后重试" });
    }
  });

  app.post("/api/dapp/recharge/orders/:orderNo/submit", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    const user = await requireNativeUser(req, res);
    if (!user) return;
    const orderNo = String(req.params.orderNo || "").trim();
    const txHash = String(req.body?.txHash || "").trim();
    if (!orderNo || orderNo.length > 80) {
      res.status(400).json({ error: "充值订单号不正确" });
      return;
    }
    if (!txHash || txHash.length > 100) {
      res.status(400).json({ error: "请填写完整的链上 TxID" });
      return;
    }
    try {
      const result = await submitTransferConfirmation(orderNo, user.id, txHash);
      res.json({ ok: true, orderNo, status: result.status, txHash: result.userTxnHash });
    } catch (error) {
      let message = error instanceof Error ? error.message : "提交 TxID 失败";
      if (/交易哈希格式不正确/.test(message)) {
        message = "TxID 格式不正确，请粘贴 0x 开头的 64 位交易哈希";
      }
      res.status(400).json({ error: message });
    }
  });

  app.post("/api/dapp/recharge/orders/:orderNo/cancel", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    const user = await requireNativeUser(req, res);
    if (!user) return;
    const orderNo = String(req.params.orderNo || "").trim();
    if (!orderNo || orderNo.length > 80) {
      res.status(400).json({ error: "充值订单号不正确" });
      return;
    }
    try {
      const result = await cancelPendingRechargeOrder(orderNo, user.id);
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "取消充值订单失败";
      res.status(400).json({ error: message });
    }
  });
}
