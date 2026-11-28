import { useEffect, useRef, useState } from "react";
import { Loader2, ShieldCheck, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { D11_CAPABILITIES, D11_CAPABILITY_LABELS, type D11Member, type D11SaveInput } from "@shared/miban-architecture-d11-capabilities";

/** Internal supplier administrator panel; only server current-role authorization is authoritative. */
export default function MibanArchitectureD11PermissionEditor({ supplierId, onClose }: { supplierId: string; onClose: () => void }) {
  const members = trpc.supplierCapabilities.list.useQuery({ supplierId }, { retry: false, refetchOnWindowFocus: true });
  const [editing, setEditing] = useState<D11Member | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  // An uncertain command is not an editable draft. Keep its UUID/input even if the read loses access.
  const [attempt, setAttempt] = useState<D11SaveInput | null>(null);
  const guard = useRef(false);
  const readable = members.isSuccess && !members.error && !members.isLoading && !!members.data;
  useEffect(() => {
    if (!readable) { setEditing(null); setConfirm(false); setNote(""); setMessage(""); }
  }, [readable, supplierId]);
  const utils = trpc.useUtils();
  const save = trpc.supplierCapabilities.save.useMutation({
    onSuccess: async result => {
      setAttempt(null); setEditing(null); setMessage(`岗位已保存（版本 ${result.version}）。撤回能力对后续请求生效，不改变米农职级。`);
      await Promise.all([utils.supplierCapabilities.invalidate(), utils.supplier.workspace.invalidate(), utils.supplier.access.invalidate()]);
    },
    onError: e => {
      const rejected = ["BAD_REQUEST", "CONFLICT", "FORBIDDEN", "UNAUTHORIZED", "PRECONDITION_FAILED"].includes(e.data?.code ?? "");
      if (rejected) setAttempt(null);
      setMessage(rejected ? `${e.message}。请求明确拒绝，请刷新并核对当前版本后修正输入。` : `${e.message}。保留原请求编号；如结果不明，请先刷新核对岗位版本，不要新建请求。`);
    },
    onSettled: () => { guard.current = false; },
  });
  function submit() {
    if (!readable || members.isFetching || guard.current || save.isPending) return;
    if (attempt && (attempt.supplierId !== supplierId || !members.data?.members.some(member => member.userId === attempt.userId && member.active))) return;
    if (!attempt && !editing) return;
    const input = attempt ?? {
      supplierId, userId: editing!.userId, expectedVersion: editing!.version, requestId: crypto.randomUUID(),
      responsibility: editing!.responsibility, jobTitle: editing!.jobTitle, capabilities: editing!.capabilities,
      note: note.trim(), confirmExistingMember: confirm,
    };
    if (!input.jobTitle.trim() || !input.note) return setMessage("请填写岗位及配置/撤回原因。");
    if (!attempt && editing && (!editing.configured || editing.responsibility === "owner") && !input.confirmExistingMember) return setMessage("请显式确认当前成员及负责人身份；不会按职级或创始人猜测。");
    guard.current = true; setAttempt(input); save.mutate(input);
  }
  const busy = save.isPending || !!attempt;
  return <section className="mx-auto w-full max-w-[480px] min-w-0 space-y-3 rounded-2xl border border-orange-100 bg-white p-4 text-gray-800" aria-label="商家个人岗位权限">
    <div className="flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-orange-500" />个人岗位与负责人</h3><button type="button" onClick={onClose} disabled={save.isPending} aria-label="关闭岗位编辑" className="min-h-11 min-w-11 p-2"><X className="h-4 w-4" /></button></div>
    <p className="text-xs leading-5 text-gray-500">新成员默认无操作能力。负责人标签不自动开启全权；个人开关还须同时满足商家/商品范围授权。完整地址、导出、财务确认分别授予，不影响米农或团队制度。</p>
    {members.isLoading && <p role="status" className="text-sm">正在读取真实岗位…</p>}
    {members.error && <p role="alert" className="break-words text-sm text-red-700">{members.error.message}。当前岗位不可读取，旧成员资料与编辑草稿已隐藏，请只读重新核对。</p>}
    {!readable && !members.error && !members.isLoading && <p role="status" className="text-sm">当前岗位未知，旧成员资料与编辑草稿已隐藏。</p>}
    {readable && message && <p role="status" className="break-words rounded-xl bg-orange-50 p-3 text-xs leading-5">{message}</p>}
    <div className="space-y-2">{readable && members.data?.members.map(member => <div key={member.userId} className="rounded-xl border border-gray-100 p-3 text-xs">
      <p className="break-words font-medium">{member.name || member.username || member.userId} · ID {member.userId}</p><p className="my-2 break-words text-gray-500">{member.active ? "活动成员" : "已撤回成员"} · {member.configured ? `${member.responsibility === "owner" ? "负责人" : "员工"} / ${member.jobTitle}` : "待显式核对与配置"} · 版本 {member.version}</p>
      <button type="button" disabled={!member.active || busy || members.isFetching} className="min-h-11 rounded-xl border border-orange-200 px-3 text-orange-600 disabled:opacity-50" onClick={() => { setEditing({ ...member, capabilities: { ...member.capabilities } }); setConfirm(false); setNote(""); setMessage(""); }}>配置 / 撤回能力</button>
    </div>)}</div>
    {readable && editing && <div className="space-y-3 border-t border-gray-100 pt-3">
      <p className="break-words text-sm font-semibold">当前成员 {editing.userId}</p>
      <fieldset disabled={busy || members.isFetching} className="min-w-0 space-y-3">
        <label className="block text-xs">负责人 / 岗位<select aria-label="负责人 / 岗位" className="mt-2 min-h-11 w-full rounded-xl border border-gray-200 px-3 text-base" value={editing.responsibility} onChange={e => setEditing({ ...editing, responsibility: e.target.value === "owner" ? "owner" : "employee" })}><option value="employee">员工（按下方能力）</option><option value="owner">已核对负责人（仍按下方能力）</option></select></label>
        <label className="block text-xs">岗位名称<input className="mt-2 min-h-11 w-full rounded-xl border border-gray-200 px-3 text-base" maxLength={80} value={editing.jobTitle} onChange={e => setEditing({ ...editing, jobTitle: e.target.value })} /></label>
        {D11_CAPABILITIES.map(c => <label key={c} className="flex min-h-11 items-center gap-3 rounded-xl bg-gray-50 p-3 text-sm"><input type="checkbox" className="h-4 w-4 shrink-0 accent-orange-500" checked={editing.capabilities[c]} onChange={e => setEditing({ ...editing, capabilities: { ...editing.capabilities, [c]: e.target.checked } })} />{D11_CAPABILITY_LABELS[c]}</label>)}
        <button type="button" className="min-h-11 rounded-xl border border-red-200 px-3 text-sm text-red-600" onClick={() => setEditing({ ...editing, capabilities: { fulfillment: false, aftersale: false, editBasics: false, inventory: false, export: false, financeConfirm: false, fullAddress: false } })}>撤回全部个人能力（需确认保存）</button>
        <label className="flex min-h-11 items-start gap-3 text-xs leading-5"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-orange-500" checked={confirm} onChange={e => setConfirm(e.target.checked)} />我已核对该真实成员及负责人身份并明确其能力；这不是自动迁移旧全权。</label>
        <label className="block text-xs">配置 / 撤回原因<textarea className="mt-2 min-h-24 w-full rounded-xl border border-gray-200 p-3 text-base" maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></label>
      </fieldset>
      {!attempt && <button type="button" onClick={submit} disabled={save.isPending || members.isFetching} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FF6900] px-4 text-sm font-semibold text-white disabled:opacity-50">{save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}确认保存岗位能力</button>}
    </div>}
    {attempt && <div className="space-y-2 rounded-xl bg-orange-50 p-3 text-xs">
      <p className="break-all">原请求 {attempt.requestId}；结果未确定前保持原UUID与冻结输入，不新建请求。当前读取失败不会被当成确定拒绝。</p>
      {readable && <button type="button" onClick={submit} disabled={save.isPending || members.isFetching || attempt.supplierId !== supplierId || !members.data?.members.some(member => member.userId === attempt.userId && member.active)} className="min-h-11 w-full rounded-xl border border-orange-200 disabled:opacity-50">原请求核对 / 重放</button>}
    </div>}
    <button type="button" disabled={save.isPending || members.isFetching} onClick={() => void members.refetch()} className="min-h-11 w-full rounded-xl border border-gray-200 text-sm disabled:opacity-50">只读刷新核对当前岗位（不更换请求编号）</button>
  </section>;
}
