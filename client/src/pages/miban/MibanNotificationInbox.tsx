import { useState } from "react";
import { Bell, Check } from "lucide-react";
import { trpc } from "@/lib/trpc";
import type { MibanOperationLink } from "@shared/miban-operations";
import {
  phase2ButtonClass,
  phase2CardClass,
  phase2FailureText,
  phase2IdentityAllowed,
  phase2ScopeKey,
  phase2ScopeReady,
  type MibanPhase2Scope,
} from "./mibanPhase2State";
import {
  Phase2GuardNotice,
  Phase2Loading,
  Phase2Notice,
  Phase2OperationLink,
  Phase2Pagination,
  Phase2QueryFailure,
  phase2SafeOperationLink,
} from "./mibanPhase2Ui";
import {
  phase2IsAuthorizationFailure,
  usePhase2CommandLifetime,
} from "./mibanPhase2Hooks";

export type MibanNotificationInboxProps = {
  mode: "platform" | "supplier" | "self";
  ready: boolean;
  actorId: number | null;
  supplierId?: number;
  readonly?: boolean;
  onNavigate?: (link: MibanOperationLink) => void;
  onChanged?: () => void;
};
const timestamp = (value: number) => new Date(value).toLocaleString("zh-CN");

function NotificationWorkspace(props: MibanNotificationInboxProps) {
  const scope: MibanPhase2Scope = props;
  const audience: "buyer" | "platform" | "supplier" = props.mode === "self" ? "buyer" : props.mode;
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revoked, setRevoked] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const { gate, alive } = usePhase2CommandLifetime();
  const input = {
    audience,
    ...(audience === "supplier" ? { supplierId: props.supplierId } : {}),
    page,
    pageSize: 20,
    unreadOnly,
  };
  const query = trpc.mibanOperations.notifications.useQuery(input, {
    enabled: !revoked,
    retry: false,
    refetchOnWindowFocus: true,
  });
  const mutation = trpc.mibanOperations.markRead.useMutation();
  const scopeMismatch = !query.error && !!query.data && query.data.items.some(message =>
    message.link === null
      ? props.mode === "supplier"
      : !phase2SafeOperationLink(message.link, scope) || message.link.orderId !== message.orderId
  );
  async function markRead(notificationId: string) {
    if (
      revoked ||
      scopeMismatch ||
      props.readonly ||
      busy ||
      mutation.isPending ||
      gate.current.pending ||
      query.error ||
      query.isFetching ||
      !query.data
    )
      return;
    const message = query.data.items.find(item => item.id === notificationId);
    if (!message || message.readAt !== null) return;
    const body = {
      notificationId,
      audience,
      ...(audience === "supplier" ? { supplierId: props.supplierId } : {}),
    };
    setBusy(true);
    setError("");
    setNotice("");
    try {
      // markRead is naturally idempotent; its API deliberately has no requestId/version fields.
      const result = await gate.current.run(
        JSON.stringify([props.actorId, body]),
        () => mutation.mutateAsync(body)
      );
      if (!result.skipped && alive.current) {
        setNotice("本条消息已标记为本人已读；不代表订单、售后或款项处理成功。");
        void query.refetch();
        props.onChanged?.();
      }
    } catch (reason) {
      if (alive.current) {
        setError(phase2FailureText(reason));
        setRevoked(phase2IsAuthorizationFailure(reason));
      }
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  if (revoked)
    return (
      <Phase2Notice error>
        当前通知访问授权已失效，已清屏，请重新确认本人身份与订单 / 商家授权。
      </Phase2Notice>
    );
  if (scopeMismatch)
    return <Phase2Notice error>收到不属于当前通知授权范围或无法核验商家范围的记录，已阻止旧私密正文与标读。请重新核验当前商家及订单授权。</Phase2Notice>;
  return (
    <section aria-label="本人站内通知" className="min-w-0 space-y-3">
      <div className={`${phase2CardClass} space-y-3`}>
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Bell className="h-4 w-4 text-orange-500" />
          {props.mode === "platform"
            ? "平台本人站内通知"
            : props.mode === "supplier"
              ? "商家本人站内通知"
              : "我的站内通知"}
        </h2>
        <p className="text-xs leading-6 text-gray-500">
          仅查看本人当前授权范围。写入站内收件箱不代表已读、短信送达或外部消息发送；本页不发送短信、邮件。
        </p>
        <label className="flex min-h-11 items-center gap-2 text-xs text-gray-600">
          <input
            type="checkbox"
            aria-label="仅显示未读通知"
            checked={unreadOnly}
            className="h-4 w-4 shrink-0 accent-orange-500"
            onChange={e => {
              setUnreadOnly(e.target.checked);
              setPage(1);
            }}
          />
          仅显示未读
        </label>
        {props.readonly && (
          <Phase2Notice>当前为只读模式，不会标记已读。</Phase2Notice>
        )}
      </div>
      {error && (
        <Phase2Notice error>
          {error} 未标记成功，请核对授权后重试。
        </Phase2Notice>
      )}
      {notice && <Phase2Notice>{notice}</Phase2Notice>}
      {query.error ? (
        <Phase2QueryFailure
          title="站内通知"
          message={query.error.message}
          onRetry={() => void query.refetch()}
        />
      ) : !query.data ? (
        <Phase2Loading text="读取本人真实站内收件箱…" />
      ) : (
        <>
          {query.isFetching && (
            <Phase2Notice>正在核对最新通知与授权，操作暂不可用。</Phase2Notice>
          )}
          {!query.data.items.length && (
            <p
              className={`${phase2CardClass} py-8 text-center text-xs leading-6 text-gray-500`}
            >
              当前筛选没有站内通知。投递失败或权限错误会单独显示，不以空列表宣称通知已发送。
            </p>
          )}
          {query.data.items.map(message => (
            <article
              key={message.id}
              className={`${phase2CardClass} space-y-3`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="min-w-0 break-words text-sm font-semibold">
                  {message.title}
                </h3>
                <span
                  className={`rounded-lg px-2 py-1 text-xs ${message.readAt === null ? "bg-orange-50 text-orange-700" : "bg-gray-50 text-gray-500"}`}
                >
                  {message.readAt === null ? "未读" : "本人已读"}
                </span>
              </div>
              <p className="break-all text-xs text-gray-500">
                订单：{message.orderNo}
              </p>
              <p className="text-xs leading-6 text-gray-500">
                写入本人站内收件箱：{timestamp(message.createdAt)}（非短信送达）
              </p>
              {message.readAt !== null && (
                <p className="text-xs text-gray-400">
                  本人已读时间：{timestamp(message.readAt)}
                </p>
              )}
              <Phase2OperationLink
                link={message.link}
                scope={scope}
                onNavigate={props.onNavigate}
              />
              {message.readAt === null && !props.readonly && (
                <button
                  type="button"
                  className={`${phase2ButtonClass} w-full`}
                  disabled={busy || mutation.isPending || query.isFetching}
                  onClick={() => void markRead(message.id)}
                >
                  <Check className="h-4 w-4" />
                  {busy ? "标记中…" : "标记本人已读"}
                </button>
              )}
            </article>
          ))}
          <Phase2Pagination
            page={query.data.page}
            pageSize={query.data.pageSize}
            total={query.data.total}
            busy={query.isFetching}
            onPage={setPage}
          />
        </>
      )}
    </section>
  );
}

export default function MibanNotificationInbox(
  props: MibanNotificationInboxProps
) {
  const scope: MibanPhase2Scope = props;
  const identity = trpc.auth.me.useQuery(undefined, {
    enabled: phase2ScopeReady(scope),
    retry: false,
    refetchOnMount: false,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  });
  if (!phase2ScopeReady(scope)) return <Phase2GuardNotice />;
  if (identity.error)
    return (
      <Phase2Notice error>
        本人身份读取失败：{identity.error.message}
        。已停止展示上次通知，请重新核验授权。
      </Phase2Notice>
    );
  if (!phase2IdentityAllowed(scope, identity)) return <Phase2GuardNotice />;
  return <NotificationWorkspace key={phase2ScopeKey(scope)} {...props} />;
}
export { MibanNotificationInbox };
