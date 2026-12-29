/**
 * 52号账本订单企业微信事件通知（5X 订单 / 米单）
 *
 * 下单、委托、卖出时只写一条事件到 af_order_notify_events（异步、失败不影响主流程），
 * 由定时任务 runAfOrderNotifyScan 扫描未推送事件，推送给谷底增筹委托通知配置
 * （notify_key = 'fz_notify_gd_entrust'）中的 touser 成员。
 */
import { getDbConnection } from "./db";

export type AfOrderNotifyAction =
  | "5x_buy_market"
  | "5x_buy_entrust"
  | "5x_sell_market"
  | "5x_sell_entrust"
  | "miban_buy";

const ACTION_LABEL: Record<AfOrderNotifyAction, string> = {
  "5x_buy_market": "市价买入成交",
  "5x_buy_entrust": "限价买入委托",
  "5x_sell_market": "市价卖出成交",
  "5x_sell_entrust": "委托卖出",
  "miban_buy": "米伴商城下单",
};

const ACTION_TITLE: Record<AfOrderNotifyAction, string> = {
  "5x_buy_market": "【5X订单】",
  "5x_buy_entrust": "【5X订单】",
  "5x_sell_market": "【5X订单】",
  "5x_sell_entrust": "【5X订单】",
  "miban_buy": "【米单】",
};

export interface AfOrderNotifyInput {
  action: AfOrderNotifyAction;
  orderId?: number | null;
  orderType?: string | null;
  coin?: string | null;
  amount?: number | string | null;
  quantity?: number | string | null;
  price?: number | string | null;
  tradeValue?: number | string | null;
  extra?: string | null;
  userId?: number | null;
  actorUserId?: number | null;
}

let tableReady = false;
let tableReadyAt = 0;

export async function ensureAfOrderNotifyTable(conn?: any): Promise<void> {
  if (tableReady && Date.now() - tableReadyAt < 10 * 60 * 1000) return;
  const c = conn || (await getDbConnection());
  if (!c) return;
  await c.execute(
    `CREATE TABLE IF NOT EXISTS af_order_notify_events (
       id BIGINT AUTO_INCREMENT PRIMARY KEY,
       order_id INT NULL,
       action VARCHAR(32) NOT NULL,
       order_type VARCHAR(32) NULL,
       coin VARCHAR(16) NULL,
       amount DECIMAL(24,8) NULL,
       quantity DECIMAL(36,8) NULL,
       price DECIMAL(24,4) NULL,
       trade_value DECIMAL(24,4) NULL,
       extra TEXT NULL,
       user_id INT NULL,
       actor_user_id INT NULL,
       send_count INT NOT NULL DEFAULT 0,
       notified_at DATETIME NULL,
       created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
       KEY idx_af_notify_pending (notified_at, id),
       KEY idx_af_notify_created (created_at)
     ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
  );
  tableReady = true;
  tableReadyAt = Date.now();
}

function numOrNull(value: any): string | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : null;
}

/** 写入通知事件（不 await，不抛错，不影响下单主流程）。 */
export function enqueueAfOrderNotify(input: AfOrderNotifyInput): void {
  void (async () => {
    const conn = await getDbConnection();
    if (!conn) return;
    await ensureAfOrderNotifyTable(conn);
    await (conn as any).execute(
      `INSERT INTO af_order_notify_events
         (order_id, action, order_type, coin, amount, quantity, price, trade_value, extra, user_id, actor_user_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        input.orderId ? Math.trunc(Number(input.orderId)) : null,
        input.action,
        input.orderType ? String(input.orderType).slice(0, 32) : null,
        input.coin ? String(input.coin).slice(0, 16) : null,
        numOrNull(input.amount),
        numOrNull(input.quantity),
        numOrNull(input.price),
        numOrNull(input.tradeValue),
        input.extra ? String(input.extra).slice(0, 2000) : null,
        input.userId ? Math.trunc(Number(input.userId)) : null,
        input.actorUserId ? Math.trunc(Number(input.actorUserId)) : null,
      ]
    );
  })().catch((err: any) => {
    console.warn("[AfOrderNotify] 写入事件失败:", err?.message);
  });
}

function fmt(value: any, decimals = 2): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "-";
  return n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: decimals });
}

function fmtQty(value: any): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "-";
  return String(parseFloat(n.toFixed(8)));
}

function fmtTime(date: any): string {
  const d = date ? new Date(date) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" });
  return d.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
}

