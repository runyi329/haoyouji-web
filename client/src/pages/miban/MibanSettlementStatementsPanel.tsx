import MibanArchitectureD24ProofPanel from "./miban-architecture-d24-proof-panel";
import { D26_TEXT_IMPORT_GUIDANCE } from "@shared/miban-architecture-d26-export";
import { useCallback, useState } from "react";
import MibanArchitectureD25Worklist from "./miban-architecture-d25-worklist";
import { createTRPCReact } from "@trpc/react-query";
import { trpc } from "@/lib/trpc";
import type { MibanSettlementStatementsFeatureRoot } from "../../../../server/miban-settlement-statements";
import {
  statementBeijingDayBoundary,
  STATEMENT_CLASS_LABELS,
  type StatementPreviewDTO,
} from "@shared/miban-settlement-statements";
import {
  phase2ScopeReady,
  phase2ScopeKey,
  phase2IdentityAllowed,
  phase2CardClass,
  phase2InputClass,
  phase2ButtonClass,
  phase2DecimalText,
  phase2FailureText,
  phase2IsConflict,
  type MibanPhase2Scope,
} from "./mibanPhase2State";
import {
  usePhase2CommandLifetime,
  phase2IsAuthorizationFailure,
  usePhase2AuthorizationFailure,
} from "./mibanPhase2Hooks";
import { Phase2GuardNotice, Phase2Notice } from "./mibanPhase2Ui";
// Typed feature namespace until parent adds it to AppRouter; runtime is the actual shared trpc proxy/provider.
type FeatureClient = ReturnType<
  typeof createTRPCReact<MibanSettlementStatementsFeatureRoot>
