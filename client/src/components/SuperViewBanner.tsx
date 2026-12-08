import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Undo2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { clearTransientIdentityState } from "@/lib/authIdentity";

/**
 * 超级视角真实账户登录悬浮按钮。
 * 是否显示完全由服务端校验 HttpOnly 返回凭证后决定，localStorage 不能伪造。
 */
export function SuperViewBanner() {
  const queryClient = useQueryClient();
  const status = trpc.auth.adminSwitchStatus.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });

  const returnMutation = trpc.auth.adminReturnToAdmin.useMutation({
    onSuccess: (data) => {
      clearTransientIdentityState();
      queryClient.clear();
      toast.success(`已返回 ${data.user.name || data.user.username} 管理账户`);
      window.location.href = "/";
    },
    onError: (error) => {
      toast.error(error.message || "返回管理账户失败，请重新登录");
    },
  });

  const data = status.data;
  if (!data || data.active !== true) return null;
  const adminLabel = data.admin.name || data.admin.username || String(data.admin.id);

  return (
    <button
      type="button"
      aria-label={`返回${adminLabel}管理账户`}
      title={`返回${adminLabel}管理账户`}
      onClick={() => returnMutation.mutate({ originalUserId: data.admin.id })}
      disabled={returnMutation.isPending}
      style={{
        position: "fixed",
        right: 16,
        bottom: "calc(84px + env(safe-area-inset-bottom, 0px))",
        zIndex: 9999,
        width: 50,
        height: 50,
        borderRadius: "50%",
        border: "none",
        background: "#F59E0B",
        color: "#1a1a1a",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "0 4px 14px rgba(0,0,0,0.22)",
        cursor: returnMutation.isPending ? "wait" : "pointer",
        opacity: returnMutation.isPending ? 0.75 : 1,
        WebkitTapHighlightColor: "transparent",
      }}
    >
      {returnMutation.isPending ? (
        <Loader2 size={22} className="animate-spin" />
      ) : (
        <Undo2 size={24} strokeWidth={2.4} />
      )}
    </button>
  );
}
