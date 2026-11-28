import { useState, type FormEvent } from "react";
import { ClipboardList, RefreshCw } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { MibanD21PolicyEditor } from "./miban-architecture-d21";
import {
  mibanOperationsReminderSchema,
  mibanOperationsTakeSchema,
  type MibanOperationLink,
  type MibanTaskCategory,
} from "@shared/miban-operations";
import {
  phase2ButtonClass,
  phase2CardClass,
  phase2FailureText,
  phase2IdentityAllowed,
  phase2InputClass,
  phase2IsConflict,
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
} from "./mibanPhase2Ui";
import {
  phase2IsAuthorizationFailure,
  usePhase2AuthorizationFailure,
  usePhase2CommandLifetime,
} from "./mibanPhase2Hooks";

export type MibanOperationsPanelProps = {
  mode: "platform" | "supplier";
  ready: boolean;
  actorId: number | null;
  supplierId?: number;
  readonly?: boolean;
  onNavigate?: (link: MibanOperationLink) => void;
  onChanged?: () => void;
};
const categories: Array<{
  value: MibanTaskCategory;
  label: string;
  platformOnly?: boolean;
}> = [
  { value: "shipping", label: "待发货" },
  { value: "aftersale", label: "待处理售后" },
  { value: "intervention", label: "平台介入", platformOnly: true },
  { value: "unassigned", label: "无人归属", platformOnly: true },
  { value: "refund_review", label: "退款待核对", platformOnly: true },
  { value: "logistics_exception", label: "物流异常" },
  { value: "notification_retry", label: "通知重试", platformOnly: true },
];
export function phase2Timestamp(value: number | null): string {
  return value === null ? "未登记" : new Date(value).toLocaleString("zh-CN");
}

