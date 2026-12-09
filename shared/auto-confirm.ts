/**
 * 全商城统一的自动确认收货规则。
 *
 * 发货后默认 15 天自动完成订单；买家或管理员手动确认收货会提前完成。
 * 服务端定时任务与前端倒计时共用这里的常量，避免各商城各写一套天数。
 */
export const AUTO_CONFIRM_DAYS = 15;
export const AUTO_CONFIRM_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 把 mysql2 返回的 DATETIME Date 转成带 +08:00 的北京时间字符串。
 * 仅用于由 SQL NOW() 写入、语义为北京时间墙上时间的字段（如 shipped_at）。
 * Node 写入的 UTC 时刻字段不要使用，否则会提前 8 小时。
 */
export function mysqlBeijingIso(value: unknown): string | unknown {
  if (!(value instanceof Date)) return value ?? null;
  return `${value.toISOString().slice(0, 19)}+08:00`;
}

/**
 * 各商城发货时间是 MySQL DATETIME（北京时间），经 JSON 序列化后常带 Z 后缀。
 * 直接 new Date() 会把它当 UTC，多算 8 小时甚至多出一天；这里按北京时间解析。
 */
function parseShippedAt(shippedAt: string | number | Date): number {
  if (shippedAt instanceof Date) return shippedAt.getTime();
  if (typeof shippedAt === "number") return shippedAt;
  const mysqlIso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(shippedAt);
  return new Date(mysqlIso ? shippedAt.replace(/Z$/, "+08:00") : shippedAt).getTime();
}

export function autoConfirmDeadline(
  shippedAt: string | number | Date | null | undefined,
  days: number = AUTO_CONFIRM_DAYS
): Date | null {
  if (!shippedAt) return null;
  const start = parseShippedAt(shippedAt);
  if (!Number.isFinite(start)) return null;
  return new Date(start + Math.max(1, Math.floor(days)) * AUTO_CONFIRM_DAY_MS);
}

/** 剩余天数向上取整；已到期返回 0；没有发货时间返回 null。 */
export function autoConfirmRemainingDays(
  shippedAt: string | number | Date | null | undefined,
  now: Date = new Date(),
  days: number = AUTO_CONFIRM_DAYS
): number | null {
  const deadline = autoConfirmDeadline(shippedAt, days);
  if (!deadline) return null;
  return Math.max(0, Math.ceil((deadline.getTime() - now.getTime()) / AUTO_CONFIRM_DAY_MS));
}