export function buildAfOrderNotifyMessage(evt: any, memberName: string, userName: string): string {
  const action = String(evt.action) as AfOrderNotifyAction;
  const coin = String(evt.coin || "ETH");
  const lines: string[] = [];
  lines.push(`${ACTION_TITLE[action] || "【52号订单】"}${ACTION_LABEL[action] || action}`);
  lines.push(`${memberName}，52号账本有新的订单动态：`);
  lines.push("");
  lines.push(`用户：${userName || "未知用户"}（${evt.user_id ?? "-"}）`);
  if (evt.order_id) lines.push(`订单号：${evt.order_id}`);
  lines.push(`币种：${coin}`);
  if (action === "miban_buy") {
    lines.push(`商品金额：${fmt(evt.amount)} USDT`);
  } else {
    lines.push(`投资额：${fmt(evt.amount)} USDT`);
  }
  if (Number(evt.price) > 0) {
    lines.push(`${action.includes("sell") ? "卖出价" : action === "5x_buy_entrust" ? "委托价" : "成交价"}：${fmt(evt.price)} USDT`);
  }
  if (Number(evt.quantity) > 0) lines.push(`数量：${fmtQty(evt.quantity)} ${coin}`);
  if (Number(evt.trade_value) > 0 && action.startsWith("5x_")) {
    lines.push(`5X仓位价值：${fmt(evt.trade_value)} USDT`);
  }
  if (evt.extra) {
    lines.push("");
    lines.push(String(evt.extra));
  }
  lines.push("");
  lines.push(`时间：${fmtTime(evt.created_at)}`);
  return lines.join("\n");
}

let tokenCache: { key: string; token: string; expiresAt: number } | null = null;

async function getWecomAccessToken(wecomCfg: Record<string, string>): Promise<string> {
  const key = `${wecomCfg.corpid}|${wecomCfg.corpsecret}`;
  if (tokenCache && tokenCache.key === key && tokenCache.expiresAt > Date.now()) return tokenCache.token;
  const resp = await fetch(
    `https://qyapi.weixin.qq.com/cgi-bin/gettoken?corpid=${encodeURIComponent(wecomCfg.corpid)}&corpsecret=${encodeURIComponent(wecomCfg.corpsecret)}`
  );
  const data = (await resp.json()) as any;
  if (!data?.access_token) throw new Error(`获取企微 access_token 失败：${data?.errmsg || "未知错误"}`);
  const ttlMs = Math.max(60, Number(data.expires_in || 7200) - 200) * 1000;
  tokenCache = { key, token: data.access_token, expiresAt: Date.now() + ttlMs };
  return data.access_token;
}

