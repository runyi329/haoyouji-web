import { paymentDecimalUnits } from "./miban-wallet-payment";

export type D35QuerySnapshot = {
  data?: unknown;
  isLoading?: boolean;
  isPending?: boolean;
  isFetching?: boolean;
  isError?: boolean;
  error?: unknown;
  isPlaceholderData?: boolean;
  dataUpdatedAt?: number;
  refetch?: () => unknown;
};

export type D35ReadState = {
  kind: "loading" | "failed" | "stale" | "refreshing" | "empty" | "ready";
  hasVerifiedData: boolean;
  lastVerifiedAt: number | null;
  canUseForAction: boolean;
};

/** A successful null/[]/0 is valid. Missing, placeholder and failed data are not zero. */
export function getD35ReadState(query: D35QuerySnapshot, empty = false, valid = true): D35ReadState {
  const hasVerifiedData = query.data !== undefined && !query.isPlaceholderData && valid;
  const lastVerifiedAt = hasVerifiedData && Number.isFinite(query.dataUpdatedAt) && Number(query.dataUpdatedAt) > 0
    ? Number(query.dataUpdatedAt) : null;
  const failed = Boolean(query.isError || query.error || (query.data !== undefined && !valid));
  const kind: D35ReadState["kind"] = failed ? hasVerifiedData ? "stale" : "failed"
    : !hasVerifiedData ? "loading" : query.isFetching ? "refreshing" : empty ? "empty" : "ready";
  return { kind, hasVerifiedData, lastVerifiedAt, canUseForAction: kind === "ready" || kind === "empty" };
}

export function getD35ReadMessage(state: D35ReadState, label: string): string {
  switch (state.kind) {
    case "loading": return `正在读取${label}…`;
    case "failed": return `${label}读取失败，请重试；不能据此判断为空或余额为零。`;
    case "stale": return `${label}更新失败，以下仅为上次核验数据，请重试。`;
    case "refreshing": return `正在更新${label}，以下为上次核验数据。`;
    case "empty": return `${label}已核验，当前没有记录。`;
    case "ready": return `${label}已核验。`;
  }
}

/** Summary fields are all required; a missing frozen amount must not become zero. */
export function isD35WalletSummary(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return ["total", "available", "frozen"].every(key =>
    typeof record[key] === "number" && Number.isFinite(record[key]));
}

/** Validate the existing original-currency DTO, never convert it to Number for authorization. */
export function isD35AssetBalances(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  return value.every(asset => {
    if (!asset || typeof asset !== "object" || typeof asset.assetCode !== "string" || !asset.assetCode.trim()) return false;
    const fields = [asset.availableBalance, asset.frozenBalance, asset.totalBalance];
    if (!fields.every(amount => typeof amount === "string" && /^-?\d+(?:\.\d{1,18})?$/.test(amount))) return false;
    try {
      const [available, frozen, total] = fields.map(amount => paymentDecimalUnits(amount));
      return available + frozen === total;
    } catch { return false; }
  });
}

/** Use the earliest verified constituent time, not a fabricated current timestamp. */
export function combineD35Queries(queries: readonly D35QuerySnapshot[]): D35QuerySnapshot {
  const complete = queries.length > 0 && queries.every(query => query.data !== undefined && !query.isPlaceholderData);
  const times = queries.map(query => query.dataUpdatedAt).filter((at): at is number => typeof at === "number" && Number.isFinite(at) && at > 0);
  return {
    data: complete ? queries.map(query => query.data) : undefined,
    isError: queries.some(query => Boolean(query.isError || query.error)),
    isFetching: queries.some(query => query.isFetching),
    isPlaceholderData: queries.some(query => query.isPlaceholderData),
    dataUpdatedAt: complete && times.length === queries.length ? Math.min(...times) : 0,
    refetch: () => Promise.all(queries.map(query => query.refetch?.())),
  };
}

/** Display cache identity only; server authorization remains the sole authority. */
export function d35IdentityKey(user: unknown): string {
  if (!user || typeof user !== "object") return "anonymous";
  const record = user as Record<string, unknown>;
  return JSON.stringify([String(record.id ?? ""), String(record.openId ?? ""), String(record.role ?? "")]);
}
