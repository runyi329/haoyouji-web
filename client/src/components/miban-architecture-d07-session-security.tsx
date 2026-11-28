import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, LogOut } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

export function D07SessionSecurity() {
  const [open, setOpen] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const cache = useQueryClient();
  const devices = trpc.auth.listDevices.useQuery(undefined, { enabled: open, retry: false });
  const reset = async () => {
    const { clearToken } = await import("@/lib/tokenStorage");
    await clearToken(); cache.clear(); window.location.assign("/login");
  };
  const all = trpc.auth.logoutAllDevices.useMutation({ onSuccess: reset, onError: error => toast.error(error.message) });
  const revoke = trpc.auth.revokeDevice.useMutation({
    onSuccess: async (_result, input) => {
      if (devices.data?.some(device => device.sessionId === input.sessionId && device.current)) await reset();
      else await devices.refetch();
    }, onError: error => toast.error(error.message),
  });
  return <section className="mx-4 mt-3 rounded-2xl bg-white p-4 shadow-sm" aria-label="账户会话安全">
    <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-700"><ShieldCheck className="h-4 w-4" />账户会话安全</h3>
    <p className="mb-2 text-xs text-gray-600">改密码会退出所有设备。撤销设备不会修改订单、钱包或米农身份。</p>
    <Button variant="outline" className="min-h-11 w-full" onClick={() => setOpen(!open)} aria-expanded={open}>查看和撤销已登录设备</Button>
    {open && <div className="mt-3 space-y-3 text-sm" aria-live="polite">
      {devices.isLoading && <p>正在读取真实会话…</p>}
      {devices.error && <p role="alert">会话读取未完成：{devices.error.message}</p>}
      {!devices.error && !devices.isFetching && devices.data?.map(device => <div key={device.sessionId} className="rounded-lg border p-3">
        <p>{device.current ? "当前会话" : "其他会话"} · {device.mode === "support_readonly" ? "只读支持" : "本人登录"}</p>
        <p className="text-xs text-gray-500">登录时间：{new Date(device.issuedAtMs).toLocaleString()}</p>
        <p className="text-xs text-gray-500">{device.revokedAtMs != null ? "已撤销" : `到期：${new Date(device.expiresAtMs).toLocaleString()}`}</p>
        {device.revokedAtMs == null && <Button variant="outline" className="mt-2 min-h-11 w-full" disabled={revoke.isPending} onClick={() => revoke.mutate({ sessionId: device.sessionId })}>撤销此会话</Button>}
      </div>)}
      <Button variant="outline" className="min-h-11 w-full" disabled={all.isPending} onClick={() => setConfirmAll(true)}><LogOut className="mr-2 h-4 w-4" />退出所有设备</Button>
    </div>}
    <Dialog open={confirmAll} onOpenChange={setConfirmAll}>
      <DialogContent><DialogHeader><DialogTitle>退出所有设备？</DialogTitle><DialogDescription>所有旧会话（包括支持会话）会在服务端失效。需要本人重新登录，订单与资金不变。</DialogDescription></DialogHeader>
        <DialogFooter><Button variant="outline" onClick={() => setConfirmAll(false)}>取消</Button><Button disabled={all.isPending} onClick={() => all.mutate()}>{all.isPending ? "撤销中…" : "确认退出所有设备"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </section>;
}

/** Always mounted; server-signed context, not a localStorage actor claim, controls display. */
export function D07SupportSessionBanner() {
  const status = trpc.auth.viewAsStatus.useQuery({}, { retry: false });
  const cache = useQueryClient();
  const back = trpc.auth.superViewReturn.useMutation({
    onSuccess: async () => { cache.clear(); window.location.assign("/"); },
    onError: error => toast.error(error.message),
  });
  if (status.error || status.isFetching || !status.data?.supportSession || !status.data.realUser) return null;
  return <aside className="fixed bottom-0 left-0 right-0 z-[10000] border-t bg-amber-100 p-3 text-sm text-amber-950 shadow" role="status">
    <p>只读支持 · 真实操作者：{status.data.realUser.name || status.data.realUser.username || status.data.realUser.id}</p>
    <p className="text-xs">仅核对身份信息，不可进入米伴私有交易；交易须本人登录。</p>
    <Button className="mt-2 min-h-11 w-full" variant="outline" disabled={back.isPending} onClick={() => back.mutate({ originalUserId: status.data!.realUser!.id })}>{back.isPending ? "返回中…" : "结束支持，返回真实账户"}</Button>
  </aside>;
}
