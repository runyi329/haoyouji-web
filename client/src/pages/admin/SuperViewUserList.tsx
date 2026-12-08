import { useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Search, User } from "lucide-react";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { clearTransientIdentityState } from "@/lib/authIdentity";

export default function SuperViewUserList() {
  const [, navigate] = useLocation();
  const [keyword, setKeyword] = useState("");
  const [switching, setSwitching] = useState<number | null>(null);
  const { user } = useAuth();
  const adminName = user?.name || "胡大叔";
  const queryClient = useQueryClient();

  // 服务端已按当前管理员的历史代登次数排序，常登用户自动排前面。
  const { data: users, isLoading } = trpc.admin.getSuperViewUsers.useQuery();

  // 超级管理员账户仍要求本人登录，避免把另一个最高权限账户变成可代登身份。
  const filtered = (users || []).filter((u: any) => u.role !== "super_admin").filter((u: any) => {
    if (!keyword.trim()) return true;
    const kw = keyword.trim().toLowerCase();
    return (
      (u.name && u.name.toLowerCase().includes(kw)) ||
      (u.username && u.username.toLowerCase().includes(kw))
    );
  });

  // 真实 native 登录：目标账户拥有完整本人权限，不再是只读管理视角。
  const switchUserMutation = trpc.auth.adminLoginAsUser.useMutation({
    onSuccess: async (data) => {
      clearTransientIdentityState();
      toast.success(`已登录为 ${data.user.name || data.user.username}，正在进入该账户...`);
      queryClient.clear();
      // 完整刷新，确保 tRPC 上下文、React Query 与所有页面都重新读取目标会话。
      window.location.href = "/";
    },
    onError: (error) => {
      setSwitching(null);
      toast.error(error.message || "切换失败");
    },
  });

  const handleSwitchUser = (targetUser: any) => {
    if (!user || switching) return;
    setSwitching(targetUser.id);
    switchUserMutation.mutate({ targetUserId: targetUser.id });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F5F5] pb-24">
      {/* 顶部导航 */}
      <div className="flex items-center gap-3 bg-[#D32F2F] px-4 pb-4 pt-12 text-white">
        <button onClick={() => navigate("/")} className="p-1" aria-label="返回首页">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="flex-1">
          <div className="text-base font-bold">超级视角</div>
          <div className="text-xs text-red-200">点选头像直接登录 · 右下角可返回{adminName}</div>
        </div>
      </div>

      {/* 搜索框 */}
      <div className="sticky top-0 z-20 bg-white px-3 py-2.5 shadow-sm">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索用户名或昵称..."
            className="rounded-full border-0 bg-[#F5F5F5] pl-9 text-sm"
          />
        </div>
      </div>

      {/* 用户列表 */}
      <div className="flex-1 px-3 pt-2">
        <div className="flex items-center justify-between px-1 pb-2 text-[11px] text-gray-400">
          <span>{isLoading ? "正在加载..." : `共 ${filtered.length} 位用户`}</span>
          <span>常登用户优先</span>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#D32F2F] border-t-transparent" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-gray-400">
            <User className="mb-3 h-12 w-12 opacity-30" />
            <p className="text-sm">没有找到可登录的用户</p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
            {filtered.map((u: any) => {
              const displayName = u.name || u.username || "未命名";
              const showUsername = Boolean(u.username && u.username !== u.name);
              const isSwitching = switching === u.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleSwitchUser(u)}
                  disabled={Boolean(switching)}
                  title={`${displayName}${u.username ? ` · ${u.username}` : ""}`}
                  className="flex min-w-0 flex-col items-center rounded-2xl bg-white px-1.5 pb-2.5 pt-3 shadow-sm transition active:scale-[0.98] active:bg-amber-50 disabled:cursor-wait"
                  style={{ opacity: switching && !isSwitching ? 0.45 : 1 }}
                >
                  <div className="relative h-12 w-12 flex-shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-[#A80000] to-[#d44] shadow-sm ring-2 ring-white">
                    {u.avatar ? (
                      <img src={u.avatar} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <User className="h-5 w-5 text-white" />
                      </div>
                    )}
                    {isSwitching && (
                      <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45">
                        <Loader2 className="h-5 w-5 animate-spin text-white" />
                      </div>
                    )}
                  </div>
                  <div className="mt-1.5 w-full min-w-0 text-center">
                    <div className="truncate text-xs font-semibold leading-tight text-gray-900">{displayName}</div>
                    <div className={`truncate text-[10px] leading-tight text-gray-400 ${showUsername ? "mt-0.5" : "mt-0.5 opacity-0"}`}>
                      {showUsername ? u.username : "—"}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