>;
const api = trpc as unknown as FeatureClient;
export type MibanSettlementStatementsPanelProps = {
  mode: "platform" | "supplier";
  ready: boolean;
  actorId: number | null;
  supplierId: number;
  readOnly: boolean;
};
function Totals({ data }: { data: StatementPreviewDTO }) {
  return (
    <div className="space-y-2">
      {data.totals.map(t => (
        <div
          key={t.classification + t.assetCode}
          className="min-w-0 break-words rounded-xl bg-gray-50 p-3 text-xs leading-6"
        >
          <p>
            {STATEMENT_CLASS_LABELS[t.classification]} · {t.assetCode}
          </p>
          <p>
            原币实收 {phase2DecimalText(t.received)} ／实际退款{" "}
            {phase2DecimalText(t.refunded)}
          </p>
          <p>
            费用 {phase2DecimalText(t.fee)} ／理论净应结{" "}
            {phase2DecimalText(t.payable)}
          </p>
          {(t.unknownPayableCount > 0 ||
            t.unknownFeeCount > 0 ||
            t.unknownRefundedCount > 0) && <p>含缺证金额，不能按零计算</p>}
        </div>
      ))}
    </div>
  );
}
function Workspace(props: MibanSettlementStatementsPanelProps) {
  const { gate, alive } = usePhase2CommandLifetime();
  const [revoked, setRevoked] = useState(false),
    [id, setId] = useState<string | null>(null),
    [cursor, setCursor] = useState<string | undefined>(),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [preview, setPreview] = useState<StatementPreviewDTO | null>(null),
    [note, setNote] = useState(""),
    [evidence, setEvidence] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [conflicted, setConflicted] = useState(false);
  const invalidate = useCallback(() => {
    setRevoked(true);
    setId(null);
    setPreview(null);
    setNote("");
    setEvidence("");
    gate.current.dispose();
  }, [gate]);
  const enabled = !revoked;
  const adminList = api.mibanSettlementStatements.adminList.useQuery(
    { supplierId: props.supplierId, cursor, limit: 20 },
    { enabled: enabled && props.mode === "platform", retry: false }
  );
  const myList = api.mibanSettlementStatements.myList.useQuery(
    { supplierId: props.supplierId, cursor, limit: 20 },
    { enabled: enabled && props.mode === "supplier", retry: false }
  );
  const list = props.mode === "platform" ? adminList : myList;
  const adminDetail = api.mibanSettlementStatements.adminDetail.useQuery(
    { supplierId: props.supplierId, id: id ?? "1" },
    { enabled: enabled && !!id && props.mode === "platform", retry: false }
  );
  const myDetail = api.mibanSettlementStatements.myDetail.useQuery(
    { supplierId: props.supplierId, id: id ?? "1" },
    { enabled: enabled && !!id && props.mode === "supplier", retry: false }
  );
  const detail = props.mode === "platform" ? adminDetail : myDetail;
  usePhase2AuthorizationFailure(list.error, invalidate);
  usePhase2AuthorizationFailure(detail.error, invalidate);
  const generate = api.mibanSettlementStatements.adminGenerate.useMutation(),
    adminCommand = api.mibanSettlementStatements.adminCommand.useMutation(),
    myCommand = api.mibanSettlementStatements.myCommand.useMutation(),
    revise = api.mibanSettlementStatements.adminRevise.useMutation();
  const utils = api.useUtils();
  const data = detail.data;
  const safeData =
    data?.supplierId === props.supplierId && data.id === id ? data : null;
  const canWrite =
    enabled &&
    !props.readOnly &&
    !busy &&
    !conflicted &&
    !list.error &&
    !detail.error &&
    !detail.isFetching;
  async function failed(reason: unknown) {
    if (!alive.current) return;
    setError(phase2FailureText(reason));
    setConflicted(phase2IsConflict(reason));
    if (phase2IsAuthorizationFailure(reason)) invalidate();
  }
  async function refresh() {
    if (gate.current.pending) return;
    const d = await detail.refetch();
    await list.refetch();
    if (alive.current && !d.error) {
      setConflicted(false);
      gate.current.clear();
      setNotice("已刷新最新修订；草稿保留，请重新核对提交。");
    }
  }
  async function make(action: "preview" | "generate") {
    if (!canWrite || gate.current.pending || props.mode !== "platform") return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const body = {
        supplierId: props.supplierId,
        startAt: statementBeijingDayBoundary(start),
        endAt: statementBeijingDayBoundary(end),
      };
      if (action === "preview") {
        const p =
          await utils.mibanSettlementStatements.adminPreview.fetch(body);
        if (alive.current) setPreview(p);
      } else {
        const result = await gate.current.run(
          JSON.stringify(["generate", body]),
          requestId => generate.mutateAsync({ ...body, requestId })
        );
        if (!result.skipped && alive.current) {
          setPreview(null);
          setId(result.value.id);
          setNotice("周期单已冻结，尚未双方确认；未打款。");
          void list.refetch();
        }
      }
    } catch (e) {
      await failed(e);
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  async function command(
    action: "confirm" | "dispute" | "respond" | "register_evidence" | "revise"
  ) {
    if (!canWrite || !safeData || gate.current.pending) return;
    setBusy(true);
    setError("");
    setNotice("");
    const body = {
      supplierId: props.supplierId,
      id: safeData.id,
      expectedRevision: safeData.revision,
      expectedVersion: safeData.version,
      expectedContentHash: safeData.contentHash,
      note,
      evidenceReference: evidence,
    };
    try {
      const result = await gate.current.run(
        JSON.stringify([props.mode, action, body]),
        requestId => {
          if (action === "revise")
            return revise.mutateAsync({ ...body, requestId });
          if (
            props.mode === "platform" &&
            (action === "confirm" ||
              action === "respond" ||
              action === "register_evidence")
          )
            return adminCommand.mutateAsync({ ...body, requestId, action });
          if (
            props.mode === "supplier" &&
            (action === "confirm" || action === "dispute")
          )
            return myCommand.mutateAsync({ ...body, requestId, action });
          return Promise.reject(new Error("无此操作权限"));
        }
      );
      if (!result.skipped && alive.current) {
        setNotice("对账操作已保存；不表示资金到账，也没有自动扣回。");
        void detail.refetch();
        void list.refetch();
      }
    } catch (e) {
      await failed(e);
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  async function download(format: "csv" | "xlsx" = "csv") {
    if (!safeData || busy || gate.current.pending) return;
    setBusy(true);
    setError("");
    try {
      const input = { supplierId: props.supplierId, id: safeData.id, format };
      const result =
        props.mode === "platform"
          ? await utils.mibanSettlementStatements.adminExport.fetch(input)
          : await utils.mibanSettlementStatements.myExport.fetch(input);
      if (!alive.current || revoked) return;
      const content: BlobPart = format === "xlsx" && result.xlsxBase64
        ? Uint8Array.from(atob(result.xlsxBase64), c => c.charCodeAt(0))
        : result.csv;
      const url = URL.createObjectURL(new Blob([content], { type: result.mime }));
      const a = document.createElement("a");
      a.href = url;
      a.download = result.filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      await failed(e);
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  if (
    revoked ||
    phase2IsAuthorizationFailure(list.error) ||
    phase2IsAuthorizationFailure(detail.error)
  )
    return (
      <Phase2Notice error>
        当前授权失效，周期单已清屏，请重新确认本人及商家权限。
      </Phase2Notice>
    );
  return (
    <section className={`${phase2CardClass} space-y-3`} aria-label="周期对账单">
      <h3 className="text-sm font-semibold">周期对账单</h3>
      <Phase2Notice>
        按订单创建时刻归期；北京自然日开始包含、结束不包含。双方确认不表示到账；无自动打款、提现、扣回。
      </Phase2Notice>
      {props.readOnly && (
        <Phase2Notice>只读预览：不能代商家确认或提出异议。</Phase2Notice>
      )}
      {props.mode === "platform" && (
        <div className="space-y-2">
          <label className="block text-xs">
            北京开始日期（含）
            <input
              aria-label="北京开始日期"
              type="date"
              className={phase2InputClass}
              value={start}
              disabled={busy}
              onChange={e => {
                setStart(e.target.value);
                setPreview(null);
              }}
            />
          </label>
          <label className="block text-xs">
            北京结束日期（不含）
            <input
              aria-label="北京结束日期"
              type="date"
              className={phase2InputClass}
              value={end}
              disabled={busy}
              onChange={e => {
                setEnd(e.target.value);
                setPreview(null);
              }}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={phase2ButtonClass}
              disabled={!canWrite || !start || !end}
              onClick={() => void make("preview")}
            >
              预览真实周期
            </button>
            <button
              type="button"
              className={phase2ButtonClass}
              disabled={!canWrite || !start || !end}
              onClick={() => void make("generate")}
            >
              冻结发布
            </button>
          </div>
        </div>
      )}
      {preview && <Totals data={preview} />}
      {list.error ? (
        <Phase2Notice error>
          周期列表读取失败：{list.error.message}；不是零账本。
        </Phase2Notice>
      ) : !list.data ? (
        <p role="status">正在读取真实周期单…</p>
      ) : (
        <>
          <div className="space-y-2">
            {list.data.items.length === 0 ? (
              <p className="text-xs">当前商家尚无周期单（不表示余额为零）</p>
            ) : (
              list.data.items.map(h => (
                <button
                  key={h.id}
                  type="button"
                  className={`${phase2ButtonClass} w-full break-all`}
                  disabled={busy}
                  onClick={() => {
                    setId(h.id);
                    setConflicted(false);
                    gate.current.clear();
                    setNote("");
                    setEvidence("");
                  }}
                >
                  {h.id} · 修订 {h.revision}
                </button>
              ))
            )}
          </div>
          {list.data.nextCursor && (
            <button
              type="button"
              className={phase2ButtonClass}
              onClick={() => {
                setCursor(list.data?.nextCursor ?? undefined);
                setId(null);
              }}
            >
              下一页
            </button>
          )}
        </>
      )}
      {id && detail.error && (
        <Phase2Notice error>
          周期详情读取失败：{detail.error.message}；不展示旧缓存。
        </Phase2Notice>
      )}
      {safeData && !detail.error && (
        <div className="min-w-0 space-y-3 border-t pt-3">
          <p className="break-all text-xs">
            修订 {safeData.revision} · 版本 {safeData.version} · 摘要{" "}
            {safeData.contentHash}
          </p>
          <p role="status" className="text-xs">
            {safeData.status === "aligned"
              ? "双方已对齐（非到账）"
              : safeData.status === "source_changed"
                ? "来源已变化，旧确认已失效，需要新修订"
                : safeData.status === "disputed"
                  ? "商家异议待平台处理"
                  : "待双方核对确认"}
          </p>
          <p className="break-words text-xs leading-6">{D26_TEXT_IMPORT_GUIDANCE}</p>
          <Totals data={safeData} />
          <MibanArchitectureD25Worklist key={`${props.actorId}:${safeData.id}`} statement={safeData} mode={props.mode} readOnly={props.readOnly} onChanged={() => { void detail.refetch(); }} />
          <MibanArchitectureD24ProofPanel key={`${props.mode}:${props.actorId}:${props.supplierId}:${safeData.id}`} mode={props.mode} actorId={props.actorId!} supplierId={props.supplierId} statement={safeData} readOnly={props.readOnly} onChanged={() => { void detail.refetch(); }} />
          {safeData.lines.map(l => (
            <div
              key={l.orderId}
              className="min-w-0 break-words rounded-xl bg-gray-50 p-3 text-xs leading-6"
            >
              <p>
                订单 {l.orderNo} · {STATEMENT_CLASS_LABELS[l.classification]}
              </p>
              {l.reviewReasons.map((r, i) => (
                <p key={i}>{r}</p>
              ))}
              {l.recoveryAssets.map(a => (
                <p key={a.assetCode}>
                  {a.assetCode} 待扣回 {a.amount}（保留外付证据，未自动扣回）
                </p>
              ))}
            </div>
          ))}
          <label className="block text-xs">
            证据引用
            <input
              aria-label="证据引用"
              className={phase2InputClass}
              value={evidence}
              disabled={busy || props.readOnly}
              onChange={e => setEvidence(e.target.value)}
            />
          </label>
          <label className="block text-xs">
            核对说明
            <textarea
              aria-label="核对说明"
              className={phase2InputClass}
              value={note}
              disabled={busy || props.readOnly}
              onChange={e => setNote(e.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={phase2ButtonClass}
              disabled={busy}
              onClick={() => void refresh()}
            >
              刷新（保留输入）
            </button>
            <button
              type="button"
              className={phase2ButtonClass}
              disabled={busy}
              onClick={() => void download()}
            >
              导出冻结对账单
            </button>
            <button type="button" className={phase2ButtonClass} disabled={busy}
              onClick={() => void download("xlsx")}>
              导出显式文本XLSX
            </button>
            {!props.readOnly && (
              <>
                <button
                  type="button"
                  className={phase2ButtonClass}
                  disabled={
                    !canWrite || !note || !evidence || !safeData.sourceCurrent
                  }
                  onClick={() => void command("confirm")}
                >
                  {props.mode === "platform"
                    ? "平台确认此修订"
                    : "商家确认此修订"}
                </button>
                {props.mode === "supplier" ? (
                  <button
                    type="button"
                    className={phase2ButtonClass}
                    disabled={!canWrite || !note || !evidence}
                    onClick={() => void command("dispute")}
                  >
                    提出异议
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className={phase2ButtonClass}
                      disabled={!canWrite || !note || !evidence}
                      onClick={() => void command("respond")}
                    >
                      登记异议答复
                    </button>
                    <button
                      type="button"
                      className={phase2ButtonClass}
                      disabled={!canWrite || !note || !evidence}
                      onClick={() => void command("register_evidence")}
                    >
                      登记证据（非付款）
                    </button>
                    <button
                      type="button"
                      className={phase2ButtonClass}
                      disabled={!canWrite || !note || !evidence}
                      onClick={() => void command("revise")}
                    >
                      新修订并清旧确认
                    </button>
                  </>
                )}
              </>
            )}
          </div>
          <div className="space-y-1 text-xs">
            {safeData.events.map((e, i) => (
              <p className="break-words" key={i}>
                {e.action} · {e.actorId} · {e.note} · {e.evidenceReference}
              </p>
            ))}
          </div>
        </div>
      )}
      {error && (
        <Phase2Notice error>{error} 草稿已保留；不自动重投。</Phase2Notice>
      )}
      {notice && <Phase2Notice>{notice}</Phase2Notice>}
    </section>
  );
}
export default function MibanSettlementStatementsPanel(
  props: MibanSettlementStatementsPanelProps
) {
  const scope: MibanPhase2Scope = props;
  const identity = trpc.auth.me.useQuery(undefined, {
    enabled: phase2ScopeReady(scope),
    retry: false,
    refetchOnMount: false,
    staleTime: 15000,
    refetchOnWindowFocus: true,
  });
  if (
    !phase2ScopeReady(scope) ||
    !Number.isSafeInteger(props.supplierId) ||
    props.supplierId <= 0 ||
    !phase2IdentityAllowed(scope, identity)
  )
    return <Phase2GuardNotice />;
  return <Workspace key={phase2ScopeKey(scope)} {...props} />;
}
export { MibanSettlementStatementsPanel };
