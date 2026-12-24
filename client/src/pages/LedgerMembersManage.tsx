import { useEffect, useMemo, useState } from "react";
import { Loader2, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { UserAvatar } from "@/components/UserAvatar";
import { useAuth } from "@/_core/hooks/useAuth";
import { LedgerPermissionsContent } from "./LedgerPermissions";
import { RoleCreateForm, RoleManageList, RolePermissionsList, type CustomRole } from "@/components/ledger/RolePermissionsEditor";

type Member = {
  id: number;
  userId: number;
  userName: string;
  userUsername?: string | null;
  userNickname?: string | null;
  userAvatar: string | null;
  role: "owner" | "admin" | "member" | "funder";
};

/** 封面账本首页头像点入的成员管理页：创始人/管理员可查看全部成员并添加、移除。 */
export default function LedgerMembersManage({ ledgerId }: { ledgerId: number }) {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const [tab, setTab] = useState<"members" | "roles" | "permissions">("members");
  const [memberAction, setMemberAction] = useState<"add" | "remove" | null>(null);
  const adding = memberAction === "add";
  const editMode = memberAction === "remove";
  const [username, setUsername] = useState("");
  const [removeTarget, setRemoveTarget] = useState<Member | null>(null);
  const [creatingRole, setCreatingRole] = useState(false);
  const [roleTarget, setRoleTarget] = useState<Member | null>(null);
  const [roleSub, setRoleSub] = useState<"create" | "perms">("create");
  const [searchText, setSearchText] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setSearchText(username.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [username]);

  const { data, isLoading } = trpc.ledger.getMemberPermissions.useQuery({ ledgerId }, { staleTime: 0, retry: 1 });
  const ownerUserId = data?.ownerUserId ?? null;
  const iAmFounder = Boolean(user && ownerUserId !== null && user.id === ownerUserId);
  const canManage = Boolean(data?.canManageMembers) && (iAmFounder || data?.currentUserRole === "admin");

  const rolesQuery = trpc.ledger.listCustomRoles.useQuery({ ledgerId }, { staleTime: 10_000 });
  const customRoles = (rolesQuery.data?.roles || []) as CustomRole[];
  const roleNameByUser = useMemo(() => {
    const nameById = new Map(customRoles.map((r) => [r.id, r.name]));
    return new Map((rolesQuery.data?.assignments || []).map((a) => [Number(a.userId), nameById.get(Number(a.roleId)) || ""]));
  }, [customRoles, rolesQuery.data?.assignments]);
  const assignMutation = trpc.ledger.assignCustomRole.useMutation({
    onSuccess: () => {
      toast.success("角色已分配");
      utils.ledger.listCustomRoles.invalidate({ ledgerId });
      utils.ledger.getMemberPermissions.invalidate({ ledgerId });
    },
    onError: (e) => toast.error(e.message || "分配失败"),
  });
  const { data: searchResults, isFetching: searching } = trpc.sharing.searchUsers.useQuery(
    { query: searchText },
    { enabled: adding && searchText.length > 0, staleTime: 10_000 },
  );
  const existingUserIds = useMemo(() => new Set((data?.members || []).map((m: any) => Number(m.userId))), [data?.members]);
  const candidates = useMemo(
    () => ((searchResults || []) as { id: number; username: string; name: string | null; avatar: string | null }[]).filter((u) => !existingUserIds.has(Number(u.id))).slice(0, 8),
    [searchResults, existingUserIds],
  );
  const members = useMemo(() => {
    const rank = (m: Member) =>
      ownerUserId !== null && m.userId === ownerUserId ? 0 : m.role === "owner" || m.role === "admin" ? 1 : 2;
    return [...((data?.members || []) as Member[])].sort((a, b) => rank(a) - rank(b));
  }, [data?.members, ownerUserId]);

  const refresh = () => {
    utils.ledger.getMemberPermissions.invalidate({ ledgerId });
    utils.ledger.getMembers.invalidate({ ledgerId });
    utils.ledger.getById.invalidate({ ledgerId });
  };
  const inviteMutation = trpc.ledger.inviteMember.useMutation({
    onSuccess: (result: any) => {
      toast.success(`已添加 ${result?.member?.username || username.trim()}`);
      setUsername("");
      setMemberAction(null);
      refresh();
    },
    onError: (error) => toast.error(error.message || "添加失败"),
  });
  const removeMutation = trpc.ledger.removeMember.useMutation({
    onSuccess: () => {
      toast.success("已移除");
      setRemoveTarget(null);
      refresh();
    },
    onError: (error) => toast.error(error.message || "移除失败"),
  });

  const roleMutation = trpc.ledger.setMemberRole.useMutation({
    onSuccess: () => {
      toast.success("角色已更新");
      refresh();
    },
    onError: (error) => toast.error(error.message || "设置失败"),
  });

  const canRemove = (m: Member) => {
    if (!canManage || !user) return false;
    if (ownerUserId !== null && m.userId === ownerUserId) return false;
    if (m.userId === user.id) return false;
    if (iAmFounder) return true;
    return m.role === "member" || m.role === "funder";
  };
  const submitInvite = (nameArg?: string) => {
    const name = (nameArg ?? username).trim();
    if (!name || inviteMutation.isPending) return;
    inviteMutation.mutate({ ledgerId, username: name });
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="sticky top-0 z-20 bg-gradient-to-r from-[#A80000] to-[#d44] px-3 pb-2 pt-[max(env(safe-area-inset-top),10px)]">
        <div className="grid grid-cols-3 gap-1">
          {([["members", "成员管理"], ["roles", "角色设定"], ["permissions", "成员权限"]] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`h-9 rounded-[4px] text-[13px] ${tab === key ? "bg-white font-semibold text-[#A80000]" : "font-medium text-white/85"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "permissions" ? (
        <LedgerPermissionsContent ledgerId={ledgerId} embedded />
      ) : tab === "roles" ? (
        <div className="pb-4">
          <div className="sticky top-[57px] z-10 flex gap-1 border-b border-gray-200 bg-white px-3 py-2">
            {([["create", "创建角色"], ["perms", "角色权限"]] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRoleSub(key)}
                className={`h-8 flex-1 rounded-[4px] text-[13px] ${roleSub === key ? "bg-[#D32F2F] font-medium text-white" : "bg-gray-100 text-gray-600"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {isLoading || rolesQuery.isLoading ? (
            <div className="flex items-center justify-center py-16 text-sm text-gray-500"><Loader2 className="mr-2 h-4 w-4 animate-spin" />加载中</div>
          ) : roleSub === "create" ? (
            <>
              {canManage ? (
                <div className="border-b border-gray-100 bg-white">
                  <RoleCreateForm ledgerId={ledgerId} onCreated={() => undefined} />
                </div>
              ) : (
                <div className="border-b border-gray-100 bg-[#FFF7E6] px-3 py-2 text-xs text-[#9A6B00]">只有创始人和管理员可以创建角色</div>
              )}
              <RoleManageList
                ledgerId={ledgerId}
                roles={customRoles}
                assignments={(rolesQuery.data?.assignments || []) as { userId: number; roleId: number }[]}
                members={members
                  .filter((m) => ownerUserId === null || m.userId !== ownerUserId)
                  .filter((m) => m.role !== "admin" && m.role !== "owner")
                  .map((m) => ({ userId: m.userId, role: m.role, name: m.userName || m.userUsername || String(m.userId) }))}
              />
            </>
          ) : (
            <RolePermissionsList ledgerId={ledgerId} roles={customRoles} />
          )}
        </div>
      ) : (
      <>
      {canManage && adding && (
        <div className="flex items-center gap-2 border-b border-gray-200 bg-white px-3 py-2.5">
          <input
            autoFocus
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && candidates.length > 0) submitInvite(candidates[0].username);
              else if (event.key === "Enter") submitInvite();
            }}
            placeholder="输入用户名添加成员"
            className="h-9 min-w-0 flex-1 rounded-md border border-gray-200 px-3 text-sm outline-none focus:border-[#D32F2F]"
          />
          <button
            type="button"
            onClick={() => submitInvite()}
            disabled={!username.trim() || inviteMutation.isPending}
            className="flex h-9 shrink-0 items-center gap-1 rounded-md bg-[#D32F2F] px-3 text-sm text-white disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            添加
          </button>
        </div>
      )}
      {canManage && adding && searchText.length > 0 && (
        <div className="border-b border-gray-200 bg-white">
          {searching && candidates.length === 0 ? (
            <div className="flex items-center justify-center py-3 text-xs text-gray-400"><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />搜索中</div>
          ) : candidates.length === 0 ? (
            <div className="py-3 text-center text-xs text-gray-400">没有找到匹配的用户</div>
          ) : (
            <ul>
              {candidates.map((u) => (
                <li key={u.id}>
                  <button
                    type="button"
                    disabled={inviteMutation.isPending}
                    onClick={() => submitInvite(u.username)}
                    className="flex w-full items-center gap-3 border-b border-gray-50 px-4 py-2.5 text-left active:bg-gray-50"
                  >
                    <UserAvatar username={u.username} avatar={u.avatar} nickname={u.name} size="sm" style={{ width: 32, height: 32 }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-gray-800">{u.name || u.username}</span>
                      {u.name && <span className="block truncate text-[11px] text-gray-400">{u.username}</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-0.5 text-xs font-medium text-[#D32F2F]"><Plus className="h-3.5 w-3.5" />添加</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {editMode && <div className="border-b border-gray-100 bg-[#FFF7E6] px-3 py-2 text-xs text-[#9A6B00]">点成员头像上的红色减号即可移除，再点一次“移除成员”退出</div>}

      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-sm text-gray-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          加载中
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-x-2 gap-y-4 bg-white px-3 py-4">
          {canManage && (
            <button type="button" onClick={() => setMemberAction((v) => (v === "add" ? null : "add"))} className="flex min-w-0 flex-col items-center" aria-label="添加成员">
              <span className={`flex h-[52px] w-[52px] items-center justify-center rounded-full border-2 bg-[#D32F2F] text-white shadow-sm ${adding ? "border-[#B71C1C] ring-2 ring-[#D32F2F]/30" : "border-white"}`}>
                <Plus className="h-6 w-6" strokeWidth={2.4} />
              </span>
              <span className="mt-1.5 text-[12px] font-medium text-[#D32F2F]">添加</span>
              <span className="h-[14px]" aria-hidden="true" />
            </button>
          )}
          {canManage && (
            <button type="button" onClick={() => setMemberAction((v) => (v === "remove" ? null : "remove"))} className="flex min-w-0 flex-col items-center" aria-label="移除成员">
              <span className={`flex h-[52px] w-[52px] items-center justify-center rounded-full border-2 bg-white text-[#D32F2F] ${editMode ? "border-[#D32F2F] bg-[#FDECEA] ring-2 ring-[#D32F2F]/25" : "border-[#D32F2F]/70"}`}>
                <Minus className="h-6 w-6" strokeWidth={2.4} />
              </span>
              <span className="mt-1.5 text-[12px] font-medium text-[#D32F2F]">移除</span>
              <span className="h-[14px]" aria-hidden="true" />
            </button>
          )}
          {members.map((m) => {
            const isFounder = ownerUserId !== null && m.userId === ownerUserId;
            const isAdmin = !isFounder && (m.role === "owner" || m.role === "admin");
            const removable = editMode && canRemove(m);
            const canSetRole = iAmFounder && !isFounder && user?.id !== m.userId;
            const Tag = canSetRole && !editMode ? "button" : "div";
            const tagProps = canSetRole && !editMode ? { type: "button" as const, onClick: () => setRoleTarget(m), "aria-label": `设置 ${m.userName} 的角色` } : {};
            return (
              <div key={m.id} className="flex min-w-0 flex-col items-center">
                <button
                  type="button"
                  className="relative"
                  disabled={!removable}
                  onClick={() => removable && setRemoveTarget(m)}
                  aria-label={removable ? `移除 ${m.userName}` : m.userName}
                >
                  <UserAvatar username={m.userName} avatar={m.userAvatar} size="lg" style={{ width: 52, height: 52, fontSize: 18 }} />
                  {removable && (
                    <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#D32F2F] text-white">
                      <Minus className="h-3 w-3" />
                    </span>
                  )}
                </button>
                <span className="mt-1.5 w-full truncate text-center text-[12px] font-medium leading-[16px] text-gray-800">{m.userNickname || "\u00a0"}</span>
                <span className="w-full truncate text-center text-[10px] leading-[14px] text-gray-400">{m.userUsername || "\u00a0"}</span>
                {isFounder ? (
                  <span className="mt-0.5 rounded-[4px] border border-[#B8860B] bg-[#FFF7E6] px-1 py-[1px] text-[10px] leading-none text-[#9A6B00]">创始人</span>
                ) : isAdmin ? (
                  <Tag {...tagProps} className={`mt-0.5 rounded-[4px] border border-[#D32F2F] bg-[#FDECEA] px-1 py-[1px] text-[10px] leading-none text-[#D32F2F] ${canSetRole && !editMode ? "underline decoration-dotted underline-offset-2" : ""}`}>管理员</Tag>
                ) : roleNameByUser.get(m.userId) ? (
                  <Tag {...tagProps} className={`mt-0.5 max-w-full truncate rounded-[4px] border border-[#B8860B]/60 bg-[#FFF7E6] px-1 py-[1px] text-[10px] leading-none text-[#9A6B00] ${canSetRole && !editMode ? "underline decoration-dotted underline-offset-2" : ""}`}>{roleNameByUser.get(m.userId)}</Tag>
                ) : (
                  <Tag {...tagProps} className={`mt-0.5 rounded-[4px] border border-gray-300 bg-gray-50 px-1 py-[1px] text-[10px] leading-none text-gray-500 ${canSetRole && !editMode ? "underline decoration-dotted underline-offset-2" : ""}`}>{m.role === "funder" ? "资金方" : "会员"}</Tag>
                )}
              </div>
            );
          })}
        </div>
      )}

      </>
      )}

      {roleTarget && (
        <div className="fixed inset-0 z-30 flex items-end bg-black/45" onClick={() => setRoleTarget(null)}>
          <div className="w-full rounded-t-lg bg-white pb-[max(env(safe-area-inset-bottom),8px)]" onClick={(event) => event.stopPropagation()}>
            <div className="border-b border-gray-100 px-4 py-3 text-center text-sm font-medium text-gray-800">设置 {roleTarget.userName} 的角色</div>
            {([["member", "普通成员"], ["admin", "管理员"]] as const).map(([role, label]) => {
              const active = role === "admin" ? roleTarget.role === "admin" || roleTarget.role === "owner" : roleTarget.role !== "admin" && roleTarget.role !== "owner";
              return (
                <button
                  key={role}
                  type="button"
                  disabled={roleMutation.isPending}
                  onClick={() => roleMutation.mutate({ ledgerId, targetUserId: roleTarget.userId, role: role === "admin" ? "admin" : "member" }, { onSuccess: () => setRoleTarget(null) })}
                  className="flex h-12 w-full items-center justify-center border-b border-gray-100 text-sm"
                >
                  <span className={active ? "font-semibold text-[#D32F2F]" : "text-gray-700"}>{label}</span>
                  {active && <span className="ml-1.5 text-xs text-[#D32F2F]">当前</span>}
                </button>
              );
            })}
            <button type="button" className="h-12 w-full text-sm text-gray-600" onClick={() => setRoleTarget(null)}>取消</button>
          </div>
        </div>
      )}

      {removeTarget && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/45 px-8" onClick={() => setRemoveTarget(null)}>
          <div className="w-full max-w-xs overflow-hidden rounded-lg bg-white" onClick={(event) => event.stopPropagation()}>
            <div className="px-4 pb-3 pt-5 text-center text-sm text-gray-800">
              确定移除 <span className="font-semibold">{removeTarget.userName}</span> 吗？移除后 TA 将无法查看该账本。
            </div>
            <div className="grid grid-cols-2 border-t border-gray-100">
              <button type="button" className="h-11 text-sm text-gray-600" onClick={() => setRemoveTarget(null)}>
                取消
              </button>
              <button
                type="button"
                className="h-11 border-l border-gray-100 text-sm font-medium text-[#D32F2F] disabled:opacity-60"
                disabled={removeMutation.isPending}
                onClick={() => removeMutation.mutate({ ledgerId, userId: removeTarget.userId })}
              >
                移除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
