import { useEffect, useState } from "react";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

export type RolePermissions = {
  view: "all" | "own" | "none";
  add: "all" | "own" | "none";
  edit: "all" | "own" | "none";
  delete: "all" | "own" | "none";
  backup: "allow" | "none";
  approval: "required" | "none";
};
export type CustomRole = { id: number; name: string; permissions: RolePermissions };

const DEFAULTS: RolePermissions = { view: "own", add: "own", edit: "own", delete: "none", backup: "none", approval: "none" };
type PermKey = keyof RolePermissions;
const PERMISSION_ROWS: { key: PermKey; label: string; hint?: string; options: [string, string][] }[] = [
  { key: "view", label: "查看账目", options: [["all", "全部"], ["own", "仅自己"], ["none", "不允许"]] },
  { key: "add", label: "添加账目", options: [["all", "全部"], ["own", "仅自己"], ["none", "不允许"]] },
  { key: "edit", label: "修改账目", options: [["all", "全部"], ["own", "仅自己"], ["none", "不允许"]] },
  { key: "delete", label: "删除账目", options: [["all", "全部"], ["own", "仅自己"], ["none", "不允许"]] },
  { key: "backup", label: "备份账本", options: [["allow", "允许"], ["none", "不允许"]] },
  { key: "approval", label: "记账需审批", hint: "开启后，该角色成员提交的账目需其他成员审批后入账", options: [["required", "需要"], ["none", "不需要"]] },
];