async function sendWecomText(wecomCfg: Record<string, string>, touser: string, content: string): Promise<void> {
  const token = await getWecomAccessToken(wecomCfg);
  const resp = await fetch(`https://qyapi.weixin.qq.com/cgi-bin/message/send?access_token=${token}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      touser,
      msgtype: "text",
      agentid: Number(wecomCfg.agentid),
      text: { content },
    }),
  });
  const data = (await resp.json()) as any;
  if (data?.errcode !== 0) {
    // token 失效时清空缓存，下一次重新获取
    if (data?.errcode === 40014 || data?.errcode === 42001 || data?.errcode === 40001) tokenCache = null;
    throw new Error(`企微发送失败 errcode=${data?.errcode} ${data?.errmsg || ""}`.trim());
  }
}

let scanning = false;

/**
 * 扫描并推送未发送的订单事件。定时任务每 15 秒调用一次，也可由管理员手动触发。
 */
export async function runAfOrderNotifyScan(limit = 20): Promise<{ events: number; sent: number; failed: number; skipped: number }> {
  const result = { events: 0, sent: 0, failed: 0, skipped: 0 };
  if (scanning) return result;
  scanning = true;
  try {
    const conn = await getDbConnection();
    if (!conn) return result;
    await ensureAfOrderNotifyTable(conn);

    // 超过 7 天的历史事件不再推送，直接标记，避免堆积。
    await (conn as any).execute(
      `UPDATE af_order_notify_events SET notified_at = NOW()
        WHERE notified_at IS NULL AND created_at < NOW() - INTERVAL 7 DAY`
    );

    const [rows] = await (conn as any).execute(
      `SELECT * FROM af_order_notify_events
        WHERE notified_at IS NULL AND send_count < 5
        ORDER BY id ASC LIMIT ${Math.max(1, Math.min(50, Math.trunc(limit)))}`
    ) as any;
    const events = (rows as any[]) || [];
    result.events = events.length;
    if (events.length === 0) return result;

    const [cfgRows] = await (conn as any).execute(
      `SELECT * FROM wecom_user_notify_config WHERE notify_key = 'fz_notify_gd_entrust' AND enabled = 1`
    ) as any;
    const cfgs = (cfgRows as any[]) || [];

    const markNotified = async (ids: number[]) => {
      if (ids.length === 0) return;
      await (conn as any).execute(
        `UPDATE af_order_notify_events SET notified_at = NOW(), send_count = send_count + 1 WHERE id IN (${ids.map(() => "?").join(",")})`,
        ids
      );
    };
    const markFailed = async (id: number) => {
      await (conn as any).execute(
        `UPDATE af_order_notify_events SET send_count = send_count + 1 WHERE id = ?`, [id]
      );
    };

    // 无启用配置：标记跳过（不推送），避免事件长期堆积。
    const targets: string[] = [];
    for (const cfg of cfgs) {
      const list = String(cfg.touser || cfg.userid || "")
        .split("|")
        .map((s: string) => s.trim())
        .filter(Boolean);
      for (const uid of list) if (!targets.includes(uid)) targets.push(uid);
    }
    if (targets.length === 0) {
      await markNotified(events.map((e: any) => Number(e.id)));
      result.skipped = events.length;
      return result;
    }

    const [cfgBase] = await (conn as any).execute(
      `SELECT cfg_key, cfg_value FROM wecom_notify_config WHERE cfg_key IN ('corpid','corpsecret','agentid')`
    ) as any;
    const wecomCfg: Record<string, string> = {};
    for (const r of (cfgBase as any[]) || []) wecomCfg[r.cfg_key] = r.cfg_value;
    if (!wecomCfg.corpid || !wecomCfg.corpsecret || !wecomCfg.agentid) {
      console.warn("[AfOrderNotify] 企微基础配置不完整，跳过推送");
      await markNotified(events.map((e: any) => Number(e.id)));
      result.skipped = events.length;
      return result;
    }

    // 企业微信成员名字（用于“{推送对象}”称呼）
    const memberNames = new Map<string, string>();
    try {
      const token = await getWecomAccessToken(wecomCfg);
      const memberRes = await fetch(`https://qyapi.weixin.qq.com/cgi-bin/user/simplelist?access_token=${token}&department_id=1&fetch_child=1`);
      const memberData = (await memberRes.json()) as any;
      for (const m of memberData?.userlist || []) memberNames.set(String(m.userid), String(m.name || m.userid));
    } catch (e: any) {
      console.warn("[AfOrderNotify] 获取企微成员列表失败:", e?.message);
    }

    // 下单用户名
    const userIds = Array.from(new Set(events.map((e: any) => Number(e.user_id)).filter((n: number) => n > 0)));
    const userNames = new Map<number, string>();
    if (userIds.length > 0) {
      try {
        const [userRows] = await (conn as any).execute(
          `SELECT id, name, real_name, username FROM users WHERE id IN (${userIds.map(() => "?").join(",")})`,
          userIds
        ) as any;
        for (const u of (userRows as any[]) || []) {
          userNames.set(Number(u.id), String(u.name || u.real_name || u.username || `用户${u.id}`));
        }
      } catch (e: any) {
        console.warn("[AfOrderNotify] 查询用户名失败:", e?.message);
      }
    }

    for (const evt of events) {
      const userName = userNames.get(Number(evt.user_id)) || `用户${evt.user_id ?? ""}`;
      let anySuccess = false;
      let lastError: any = null;
      for (const uid of targets) {
        try {
          const content = buildAfOrderNotifyMessage(evt, memberNames.get(uid) || uid, userName);
          await sendWecomText(wecomCfg, uid, content);
          anySuccess = true;
        } catch (sendErr: any) {
          lastError = sendErr;
          console.warn(`[AfOrderNotify] 事件#${evt.id} 发送给 ${uid} 失败:`, sendErr?.message);
        }
      }
      if (anySuccess) {
        await markNotified([Number(evt.id)]);
        result.sent += 1;
      } else {
        await markFailed(Number(evt.id));
        result.failed += 1;
        if (lastError) console.warn(`[AfOrderNotify] 事件#${evt.id} 发送失败:`, lastError?.message);
      }
    }
    return result;
  } finally {
    scanning = false;
  }
}
