import { TRPCError } from '@trpc/server';
import { getDbConnection } from './db';

export type RolePermissions = {
  view: 'all' | 'own' | 'none';
  add: 'all' | 'own' | 'none';
  edit: 'all' | 'own' | 'none';
  delete: 'all' | 'own' | 'none';
  backup: 'allow' | 'none';
  /** 提交账目是否需要审批；写入 ledger_approval_rules（recorderId=本人） */
  approval: 'required' | 'none';
};
export type ApprovalValue = 'required' | 'none';
export type CustomRole = { id: number; name: string; permissions: RolePermissions };

const TRIPLE = ['all', 'own', 'none'] as const;
export const DEFAULT_ROLE_PERMISSIONS: RolePermissions = { view: 'own', add: 'own', edit: 'own', delete: 'none', backup: 'none', approval: 'none' };

export function normalizeRolePermissions(input: unknown): RolePermissions {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const triple = (v: unknown, fallback: RolePermissions['view']) => (TRIPLE.includes(v as any) ? (v as RolePermissions['view']) : fallback);
  return {
    view: triple(raw.view, DEFAULT_ROLE_PERMISSIONS.view),
    add: triple(raw.add, DEFAULT_ROLE_PERMISSIONS.add),
    edit: triple(raw.edit, DEFAULT_ROLE_PERMISSIONS.edit),
    delete: triple(raw.delete, DEFAULT_ROLE_PERMISSIONS.delete),
    backup: raw.backup === 'allow' || raw.backup === 'none' ? raw.backup : DEFAULT_ROLE_PERMISSIONS.backup,
    approval: raw.approval === 'required' || raw.approval === 'none' ? raw.approval : DEFAULT_ROLE_PERMISSIONS.approval,
  };
}

