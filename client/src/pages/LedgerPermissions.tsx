import { useMemo, useState } from "react";
import { useLocation, useParams } from "wouter";
import { ArrowLeft } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { UserAvatar } from "@/components/UserAvatar";

type Permission = "all" | "own" | "none";
type BackupPermission = "allow" | "none";
type ApprovalChoice = "follow" | "required" | "none";

interface MemberPermission {
  id: number;
  userId: number;
  userName: string;
  userAvatar: string;
  role: "owner" | "admin" | "member" | "funder";
  permissionView: Permission;
  permissionAdd: Permission;
  permissionEdit: Permission;
  permissionDelete: Permission;
  permissionBackup: BackupPermission;
}

interface PermissionMenuState {
  show: boolean;
  memberId: number | 'default' | null;
  permissionType: "view" | "add" | "edit" | "delete" | "backup" | "approval" | null;
  position: { top: number; left: number; showAbove: boolean };
}

export function LedgerPermissionsContent({ ledgerId, embedded = false }: { ledgerId: number; embedded?: boolean }) {
  const [, setLocation] = useLocation();

  // 权限菜单状态
  const [permissionMenu, setPermissionMenu] = useState<PermissionMenuState>({
    show: false,
    memberId: null,
    permissionType: null,
    position: { top: 0, left: 0, showAbove: false },
  });

  // 获取账本成员权限列表
  const { data, refetch } = trpc.ledger.getMemberPermissions.useQuery({
    ledgerId,
  });
  
  const rolesQuery = trpc.ledger.listCustomRoles.useQuery({ ledgerId }, { staleTime: 10_000 });
  const approvalByUser = (rolesQuery.data?.approvalByUser || {}) as Record<number, { override: "required" | "none" | null; effective: "required" | "none" }>;
  const setApprovalMutation = trpc.ledger.setMemberApprovalOverride.useMutation({
    onSuccess: () => {
      refetch();
      rolesQuery.refetch();
      setPermissionMenu({ show: false, memberId: null, permissionType: null, position: { top: 0, left: 0 } });
    },
    onError: (error) => toast.error(error.message || "设置失败"),
  });
  const ownerUserId = data?.ownerUserId ?? null;
  // 排序：创始人 → 管理员（owner/admin 且非创始人）→ 其他成员；同级保持原顺序。
  const members = useMemo(() => {
    const rank = (m: MemberPermission) =>
      ownerUserId !== null && m.userId === ownerUserId ? 0 : m.role === "owner" || m.role === "admin" ? 1 : 2;
    return [...(data?.members || [])].sort((a, b) => rank(a as MemberPermission) - rank(b as MemberPermission));
  }, [data?.members, ownerUserId]);
  const isAdminMember = (m: MemberPermission) => ownerUserId !== null && m.userId !== ownerUserId && (m.role === "owner" || m.role === "admin");
  const defaultPermissions = data?.defaultPermissions || {
    view: 'own' as Permission,
    add: 'own' as Permission,
    edit: 'own' as Permission,
    delete: 'own' as Permission,
    backup: 'allow' as BackupPermission,
  };
  const isOwner = data?.isOwner || false;

  // 更新成员权限
  const updatePermissionMutation = trpc.ledger.updateMemberPermission.useMutation({
    onSuccess: () => {
      refetch();
      setPermissionMenu({ show: false, memberId: null, permissionType: null, position: { top: 0, left: 0 } });
    },
    onError: (error) => {
      toast.error(error.message || "更新权限失败");
    },
  });
  
  // 更新默认成员权限
  const updateDefaultPermissionMutation = trpc.ledger.updateDefaultPermission.useMutation({
    onSuccess: () => {
      refetch();
      setPermissionMenu({ show: false, memberId: null, permissionType: null, position: { top: 0, left: 0 } });
    },
    onError: (error) => {
      toast.error(error.message || "更新默认权限失败");
    },
  });

  // 显示权限选择菜单
  const showPermissionMenu = (
    event: React.MouseEvent,
    memberId: number | 'default',
    permissionType: "view" | "add" | "edit" | "delete" | "backup" | "approval"
  ) => {
    const rect = event.currentTarget.getBoundingClientRect();
    // 菜单高度估算：备份权限2项约96px，其他权限3项约144px
    const menuHeight = permissionType === 'backup' ? 96 : permissionType === 'approval' ? 144 : 144;
    const viewportHeight = window.innerHeight;
    const spaceBelow = viewportHeight - rect.bottom;
    // 如果下方空间不足，则向上弹出（全部使用 viewport 坐标，配合 fixed 定位）
    const showAbove = spaceBelow < menuHeight + 16;
    setPermissionMenu({
      show: true,
      memberId,
      permissionType,
      position: {
        top: showAbove ? rect.top - menuHeight - 4 : rect.bottom + 4,
        left: rect.left + rect.width / 2,
        showAbove,
      },
    });
  };

  // 选择权限
  const selectPermission = (permission: Permission | BackupPermission | ApprovalChoice) => {
    if (permissionMenu.permissionType === "approval") {
      if (permissionMenu.memberId && permissionMenu.memberId !== 'default') {
        setApprovalMutation.mutate({ ledgerId, targetUserId: permissionMenu.memberId, approval: permission as "required" | "none" });
      }
      return;
    }
    if (permissionMenu.memberId && permissionMenu.permissionType) {
      if (permissionMenu.memberId === 'default') {
        // 更新默认权限
        updateDefaultPermissionMutation.mutate({
          ledgerId,
          permissionType: permissionMenu.permissionType,
          permissionValue: permission as any,
        });
      } else {
        // 更新成员权限
        updatePermissionMutation.mutate({
          ledgerId,
          memberId: permissionMenu.memberId,
          permissionType: permissionMenu.permissionType,
          permissionValue: permission as any,
        });
      }
    }
  };

  // 获取权限显示文本
  const getPermissionText = (permission: Permission) => {
    switch (permission) {
      case "all":
        return "全部";
      case "own":
        return "仅自己";
      case "none":
        return "不允许";
      default:
        return "全部";
    }
  };
  
  // 获取备份权限显示文本
  const getBackupPermissionText = (permission: BackupPermission) => {
    switch (permission) {
      case "allow":
        return "允许";
      case "none":
        return "不允许";
      default:
        return "允许";
    }
  };

  // 获取权限按钮样式
  const getPermissionButtonClass = (permission: Permission) => {
    switch (permission) {
      case "all":
        return "text-[#4CAF50] font-medium text-[13px]";
      case "own":
        return "text-[#CBA471] font-medium text-[13px]";
      case "none":
        return "text-[#D32F2F] font-medium text-[13px]";
      default:
        return "text-[#4CAF50] font-medium text-[13px]";
    }
  };
  
  // 获取备份权限按钮样式
  const getBackupPermissionButtonClass = (permission: BackupPermission) => {
    switch (permission) {
      case "allow":
        return "text-[#4CAF50] font-medium text-[13px]";
      case "none":
        return "text-[#D32F2F] font-medium text-[13px]";
      default:
        return "text-[#4CAF50] font-medium text-[13px]";
    }
  };

  const renderApprovalChoice = (userId: number) => {
    const required = (approvalByUser[userId]?.effective ?? "none") === "required";
    return required
      ? <span className="text-[13px] font-medium text-[#D32F2F]">需要</span>
      : <span className="text-[13px] font-medium text-[#4CAF50]">不需要</span>;
  };

  return (
    <div className={embedded ? "bg-gray-50" : "min-h-screen bg-gray-50"}>
      {/* 顶部导航（嵌入到成员页的标签页时不显示） */}
      {!embedded && (
      <div className="bg-gradient-to-r from-[#A80000] to-[#d44] text-white p-3 flex items-center">
        <button onClick={() => setLocation(`/ledger/${ledgerId}/settings`)}>
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="flex-1 text-center text-base font-semibold pr-5">
          成员权限
        </h1>
      </div>
      )}

      {/* 权限表格：左侧成员列冻结，右侧权限列单独横向滚动 */}
      <div className="bg-white">
        <div className="flex">
          <div className="w-[92px] shrink-0 border-r border-gray-200 bg-white">
            <div className="flex h-11 items-center justify-center border-b border-gray-200 text-[13px] font-medium text-gray-700">成员</div>
            {members.map((member) => (
              <div key={member.id} className="flex h-12 items-center gap-1.5 border-b border-gray-100 px-1.5">
                <span className="relative shrink-0">
                  <UserAvatar username={member.userName} avatar={member.userAvatar} size="sm" style={{ width: 28, height: 28, fontSize: 12 }} />
                  {(member.role === "owner" || isAdminMember(member as MemberPermission)) && (
                    <span className={`absolute -bottom-1 -right-1 flex h-[14px] min-w-[14px] items-center justify-center rounded-[3px] border border-white px-0.5 text-[9px] font-medium leading-none text-white ${member.role === "owner" ? "bg-[#B8860B]" : "bg-[#D32F2F]"}`}>
                      {member.role === "owner" ? "创" : "管"}
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate whitespace-nowrap text-xs text-gray-700">{member.userName}</span>
              </div>
            ))}
            {isOwner && (
              <div className="flex h-12 items-center justify-center border-b border-gray-100 bg-gray-50 text-[13px] text-gray-500">新加入</div>
            )}
          </div>
          <div className="min-w-0 flex-1 overflow-x-auto overscroll-x-contain">
            <div className="min-w-[408px]">
              <div className="grid h-11 grid-cols-6 border-b border-gray-200 text-[12px] font-medium text-gray-700">
                {["查看账目", "添加账目", "修改账目", "删除账目", "备份账本", "记账审批"].map((label) => (
                  <div key={label} className="flex items-center justify-center whitespace-nowrap border-l border-gray-200">{label}</div>
                ))}
              </div>
              {members.map((member) => {
                const isFounderRow = member.role === "owner";
                const canEdit = isOwner && !isFounderRow;
                const cell = (type: "view" | "add" | "edit" | "delete", value: Permission, text = getPermissionText(value)) =>
                  isFounderRow ? (
                    <span className={getPermissionButtonClass("all")}>全部</span>
                  ) : canEdit ? (
                    <button onClick={(e) => showPermissionMenu(e, member.id, type)} className={getPermissionButtonClass(value)} disabled={updatePermissionMutation.isPending}>{text}</button>
                  ) : (
                    <span className={getPermissionButtonClass(value)}>{text}</span>
                  );
                return (
                  <div key={member.id} className="grid h-12 grid-cols-6 border-b border-gray-100">
                    <div className="flex items-center justify-center border-l border-gray-100">{cell("view", member.permissionView)}</div>
                    <div className="flex items-center justify-center border-l border-gray-100">{cell("add", member.permissionAdd)}</div>
                    <div className="flex items-center justify-center border-l border-gray-100">{cell("edit", member.permissionEdit)}</div>
                    <div className="flex items-center justify-center border-l border-gray-100">{cell("delete", member.permissionDelete)}</div>
                    <div className="flex items-center justify-center border-l border-gray-100">
                      {isFounderRow ? (
                        <span className={getBackupPermissionButtonClass("allow")}>允许</span>
                      ) : canEdit ? (
                        <button onClick={(e) => showPermissionMenu(e, member.id, "backup")} className={getBackupPermissionButtonClass(member.permissionBackup)} disabled={updatePermissionMutation.isPending}>{getBackupPermissionText(member.permissionBackup)}</button>
                      ) : (
                        <span className={getBackupPermissionButtonClass(member.permissionBackup)}>{getBackupPermissionText(member.permissionBackup)}</span>
                      )}
                    </div>
                    <div className="flex items-center justify-center border-l border-gray-100">
                      {isFounderRow || member.role === "admin" || member.role === "funder" ? (
                        <span className="text-[13px] text-gray-400">不需要</span>
                      ) : isOwner ? (
                        <button onClick={(e) => showPermissionMenu(e, member.id, "approval")} disabled={setApprovalMutation.isPending}>{renderApprovalChoice(member.userId)}</button>
                      ) : (
                        renderApprovalChoice(member.userId)
                      )}
                    </div>
                  </div>
                );
              })}
              {isOwner && (
                <div className="grid h-12 grid-cols-6 border-b border-gray-100 bg-gray-50">
                  {(["view", "add", "edit", "delete", "backup"] as const).map((type) => (
                    <div key={type} className="flex items-center justify-center border-l border-gray-100">
                      <button
                        onClick={(e) => showPermissionMenu(e, 'default', type)}
                        className={type === 'backup' ? getBackupPermissionButtonClass(defaultPermissions.backup) : getPermissionButtonClass(defaultPermissions[type])}
                        disabled={updateDefaultPermissionMutation.isPending}
                      >
                        {type === 'backup' ? getBackupPermissionText(defaultPermissions.backup) : getPermissionText(defaultPermissions[type])}
                      </button>
                    </div>
                  ))}
                  <div className="flex items-center justify-center border-l border-gray-100 text-[13px] text-gray-400">不需要</div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 说明文字 */}
      <div className="p-4 text-xs text-gray-500">
        <p className="mb-2">
          <span className="text-[#4CAF50] font-medium">全部</span>：可以查看/操作账本中的所有账目
        </p>
        <p>
          <span className="text-[#CBA471] font-medium">仅自己</span>：只能查看/操作自己添加的账目
        </p>
        <p className="mt-2">
          <span className="text-[#D32F2F] font-medium">需要</span>：该成员提交的账目要等其他成员审批通过才计入账本
        </p>
      </div>

      {/* 权限选择菜单 */}
      {permissionMenu.show && (
        <>
          {/* 遮罩层 */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setPermissionMenu({ show: false, memberId: null, permissionType: null, position: { top: 0, left: 0, showAbove: false } })}
          />
          
          {/* 菜单 */}
          <div
            className="fixed z-50 bg-white rounded-lg shadow-lg border border-gray-200 overflow-hidden"
            style={{
              top: `${permissionMenu.position.top}px`,
              left: `${Math.min(Math.max(permissionMenu.position.left, 60), window.innerWidth - 60)}px`,
              transform: "translateX(-50%)",
              minWidth: "100px",
            }}
          >
            {permissionMenu.permissionType === 'approval' ? (
              <>
                <button onClick={() => selectPermission("required")} className="w-full px-4 py-3 text-sm text-[#D32F2F] font-medium text-center border-b border-gray-100 active:bg-gray-50">需要审批</button>
                <button onClick={() => selectPermission("none")} className="w-full px-4 py-3 text-sm text-[#4CAF50] font-medium text-center border-b border-gray-100 last:border-b-0 active:bg-gray-50">不需要</button>
              </>
            ) : permissionMenu.permissionType === 'backup' ? (
              // 备份权限菜单：只有允许/不允许
              <>
                <button
                  onClick={() => selectPermission("allow")}
                  className="w-full px-4 py-3 text-sm text-[#4CAF50] font-medium text-center border-b border-gray-100 last:border-b-0 active:bg-gray-50"
                >
                  允许
                </button>
                <button
                  onClick={() => selectPermission("none")}
                  className="w-full px-4 py-3 text-sm text-[#D32F2F] font-medium text-center border-b border-gray-100 last:border-b-0 active:bg-gray-50"
                >
                  不允许
                </button>
              </>
            ) : (
              // 其他权限菜单：全部/仅自己/不允许
              <>
                <button
                  onClick={() => selectPermission("all")}
                  className="w-full px-4 py-3 text-sm text-[#4CAF50] font-medium text-center border-b border-gray-100 last:border-b-0 active:bg-gray-50"
                >
                  全部
                </button>
                <button
                  onClick={() => selectPermission("own")}
                  className="w-full px-4 py-3 text-sm text-[#CBA471] font-medium text-center border-b border-gray-100 last:border-b-0 active:bg-gray-50"
                >
                  仅自己
                </button>
                <button
                  onClick={() => selectPermission("none")}
                  className="w-full px-4 py-3 text-sm text-[#D32F2F] font-medium text-center border-b border-gray-100 last:border-b-0 active:bg-gray-50"
                >
                  不允许
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default function LedgerPermissions() {
  const { id } = useParams<{ id: string }>();
  return <LedgerPermissionsContent ledgerId={parseInt(id || "0")} />;
}
