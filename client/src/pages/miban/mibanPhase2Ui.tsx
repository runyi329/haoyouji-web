import type { ReactNode } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import type { MibanOperationLink } from "@shared/miban-operations";
import {
  phase2ButtonClass,
  phase2CardClass,
  type MibanPhase2Scope,
} from "./mibanPhase2State";

export function Phase2Notice({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  return (
    <p
      role={error ? "alert" : "status"}
      className={`min-w-0 break-words rounded-xl p-3 text-xs leading-6 ${error ? "bg-red-50 text-red-700" : "bg-orange-50 text-orange-700"}`}
    >
      {children}
    </p>
  );
}
export function Phase2GuardNotice() {
  return (
    <Phase2Notice>
      请先确认本人身份与当前授权；确认完成前不请求、不展示上次账本、待办或通知。
    </Phase2Notice>
  );
}
export function Phase2Loading({ text }: { text: string }) {
  return (
    <p
      role="status"
      className={`${phase2CardClass} flex items-center justify-center gap-2 py-8 text-xs text-gray-500`}
    >
      <Loader2 className="h-4 w-4 animate-spin" />
      {text}
    </p>
  );
}
export function Phase2QueryFailure({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className={`${phase2CardClass} space-y-3`}>
      <Phase2Notice error>
        {title}读取失败：{message}
        。不会把读取失败当作无记录；缺表或未部署需联系管理员确认，不自动创建数据。
      </Phase2Notice>
      <button type="button" onClick={onRetry} className={phase2ButtonClass}>
        重新读取
      </button>
    </div>
  );
}
export function Phase2Pagination({
  page,
  pageSize,
  total,
  busy,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  busy: boolean;
  onPage: (page: number) => void;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
      <p>
        第 {page} 页 · 共 {total} 条
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          className={phase2ButtonClass}
          disabled={busy || page <= 1}
          onClick={() => onPage(page - 1)}
        >
          上一页
        </button>
        <button
          type="button"
          className={phase2ButtonClass}
          disabled={busy || page * pageSize >= total}
          onClick={() => onPage(page + 1)}
        >
          下一页
        </button>
      </div>
    </div>
  );
}
/** No client-provided URLs; the host maps this allow-listed descriptor to its existing tabs. */
export function phase2SafeOperationLink(
  link: MibanOperationLink | null,
  scope: MibanPhase2Scope
): MibanOperationLink | null {
  if (!link || !Number.isSafeInteger(link.orderId) || link.orderId < 1)
    return null;
  if (scope.mode === "platform")
    return link.target === "admin_orders" || link.target === "admin_aftersale"
      ? link
      : null;
  if (scope.mode === "self")
    return link.target === "buyer_orders" ? link : null;
  return (link.target === "supplier_orders" ||
    link.target === "supplier_aftersale") &&
    link.supplierId === scope.supplierId
    ? link
    : null;
}
export function Phase2OperationLink({
  link,
  scope,
  onNavigate,
}: {
  link: MibanOperationLink | null;
  scope: MibanPhase2Scope;
  onNavigate?: (link: MibanOperationLink) => void;
}) {
  const safe = phase2SafeOperationLink(link, scope);
  if (!safe)
    return (
      <p className="text-xs leading-6 text-gray-500">
        当前记录只读，暂无本模式可用处理入口；平台介入由平台处理。
      </p>
    );
  const label = safe.target.includes("aftersale")
    ? "前往现有售后页"
    : "前往现有订单页";
  if (!onNavigate)
    return (
      <p className="text-xs leading-6 text-gray-500">
        {label}处理；工作台导航接线尚未配置。
      </p>
    );
  return (
    <button
      type="button"
      className={`${phase2ButtonClass} w-full`}
      onClick={() => onNavigate(safe)}
    >
      {label}
      <ArrowRight className="h-4 w-4" />
    </button>
  );
}
