import { RefreshCw } from "lucide-react";
import { getD35ReadMessage, getD35ReadState, type D35QuerySnapshot } from "@shared/miban-architecture-d35-read-state";

/** Intentionally does not expose raw SQL/network messages or duplicate query data. */
export function D35ReadStatus({ query, label, empty = false, valid = true, quiet = false }: {
  query: D35QuerySnapshot;
  label: string;
  empty?: boolean;
  valid?: boolean;
  /** 后台自动核验：成功、加载和刷新时不显示文案，只在失败或数据过期时提示。 */
  quiet?: boolean;
}) {
  const state = getD35ReadState(query, empty, valid);
  const failed = state.kind === "failed" || state.kind === "stale";
  if (quiet && !failed) return null;
  // 正常读取/刷新/空数据均静默；只保留失败与加载中的必要提示。
  if (!failed && state.kind !== "loading") return null;
  return <div className="my-2 min-w-0 space-y-1 text-xs leading-5" style={{ color: "inherit" }}
    role={failed ? "alert" : "status"} aria-live={failed ? "assertive" : "polite"}
    aria-atomic="true" aria-busy={state.kind === "loading" || state.kind === "refreshing"}>
    <p>{getD35ReadMessage(state, label)}</p>
    {!quiet && state.lastVerifiedAt !== null && <p>上次核验：<time dateTime={new Date(state.lastVerifiedAt).toISOString()}>{new Date(state.lastVerifiedAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })}</time>（页面读取时间）</p>}
    {(failed || state.kind === "loading") && query.refetch && <button type="button"
      disabled={Boolean(query.isFetching)} onClick={() => { void query.refetch?.(); }}
      className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-current px-3 py-2 focus-visible:outline focus-visible:outline-2 disabled:opacity-50"
      aria-label={`重新读取${label}`}><RefreshCw aria-hidden="true" size={14} />{query.isFetching ? "正在重试…" : "重新加载"}</button>}
  </div>;
}