function ReminderRuleEditor({ onRevoked }: { onRevoked: () => void }) {
  const query = trpc.mibanOperations.adminReminderRule.useQuery(undefined, {
    retry: false,
  });
  usePhase2AuthorizationFailure(query.error, onRevoked);
  const mutation = trpc.mibanOperations.adminSaveReminderRule.useMutation();
  const { gate, alive } = usePhase2CommandLifetime();
  const [started, setStarted] = useState(false);
  const [shipping, setShipping] = useState("");
  const [aftersale, setAftersale] = useState("");
  const [version, setVersion] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revoked, setRevoked] = useState(false);
  function begin() {
    if (!query.data || query.error || query.isFetching) return;
    setShipping(
      query.data.shippingHours === null ? "" : String(query.data.shippingHours)
    );
    setAftersale(
      query.data.aftersaleHours === null
        ? ""
        : String(query.data.aftersaleHours)
    );
    setVersion(query.data.version);
    setStarted(true);
    setConflict(false);
    setError("");
    gate.current.clear();
  }
  async function refresh() {
    if (gate.current.pending) return;
    const result = await query.refetch();
    if (alive.current && result.data && !result.error) {
      setVersion(result.data.version);
      setConflict(false);
      gate.current.clear();
      setNotice("最新提醒版本已读取，输入保留，请重新核对后保存。");
    }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (
      gate.current.pending ||
      busy ||
      mutation.isPending ||
      revoked ||
      query.error ||
      query.isFetching ||
      !query.data ||
      version === null ||
      conflict ||
      query.data.version !== version
    )
      return;
    const hours = (value: string) =>
      value.trim() === ""
        ? null
        : /^\d+$/.test(value)
          ? Number(value)
          : Number.NaN;
    const parsed = mibanOperationsReminderSchema
      .omit({ requestId: true })
      .safeParse({
        expectedVersion: version,
        shippingHours: hours(shipping),
        aftersaleHours: hours(aftersale),
      });
    if (!parsed.success)
      return setError(
        parsed.error.issues.map(issue => issue.message).join("；")
      );
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await gate.current.run(
        JSON.stringify(parsed.data),
        requestId => mutation.mutateAsync({ ...parsed.data, requestId })
      );
      if (!result.skipped && alive.current) {
        setVersion(result.value.version);
        setStarted(false);
        setNotice("平台内部提醒规则已保存；不是法律时限，不会触发自动退款。");
        void query.refetch();
      }
    } catch (reason) {
      if (alive.current) {
        setError(phase2FailureText(reason));
        setConflict(phase2IsConflict(reason));
        setRevoked(phase2IsAuthorizationFailure(reason));
        if (phase2IsAuthorizationFailure(reason)) onRevoked();
      }
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  if (revoked)
    return (
      <Phase2Notice error>
        提醒规则授权已失效，已清屏，请重新核验平台身份。
      </Phase2Notice>
    );
  return (
    <div className={`${phase2CardClass} space-y-3`}>
      <h3 className="text-sm font-semibold">平台内部提醒规则</h3>
      <Phase2Notice>
        不是法律时限，不会自动退款；未配置不判定超时。留空并保存表示显式停用对应提醒。
      </Phase2Notice>
      {query.error ? (
        <Phase2QueryFailure
          title="提醒规则"
          message={query.error.message}
          onRetry={() => void refresh()}
        />
      ) : !query.data ? (
        <Phase2Loading text="读取内部提醒规则…" />
      ) : (
        <>
          <p className="text-xs leading-6 text-gray-500">
            当前版本 {query.data.version} · 发货：
            {query.data.shippingHours === null
              ? "未配置"
              : `${query.data.shippingHours}小时`}{" "}
            · 售后：
            {query.data.aftersaleHours === null
              ? "未配置"
              : `${query.data.aftersaleHours}小时`}
          </p>
          {!started ? (
            <button
              type="button"
              className={`${phase2ButtonClass} w-full`}
              disabled={query.isFetching}
              onClick={begin}
            >
              显式配置内部提醒
            </button>
          ) : (
            <form onSubmit={save} className="space-y-3">
              <label className="block text-xs">
                发货内部提醒小时数（留空不配置）
                <input
                  aria-label="发货内部提醒小时数"
                  inputMode="numeric"
                  value={shipping}
                  disabled={busy}
                  onChange={e => setShipping(e.target.value)}
                  className={phase2InputClass}
                  maxLength={5}
                />
              </label>
              <label className="block text-xs">
                售后内部提醒小时数（留空不配置）
                <input
                  aria-label="售后内部提醒小时数"
                  inputMode="numeric"
                  value={aftersale}
                  disabled={busy}
                  onChange={e => setAftersale(e.target.value)}
                  className={phase2InputClass}
                  maxLength={5}
                />
              </label>
              <p className="text-xs text-gray-500">
                编辑版本 {version} · 服务端版本 {query.data.version}
              </p>
              {(conflict || query.data.version !== version) && (
                <Phase2Notice error>
                  版本冲突，请刷新版本后核对保留的输入。
                </Phase2Notice>
              )}
              <button
                type="submit"
                className={`${phase2ButtonClass} w-full`}
                disabled={
                  busy ||
                  mutation.isPending ||
                  query.isFetching ||
                  conflict ||
                  query.data.version !== version
                }
              >
                {busy ? "保存中…" : "确认保存内部提醒规则"}
              </button>
              <button
                type="button"
                className={`${phase2ButtonClass} w-full`}
                disabled={busy}
                onClick={() => void refresh()}
              >
                刷新提醒版本并保留输入
              </button>
            </form>
          )}
        </>
      )}
      {error && <Phase2Notice error>{error} 输入已保留。</Phase2Notice>}
      {notice && <Phase2Notice>{notice}</Phase2Notice>}
    </div>
  );
}