let tablePromise: Promise<void> | undefined;
function ensureTables() {
  if (!tablePromise) {
    tablePromise = (async () => {
      const conn = await getDbConnection();
      if (!conn) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: '角色服务暂不可用' });
      await conn.execute(`CREATE TABLE IF NOT EXISTS ledger_custom_roles (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        ledger_id INT NOT NULL,
        name VARCHAR(30) NOT NULL,
        permissions_json JSON NOT NULL,
        created_by INT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY ledger_role_name (ledger_id, name)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await conn.execute(`CREATE TABLE IF NOT EXISTS ledger_member_custom_roles (
        ledger_id INT NOT NULL,
        user_id INT NOT NULL,
        role_id INT NOT NULL,
        PRIMARY KEY (ledger_id, user_id),
        KEY role_idx (role_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await conn.execute(`CREATE TABLE IF NOT EXISTS ledger_member_perm_overrides (
        ledger_id INT NOT NULL,
        user_id INT NOT NULL,
        approval VARCHAR(10) NULL,
        updated_by INT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (ledger_id, user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    })().catch(error => { tablePromise = undefined; throw error; });
  }
  return tablePromise;
}

async function getAccess(ledgerId: number, userId: number) {
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: '账本服务暂不可用' });
  const [ledgerRows] = await conn.execute('SELECT id FROM ledgers WHERE id=? LIMIT 1', [ledgerId]);
  if (!(ledgerRows as unknown[])[0]) throw new TRPCError({ code: 'NOT_FOUND', message: '账本不存在' });
  const [rows] = await conn.execute('SELECT role, permission_view AS permissionView FROM ledger_members WHERE ledgerId=? AND userId=? LIMIT 1', [ledgerId, userId]);
  const membership = (rows as { role: string; permissionView: string }[])[0];
  if (!membership) throw new TRPCError({ code: 'FORBIDDEN', message: '您不是该账本的成员' });
  const canManage = membership.permissionView !== 'none' && (membership.role === 'owner' || membership.role === 'admin');
  return { conn, canManage };
}

function parsePermissions(value: unknown): RolePermissions {
  if (typeof value === 'string') { try { return normalizeRolePermissions(JSON.parse(value)); } catch { return { ...DEFAULT_ROLE_PERMISSIONS }; } }
  return normalizeRolePermissions(value);
}

async function applyRoleToMember(conn: any, ledgerId: number, userId: number, permissions: RolePermissions) {
  await conn.execute(
    'UPDATE ledger_members SET permission_view=?, permission_add=?, permission_edit=?, permission_delete=?, permission_backup=? WHERE ledgerId=? AND userId=? AND role NOT IN (\'owner\')',
    [permissions.view, permissions.add, permissions.edit, permissions.delete, permissions.backup, ledgerId, userId],
  );
}

/** 审批开关落到 ledger_approval_rules（记账人专属规则，审批人为全部成员）。 */
export async function syncApprovalRule(conn: any, ledgerId: number, userId: number, approval: ApprovalValue, createdBy: number) {
  const [rows] = await conn.execute('SELECT id FROM ledger_approval_rules WHERE ledgerId=? AND recorderId=? LIMIT 1', [ledgerId, userId]);
  const existing = (rows as { id: number }[])[0];
  if (approval === 'required') {
    if (existing) {
      await conn.execute('UPDATE ledger_approval_rules SET isEnabled=1, approverType=\'all\', approverIds=NULL WHERE id=?', [existing.id]);
    } else {
      await conn.execute("INSERT INTO ledger_approval_rules (ledgerId, recorderId, approverType, approverIds, isEnabled, createdBy) VALUES (?,?, 'all', NULL, 1, ?)", [ledgerId, userId, createdBy]);
    }
  } else if (existing) {
    await conn.execute('UPDATE ledger_approval_rules SET isEnabled=0 WHERE id=?', [existing.id]);
  }
}

async function getOverride(conn: any, ledgerId: number, userId: number): Promise<ApprovalValue | null> {
  const [rows] = await conn.execute('SELECT approval FROM ledger_member_perm_overrides WHERE ledger_id=? AND user_id=? LIMIT 1', [ledgerId, userId]);
  const v = (rows as { approval: string | null }[])[0]?.approval;
  return v === 'required' || v === 'none' ? v : null;
}

export async function listCustomRoles(input: { ledgerId: number; userId: number }) {
  const access = await getAccess(input.ledgerId, input.userId);
  await ensureTables();
  const [roleRows] = await access.conn.execute('SELECT id, name, permissions_json FROM ledger_custom_roles WHERE ledger_id=? ORDER BY id ASC', [input.ledgerId]);
  const [assignRows] = await access.conn.execute('SELECT user_id AS userId, role_id AS roleId FROM ledger_member_custom_roles WHERE ledger_id=?', [input.ledgerId]);
  const roles = (roleRows as { id: number; name: string; permissions_json: unknown }[]).map(r => ({ id: Number(r.id), name: r.name, permissions: parsePermissions(r.permissions_json) })) as CustomRole[];
  const assignments = (assignRows as { userId: number; roleId: number }[]).map(a => ({ userId: Number(a.userId), roleId: Number(a.roleId) }));
  // 记账审批：单独设置优先，其次角色，其次账本里已有的审批规则
  const roleApproval = new Map(roles.map(r => [r.id, r.permissions.approval]));
  const assignRole = new Map(assignments.map(a => [a.userId, a.roleId]));
  const [overrideRows] = await access.conn.execute('SELECT user_id AS userId, approval FROM ledger_member_perm_overrides WHERE ledger_id=?', [input.ledgerId]);
  const overrides = new Map((overrideRows as { userId: number; approval: string | null }[]).map(o => [Number(o.userId), o.approval === 'required' || o.approval === 'none' ? o.approval : null]));
  const [ruleRows] = await access.conn.execute('SELECT recorderId FROM ledger_approval_rules WHERE ledgerId=? AND recorderId IS NOT NULL AND isEnabled=1', [input.ledgerId]);
  const ruleOn = new Set((ruleRows as { recorderId: number }[]).map(r => Number(r.recorderId)));
  const [memberRows] = await access.conn.execute('SELECT userId FROM ledger_members WHERE ledgerId=?', [input.ledgerId]);
  const approvalByUser: Record<number, { override: ApprovalValue | null; effective: ApprovalValue }> = {};
  for (const row of memberRows as { userId: number }[]) {
    const uid = Number(row.userId);
    const override = overrides.get(uid) ?? null;
    const fromRole = assignRole.has(uid) ? roleApproval.get(assignRole.get(uid)!) : undefined;
    const effective: ApprovalValue = override ?? fromRole ?? (ruleOn.has(uid) ? 'required' : 'none');
    approvalByUser[uid] = { override, effective };
  }
  return { canManage: access.canManage, roles, assignments, approvalByUser };
}

export async function saveCustomRole(input: { ledgerId: number; userId: number; roleId?: number | null; name: string; permissions: unknown }) {
  const access = await getAccess(input.ledgerId, input.userId);
  if (!access.canManage) throw new TRPCError({ code: 'FORBIDDEN', message: '仅创始人或管理员可以设置角色' });
  await ensureTables();
  const name = input.name.trim().slice(0, 30);
  if (!name) throw new TRPCError({ code: 'BAD_REQUEST', message: '请输入角色名称' });
  const permissions = normalizeRolePermissions(input.permissions);
  const [dup] = await access.conn.execute('SELECT id FROM ledger_custom_roles WHERE ledger_id=? AND name=? AND id<>? LIMIT 1', [input.ledgerId, name, input.roleId || 0]);
  if ((dup as unknown[])[0]) throw new TRPCError({ code: 'BAD_REQUEST', message: '角色名称已存在' });
  let roleId = Number(input.roleId || 0);
  if (roleId) {
    const [res]: any = await access.conn.execute('UPDATE ledger_custom_roles SET name=?, permissions_json=? WHERE id=? AND ledger_id=?', [name, JSON.stringify(permissions), roleId, input.ledgerId]);
    if (!res?.affectedRows) throw new TRPCError({ code: 'NOT_FOUND', message: '角色不存在' });
  } else {
    const [res]: any = await access.conn.execute('INSERT INTO ledger_custom_roles (ledger_id, name, permissions_json, created_by) VALUES (?,?,?,?)', [input.ledgerId, name, JSON.stringify(permissions), input.userId]);
    roleId = Number(res?.insertId);
  }
  // 已分配该角色的成员同步新的权限
  const [assigned] = await access.conn.execute('SELECT user_id AS userId FROM ledger_member_custom_roles WHERE ledger_id=? AND role_id=?', [input.ledgerId, roleId]);
  for (const row of assigned as { userId: number }[]) {
    const uid = Number(row.userId);
    await applyRoleToMember(access.conn, input.ledgerId, uid, permissions);
    if ((await getOverride(access.conn, input.ledgerId, uid)) === null) {
      await syncApprovalRule(access.conn, input.ledgerId, uid, permissions.approval, input.userId);
    }
  }
  return { id: roleId };
}

export async function deleteCustomRole(input: { ledgerId: number; userId: number; roleId: number }) {
  const access = await getAccess(input.ledgerId, input.userId);
  if (!access.canManage) throw new TRPCError({ code: 'FORBIDDEN', message: '仅创始人或管理员可以删除角色' });
  await ensureTables();
  await access.conn.execute('DELETE FROM ledger_custom_roles WHERE id=? AND ledger_id=?', [input.roleId, input.ledgerId]);
  await access.conn.execute('DELETE FROM ledger_member_custom_roles WHERE ledger_id=? AND role_id=?', [input.ledgerId, input.roleId]);
  return { success: true };
}

/** roleId 为空表示取消自定义角色；分配后按角色权限写入成员权限字段。 */
export async function assignCustomRole(input: { ledgerId: number; userId: number; targetUserId: number; roleId: number | null }) {
  const access = await getAccess(input.ledgerId, input.userId);
  if (!access.canManage) throw new TRPCError({ code: 'FORBIDDEN', message: '仅创始人或管理员可以分配角色' });
  await ensureTables();
  const [memberRows] = await access.conn.execute('SELECT role FROM ledger_members WHERE ledgerId=? AND userId=? LIMIT 1', [input.ledgerId, input.targetUserId]);
  const member = (memberRows as { role: string }[])[0];
  if (!member) throw new TRPCError({ code: 'NOT_FOUND', message: '成员不存在' });
  if (member.role === 'owner') throw new TRPCError({ code: 'BAD_REQUEST', message: '创始人不需要分配角色' });
  if (member.role === 'admin' && access.canManage) {
    const [opRows] = await access.conn.execute('SELECT role FROM ledger_members WHERE ledgerId=? AND userId=? LIMIT 1', [input.ledgerId, input.userId]);
    if ((opRows as { role: string }[])[0]?.role !== 'owner') throw new TRPCError({ code: 'FORBIDDEN', message: '管理员不能修改其他管理员的角色' });
  }
  if (!input.roleId) {
    await access.conn.execute('DELETE FROM ledger_member_custom_roles WHERE ledger_id=? AND user_id=?', [input.ledgerId, input.targetUserId]);
    await access.conn.execute('DELETE FROM ledger_member_perm_overrides WHERE ledger_id=? AND user_id=?', [input.ledgerId, input.targetUserId]);
    return { success: true };
  }
  const [roleRows] = await access.conn.execute('SELECT id, permissions_json FROM ledger_custom_roles WHERE id=? AND ledger_id=? LIMIT 1', [input.roleId, input.ledgerId]);
  const role = (roleRows as { id: number; permissions_json: unknown }[])[0];
  if (!role) throw new TRPCError({ code: 'NOT_FOUND', message: '角色不存在' });
  await access.conn.execute('INSERT INTO ledger_member_custom_roles (ledger_id, user_id, role_id) VALUES (?,?,?) ON DUPLICATE KEY UPDATE role_id=?', [input.ledgerId, input.targetUserId, input.roleId, input.roleId]);
  const rolePerms = parsePermissions(role.permissions_json);
  await applyRoleToMember(access.conn, input.ledgerId, input.targetUserId, rolePerms);
  // 分配角色时重置为跟随角色，并按角色同步记账审批
  await access.conn.execute('INSERT INTO ledger_member_perm_overrides (ledger_id, user_id, approval, updated_by) VALUES (?,?,NULL,?) ON DUPLICATE KEY UPDATE approval=NULL, updated_by=?', [input.ledgerId, input.targetUserId, input.userId, input.userId]);
  await syncApprovalRule(access.conn, input.ledgerId, input.targetUserId, rolePerms.approval, input.userId);
  return { success: true };
}

/** 成员权限页单独设定记账审批；approval 为 null 表示跟随角色。 */
export async function setMemberApprovalOverride(input: { ledgerId: number; userId: number; targetUserId: number; approval: ApprovalValue | null }) {
  const access = await getAccess(input.ledgerId, input.userId);
  if (!access.canManage) throw new TRPCError({ code: 'FORBIDDEN', message: '仅创始人或管理员可以设置审批' });
  await ensureTables();
  const [memberRows] = await access.conn.execute('SELECT role FROM ledger_members WHERE ledgerId=? AND userId=? LIMIT 1', [input.ledgerId, input.targetUserId]);
  const member = (memberRows as { role: string }[])[0];
  if (!member) throw new TRPCError({ code: 'NOT_FOUND', message: '成员不存在' });
  if (member.role === 'owner') throw new TRPCError({ code: 'BAD_REQUEST', message: '创始人的账目不需要审批' });
  await access.conn.execute('INSERT INTO ledger_member_perm_overrides (ledger_id, user_id, approval, updated_by) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE approval=VALUES(approval), updated_by=VALUES(updated_by)', [input.ledgerId, input.targetUserId, input.approval, input.userId]);
  let effective: ApprovalValue | null = input.approval;
  if (effective === null) {
    const [assignRows] = await access.conn.execute('SELECT r.permissions_json FROM ledger_member_custom_roles a JOIN ledger_custom_roles r ON r.id=a.role_id AND r.ledger_id=a.ledger_id WHERE a.ledger_id=? AND a.user_id=? LIMIT 1', [input.ledgerId, input.targetUserId]);
    const row = (assignRows as { permissions_json: unknown }[])[0];
    if (row) effective = parsePermissions(row.permissions_json).approval;
  }
  if (effective !== null) await syncApprovalRule(access.conn, input.ledgerId, input.targetUserId, effective, input.userId);
  return { success: true, effective };
}