function Segmented({ value, options, onChange }: { value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className={`grid gap-0.5 rounded-[4px] bg-gray-100 p-0.5`} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          className={`h-7 rounded-[4px] px-1.5 text-xs ${value === key ? "bg-white font-medium text-[#A80000] shadow-sm" : "text-gray-500"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function RoleCard({ ledgerId, role, onDeleted }: { ledgerId: number; role: CustomRole; onDeleted: () => void }) {
  const utils = trpc.useUtils();
  const [name, setName] = useState(role.name);
  const [permissions, setPermissions] = useState<RolePermissions>(role.permissions || DEFAULTS);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => setName(role.name), [role.name]);
  useEffect(() => setPermissions(role.permissions || DEFAULTS), [role.id, role.permissions]);
  const dirty = name.trim() !== role.name || JSON.stringify(permissions) !== JSON.stringify(role.permissions);
  const saveMutation = trpc.ledger.saveCustomRole.useMutation({
    onSuccess: () => {
      toast.success("角色已保存，已分配该角色的成员权限同步更新");
      utils.ledger.listCustomRoles.invalidate({ ledgerId });
      utils.ledger.getMemberPermissions.invalidate({ ledgerId });
    },
    onError: (e) => toast.error(e.message || "保存失败"),
  });
  const deleteMutation = trpc.ledger.deleteCustomRole.useMutation({
    onSuccess: () => {
      toast.success("角色已删除");
      utils.ledger.listCustomRoles.invalidate({ ledgerId });
      onDeleted();
    },
    onError: (e) => toast.error(e.message || "删除失败"),
  });
  return (
    <div className="mx-3 mt-3 rounded-[4px] border border-gray-200 bg-white">
      <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2.5">
        <span className="shrink-0 text-xs text-gray-500">角色名称</span>
        <input
          value={name}
          maxLength={30}
          onChange={(e) => setName(e.target.value)}
          className="h-8 min-w-0 flex-1 rounded-[4px] border border-gray-200 px-2 text-sm outline-none focus:border-[#D32F2F]"
        />
        {confirmDelete ? (
          <span className="flex shrink-0 gap-1">
            <button type="button" className="h-8 rounded-[4px] bg-[#D32F2F] px-2 text-xs text-white disabled:opacity-60" disabled={deleteMutation.isPending} onClick={() => deleteMutation.mutate({ ledgerId, roleId: role.id })}>
              确认删除
            </button>
            <button type="button" className="h-8 rounded-[4px] border border-gray-200 px-2 text-xs text-gray-600" onClick={() => setConfirmDelete(false)}>
              取消
            </button>
          </span>
        ) : (
          <button type="button" aria-label="删除角色" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] text-gray-400 active:bg-gray-100" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="divide-y divide-gray-50">
        {PERMISSION_ROWS.map((row) => (
          <div key={row.key} className="grid grid-cols-[72px_1fr] items-center gap-2 px-3 py-2">
            <span className="text-xs text-gray-600">{row.label}</span>
            <div className="min-w-0">
              <Segmented value={permissions[row.key]} options={row.options} onChange={(v) => setPermissions((p) => ({ ...p, [row.key]: v }))} />
              {row.hint && <p className="mt-1 text-[10px] leading-[14px] text-gray-400">{row.hint}</p>}
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-end px-3 pb-3">
        <button
          type="button"
          disabled={!dirty || saveMutation.isPending || !name.trim()}
          onClick={() => saveMutation.mutate({ ledgerId, roleId: role.id, name: name.trim(), permissions })}
          className="h-8 rounded-[4px] bg-[#D32F2F] px-4 text-xs text-white disabled:opacity-50"
        >
          {saveMutation.isPending ? "保存中" : "保存"}
        </button>
      </div>
    </div>
  );
}

/** 创建角色：输入名称后在“角色设定”中即出现该角色，可再点“角色权限”设定权限。 */
export function RoleCreateForm({ ledgerId, onCreated }: { ledgerId: number; onCreated: () => void }) {
  const utils = trpc.useUtils();
  const [newName, setNewName] = useState("");
  const createMutation = trpc.ledger.saveCustomRole.useMutation({
    onSuccess: () => {
      toast.success("角色已创建");
      setNewName("");
      onCreated();
      utils.ledger.listCustomRoles.invalidate({ ledgerId });
    },
    onError: (e) => toast.error(e.message || "创建失败"),
  });
  return (
    <div className="flex items-center gap-2 border-b border-gray-100 bg-white px-3 py-2">
      <input
        autoFocus
        value={newName}
        maxLength={30}
        onChange={(e) => setNewName(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && newName.trim() && createMutation.mutate({ ledgerId, name: newName.trim(), permissions: DEFAULTS })}
        placeholder="输入角色名称，如：记账员、审核员"
        className="h-9 min-w-0 flex-1 rounded-[4px] border border-gray-200 px-3 text-sm outline-none focus:border-[#D32F2F]"
      />
      <button
        type="button"
        disabled={!newName.trim() || createMutation.isPending}
        className="h-9 shrink-0 rounded-[4px] bg-[#D32F2F] px-3 text-sm text-white disabled:opacity-50"
        onClick={() => createMutation.mutate({ ledgerId, name: newName.trim(), permissions: DEFAULTS })}
      >
        {createMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "创建"}
      </button>
    </div>
  );
}

/** 角色权限：逐个设定已创建角色的权限，已分配的成员同步生效。 */
export function RolePermissionsList({ ledgerId, roles }: { ledgerId: number; roles: CustomRole[] }) {
  return (
    <div className="pb-4">
      {roles.length === 0 ? (
        <div className="py-8 text-center text-xs text-gray-400">还没有自定义角色，先点“创建角色”</div>
      ) : (
        roles.map((role) => <RoleCard key={role.id} ledgerId={ledgerId} role={role} onDeleted={() => undefined} />)
      )}
      <p className="px-4 pt-3 text-xs leading-5 text-gray-400">修改角色权限后，已分配该角色的成员会同步更新。创始人和管理员不受自定义角色限制。</p>
    </div>
  );
}

type AssignableMember = { userId: number; name: string; role: string };

function RoleManageCard({ ledgerId, role, members, assignments }: { ledgerId: number; role: CustomRole; members: AssignableMember[]; assignments: { userId: number; roleId: number }[] }) {
  const utils = trpc.useUtils();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const invalidate = () => {
    utils.ledger.listCustomRoles.invalidate({ ledgerId });
    utils.ledger.getMemberPermissions.invalidate({ ledgerId });
  };
  const assignMutation = trpc.ledger.assignCustomRole.useMutation({
    onSuccess: () => { toast.success("角色已分配"); invalidate(); },
    onError: (e) => toast.error(e.message || "分配失败"),
  });
  const deleteMutation = trpc.ledger.deleteCustomRole.useMutation({
    onSuccess: () => { toast.success("角色已删除"); invalidate(); },
    onError: (e) => toast.error(e.message || "删除失败"),
  });
  const roleIdOf = new Map(assignments.map((a) => [Number(a.userId), Number(a.roleId)]));
  const assigned = members.filter((m) => roleIdOf.get(m.userId) === role.id);
  const available = members.filter((m) => roleIdOf.get(m.userId) !== role.id);
  return (
    <div className="mx-3 mt-3 rounded-[4px] border border-gray-200 bg-white">
      <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2.5">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-800">{role.name}</span>
        <span className="shrink-0 text-xs text-gray-400">{assigned.length} 人</span>
        {confirmDelete ? (
          <span className="flex shrink-0 gap-1">
            <button type="button" className="h-7 rounded-[4px] bg-[#D32F2F] px-2 text-xs text-white disabled:opacity-60" disabled={deleteMutation.isPending} onClick={() => deleteMutation.mutate({ ledgerId, roleId: role.id })}>确认删除</button>
            <button type="button" className="h-7 rounded-[4px] border border-gray-200 px-2 text-xs text-gray-600" onClick={() => setConfirmDelete(false)}>取消</button>
          </span>
        ) : (
          <button type="button" aria-label="删除角色" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] text-gray-400 active:bg-gray-100" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 px-3 py-2.5">
        {assigned.length === 0 && <span className="text-xs text-gray-400">还没有成员</span>}
        {assigned.map((m) => (
          <span key={m.userId} className="inline-flex h-7 max-w-full items-center gap-1 rounded-[4px] border border-[#B8860B]/60 bg-[#FFF7E6] pl-2 pr-1 text-xs text-[#9A6B00]">
            <span className="max-w-[120px] truncate">{m.name}</span>
            <button type="button" aria-label={`移除 ${m.name}`} disabled={assignMutation.isPending} className="flex h-5 w-5 items-center justify-center rounded-[4px] active:bg-black/5" onClick={() => assignMutation.mutate({ ledgerId, targetUserId: m.userId, roleId: null })}>
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
        {available.length > 0 && (
          <select
            aria-label={`为 ${role.name} 添加成员`}
            disabled={assignMutation.isPending}
            value=""
            onChange={(e) => e.target.value && assignMutation.mutate({ ledgerId, targetUserId: Number(e.target.value), roleId: role.id })}
            className="h-7 max-w-[120px] rounded-[4px] border border-gray-200 bg-white px-1 text-xs text-[#D32F2F]"
          >
            <option value="">+ 添加成员</option>
            {available.map((m) => (
              <option key={m.userId} value={m.userId}>{m.name}</option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}

/** 创建角色：创建后在同一页给角色分配成员。 */
export function RoleManageList({ ledgerId, roles, members, assignments }: { ledgerId: number; roles: CustomRole[]; members: AssignableMember[]; assignments: { userId: number; roleId: number }[] }) {
  return (
    <div className="pb-4">
      {roles.length === 0 ? (
        <div className="py-10 text-center text-xs text-gray-400">还没有自定义角色，在上方输入名称创建</div>
      ) : (
        roles.map((role) => <RoleManageCard key={role.id} ledgerId={ledgerId} role={role} members={members} assignments={assignments} />)
      )}
    </div>
  );
}