function TaskDetail({
  taskId,
  scope,
  readonly,
  onChanged,
  onRevoked,
}: {
  taskId: string;
  scope: MibanPhase2Scope;
  readonly: boolean;
  onChanged: () => void;
  onRevoked: () => void;
}) {
  const [revoked, setRevoked] = useState(false);
  const admin = trpc.mibanOperations.adminTaskDetail.useQuery(
    { taskId },
    { enabled: scope.mode === "platform" && !revoked, retry: false }
  );
  const mine = trpc.mibanOperations.myTaskDetail.useQuery(
    { taskId, supplierId: scope.supplierId ?? 0 },
    { enabled: scope.mode === "supplier" && !revoked, retry: false }
  );
  const query = scope.mode === "platform" ? admin : mine;
  usePhase2AuthorizationFailure(query.error, onRevoked);
  const take = trpc.mibanOperations.adminTakeTask.useMutation();
  const { gate, alive } = usePhase2CommandLifetime();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  async function refresh() {
    if (gate.current.pending) return;
    const result = await query.refetch();
    if (alive.current && !result.error && result.data) {
      setConflict(false);
      gate.current.clear();
      setNotice("最新任务版本已读取，接手说明保留，请核对后再提交。");
    }
  }
  async function command(event: FormEvent) {
    event.preventDefault();
    const task = query.data?.task;
    if (
      scope.mode !== "platform" ||
      readonly ||
      revoked ||
      !task ||
      task.status !== "open" ||
      query.error ||
      query.isFetching ||
      busy ||
      take.isPending ||
      gate.current.pending ||
      conflict
    )
      return;
    const parsed = mibanOperationsTakeSchema
      .omit({ requestId: true })
      .safeParse({ taskId: task.id, expectedVersion: task.version, note });
    if (!parsed.success)
      return setError(
        parsed.error.issues.map(issue => issue.message).join("；")
      );
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await gate.current.run(
        JSON.stringify([scope.actorId, parsed.data]),
        requestId => take.mutateAsync({ ...parsed.data, requestId })
      );
      if (!result.skipped && alive.current) {
        setNotice(
          "平台已登记由本人接手；订单及售后状态未改变，争议没有自动关闭。"
        );
        void query.refetch();
        onChanged();
      }
    } catch (reason) {
      if (alive.current) {
        setError(phase2FailureText(reason));
        setConflict(phase2IsConflict(reason));
        setRevoked(phase2IsAuthorizationFailure(reason));
        if (phase2IsAuthorizationFailure(reason)) onRevoked();
      }
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  if (revoked)
    return (
      <Phase2Notice error>
        当前任务授权已失效，已清屏，请重新核验本人权限。
      </Phase2Notice>
    );
  if (query.error)
    return (
      <Phase2QueryFailure
        title="待办详情"
        message={query.error.message}
        onRetry={() => void refresh()}
      />
    );
  if (!query.data) return <Phase2Loading text="读取真实待办详情…" />;
  const task = query.data.task;
  if (
    task.id !== taskId ||
    (scope.mode === "supplier" &&
      (task.supplierId !== scope.supplierId || task.audience !== "supplier"))
  )
    return (
      <Phase2Notice error>
        待办详情作用域不一致，不展示旧商家或平台私有任务，请重新核验授权。
      </Phase2Notice>
    );
  return (
    <div className="space-y-3 border-t border-gray-100 pt-3">
      <p className="text-xs text-gray-500">
        任务版本 {task.version} · 最近更新 {phase2Timestamp(task.updatedAt)}
      </p>
      {scope.mode === "platform" && !readonly && task.status === "open" && (
        <form onSubmit={command} className="space-y-3">
          <label className="block text-xs">
            平台本人接手说明
            <textarea
              aria-label={`任务 ${taskId} 接手说明`}
              value={note}
              disabled={busy}
              onChange={e => setNote(e.target.value)}
              rows={3}
              maxLength={1000}
              className={phase2InputClass}
            />
          </label>
          <button
            type="submit"
            className={`${phase2ButtonClass} w-full`}
            disabled={busy || take.isPending || query.isFetching || conflict}
          >
            {busy ? "登记中…" : "登记由本人接手"}
          </button>
          <p className="text-xs leading-6 text-gray-500">
            只登记负责人及审计，不能代其他管理员接手，不发货、不退款、不关闭争议。
          </p>
          {conflict && (
            <button
              type="button"
              className={`${phase2ButtonClass} w-full`}
              disabled={busy}
              onClick={() => void refresh()}
            >
              刷新待办版本并保留输入
            </button>
          )}
        </form>
      )}
      {(scope.mode !== "platform" || readonly || task.status !== "open") && (
        <Phase2Notice>
          待办详情只读；实际业务请到现有订单或售后页按当前权限处理。
        </Phase2Notice>
      )}
      {error && <Phase2Notice error>{error} 输入已保留。</Phase2Notice>}
      {notice && <Phase2Notice>{notice}</Phase2Notice>}
      {scope.mode === "platform" &&
        query.data.audits.map((audit, index) => (
          <p
            key={index}
            className="break-words text-xs leading-6 text-gray-500"
          >
            接手审计：操作人 {audit.actorId} ·{" "}
            {phase2Timestamp(audit.createdAt)} · {audit.note}
          </p>
        ))}
    </div>
  );
}

function OperationsWorkspace(props: MibanOperationsPanelProps) {
  const { mode, supplierId, readonly = false, onNavigate, onChanged } = props;
  const scope: MibanPhase2Scope = props;
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState<MibanTaskCategory | undefined>();
  const [status, setStatus] = useState<"open" | "resolved" | undefined>("open");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [revoked, setRevoked] = useState(false);
  const { gate, alive } = usePhase2CommandLifetime();
  const input = {
    page,
    pageSize: 20,
    category,
    status,
    ...(supplierId ? { supplierId } : {}),
  };
  const admin = trpc.mibanOperations.adminTasks.useQuery(input, {
    enabled: mode === "platform" && !revoked,
    retry: false,
    refetchOnWindowFocus: true,
  });
  const mine = trpc.mibanOperations.myTasks.useQuery(
    { ...input, supplierId: supplierId ?? 0 },
    {
      enabled: mode === "supplier" && !revoked,
      retry: false,
      refetchOnWindowFocus: true,
    }
  );
  const query = mode === "platform" ? admin : mine;
  const refresh = trpc.mibanOperations.adminRefresh.useMutation();
  const retry = trpc.mibanOperations.adminRetryNotifications.useMutation();
  function changed() {
    void query.refetch();
    onChanged?.();
  }
  async function cycle(action: "refresh" | "retry") {
    if (
      mode !== "platform" ||
      readonly ||
      revoked ||
      query.error ||
      !query.data ||
      query.isFetching ||
      busy ||
      gate.current.pending ||
      refresh.isPending ||
      retry.isPending
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await gate.current.run(action, () =>
        action === "refresh"
          ? refresh.mutateAsync({ limit: 100 })
          : retry.mutateAsync({ limit: 100 })
      );
      if (!result.skipped && alive.current) {
        setNotice(
          `本次有限站内补偿：扫描 ${result.value.scanned}，写入收件箱 ${result.value.delivered}，失败 ${result.value.failed}，跳过 ${result.value.skipped}。写入不代表用户已读或短信送达；未部署不能声称生产自动运行。`
        );
        changed();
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
        当前待办访问授权已失效，已清屏，请重新确认身份及商家授权。
      </Phase2Notice>
    );
  if (
    mode === "supplier" &&
    query.data?.items.some(
      task =>
        task.supplierId !== supplierId ||
        task.audience !== "supplier" ||
        task.category === "intervention"
    )
  )
    return (
      <Phase2Notice error>
        待办作用域不一致，不展示旧商家或平台介入任务，请重新核验当前商家授权。平台介入由平台处理。
      </Phase2Notice>
    );
  return (
    <section
      aria-label={mode === "platform" ? "平台统一待办" : "商家统一待办"}
      className="min-w-0 space-y-3"
    >
      <div className={`${phase2CardClass} space-y-3`}>
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <ClipboardList className="h-4 w-4 text-orange-500" />
          {mode === "platform" ? "平台统一待办" : "商家统一待办"}
        </h2>
        <p className="text-xs leading-6 text-gray-500">
          任务来源于真实订单与售后。平台介入由平台处理；任务页不提供快速发货、退款或关闭争议按钮。
        </p>
        <label className="block text-xs">
          待办分类
          <select
            aria-label="待办分类"
            value={category ?? ""}
            onChange={e => {
              const found = categories.find(
                item => item.value === e.target.value
              );
              setCategory(found?.value);
              setPage(1);
              setExpanded(null);
            }}
            className={phase2InputClass}
          >
            <option value="">全部分类</option>
            {categories
              .filter(item => mode === "platform" || !item.platformOnly)
              .map(item => (
                <option value={item.value} key={item.value}>
                  {item.label}
                </option>
              ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          {(
            [
              { value: "open", label: "待处理" },
              { value: "resolved", label: "已收敛" },
              { value: undefined, label: "全部" },
            ] as const
          ).map(item => (
            <button
              type="button"
              key={item.label}
              aria-pressed={status === item.value}
              className={`${phase2ButtonClass} ${status === item.value ? "bg-orange-50" : ""}`}
              onClick={() => {
                setStatus(item.value);
                setPage(1);
                setExpanded(null);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        {readonly && (
          <Phase2Notice>
            当前为只读模式；不会运行手动补偿、通知重试或登记负责人。
          </Phase2Notice>
        )}
        {mode === "platform" && !readonly && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className={phase2ButtonClass}
              disabled={
                busy || query.isFetching || !!query.error || !query.data
              }
              onClick={() => void cycle("refresh")}
            >
              <RefreshCw className="h-4 w-4" />
              受控刷新
            </button>
            <button
              type="button"
              className={phase2ButtonClass}
              disabled={
                busy || query.isFetching || !!query.error || !query.data
              }
              onClick={() => void cycle("retry")}
            >
              重试失败站内通知
            </button>
          </div>
        )}
        <p className="text-xs leading-6 text-gray-500">
          物流异常无可靠来源时不生成；未配置内部提醒不宣称超时。站内通知不是短信或邮件。
        </p>
      </div>
      {mode === "platform" && !readonly && (
        <ReminderRuleEditor onRevoked={() => setRevoked(true)} />
      )}
      {mode === "platform" && !readonly && <MibanD21PolicyEditor actorId={props.actorId} ready={!revoked} readonly={readonly} />}
      {error && <Phase2Notice error>{error}</Phase2Notice>}
      {notice && <Phase2Notice>{notice}</Phase2Notice>}
      {query.error ? (
        <Phase2QueryFailure
          title="统一待办"
          message={query.error.message}
          onRetry={() => void query.refetch()}
        />
      ) : !query.data ? (
        <Phase2Loading text="读取真实待办…" />
      ) : (
        <>
          {query.isFetching && (
            <Phase2Notice>正在核对最新任务，写操作暂不可用。</Phase2Notice>
          )}
          {!query.data.items.length && (
            <p
              className={`${phase2CardClass} py-8 text-center text-xs leading-6 text-gray-500`}
            >
              当前筛选没有待办记录。来源或基础设施读取失败会单独报错，不会伪造任务或异常。
            </p>
          )}
          {query.data.items.map(task => (
            <article key={task.id} className={`${phase2CardClass} space-y-3`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="min-w-0 break-words text-sm font-semibold">
                  {task.title}
                </h3>
                <span className="rounded-lg bg-orange-50 px-2 py-1 text-xs text-orange-700">
                  {task.status === "open" ? "待处理" : "已收敛"}
                </span>
              </div>
              <p className="break-all text-xs text-gray-500">
                订单：{task.orderNo} ·{" "}
                {categories.find(item => item.value === task.category)?.label ||
                  task.category}
              </p>
              <p className="text-xs text-gray-500">
                负责人：
                {task.assigneeId === null
                  ? mode === "platform"
                    ? "待接手"
                    : "未指定"
                  : `用户 ${task.assigneeId}`}{" "}
                · 版本 {task.version}
              </p>
              <p className="text-xs leading-6 text-gray-500">
                {!task.reminder.configured
                  ? "内部提醒未配置，不判定超时"
                  : task.reminder.overdue
                    ? `超过内部提醒阈值 ${task.reminder.thresholdHours ?? "待核对"} 小时（非法律时限）`
                    : `内部提醒阈值 ${task.reminder.thresholdHours ?? "待核对"} 小时，尚未超过`}
              </p>
              <Phase2OperationLink
                link={
                  mode === "supplier" && task.category === "intervention"
                    ? null
                    : task.link
                }
                scope={scope}
                onNavigate={onNavigate}
              />
              <button
                type="button"
                className={`${phase2ButtonClass} w-full`}
                aria-expanded={expanded === task.id}
                onClick={() =>
                  setExpanded(id => (id === task.id ? null : task.id))
                }
              >
                {expanded === task.id ? "收起待办详情" : "读取待办详情"}
              </button>
              {expanded === task.id && (
                <TaskDetail
                  key={task.id}
                  taskId={task.id}
                  scope={scope}
                  readonly={readonly || query.isFetching}
                  onChanged={changed}
                  onRevoked={() => setRevoked(true)}
                />
              )}
            </article>
          ))}
          <Phase2Pagination
            page={query.data.page}
            pageSize={query.data.pageSize}
            total={query.data.total}
            busy={query.isFetching}
            onPage={value => {
              setPage(value);
              setExpanded(null);
            }}
          />
        </>
      )}
    </section>
  );
}

export default function MibanOperationsPanel(props: MibanOperationsPanelProps) {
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
        。不展示旧待办，请重新核验授权。
      </Phase2Notice>
    );
  if (!phase2IdentityAllowed(scope, identity)) return <Phase2GuardNotice />;
  return <OperationsWorkspace key={phase2ScopeKey(scope)} {...props} />;
}
export { MibanOperationsPanel };
