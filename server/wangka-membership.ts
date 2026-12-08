/**
 * 旺咔版本会员自动纳管
 *
 * 产品规则：
 * - 注册用户的「生效版本」为旺咔时，即使从未进入过旺咔商城，也应出现在会员管理。
 * - 生效版本与 version-resolver 保持一致：
 *   1. 本人明确设置过 version_key，以本人为准；
 *   2. 本人未设置，沿 invited_by_user_id 向上，取最顶层设置过 version_key 的祖先版本；
 *   3. 都没有设置，则使用系统默认版本，不纳入旺咔会员。
 *
 * 读取会员列表时动态合并，不在查询过程中写库；只有设置/取消管理员时才落库。
 * 这样版本授权、上线继承和新用户注册都会立即反映到会员管理，不依赖用户先打开商城。
 */
import { getDbConnection } from "./db";

export const WANGKA_VERSION_KEY = "proj_cg22u3";

type DbConn = any;

type UserRow = {
  id: number;
  name: string | null;
  phone: string | null;
  avatar: string | null;
  role: string | null;
  version_key: string | null;
  invited_by_user_id: number | null;
  created_at: any;
};

let schemaPromise: Promise<void> | null = null;
let schemaReady = false;

/** 确保会员表存在；可由旺咔路由的连接复用，也可独立调用。 */
export async function ensureWangkaMembersSchema(conn?: DbConn): Promise<void> {
  if (schemaReady) return;
  const run = async (target: DbConn) => {
    await target.execute(`CREATE TABLE IF NOT EXISTS wangka_members (
      id INT NOT NULL AUTO_INCREMENT,
      user_id INT NOT NULL,
      role VARCHAR(20) NOT NULL DEFAULT 'member',
      tier VARCHAR(20) NOT NULL DEFAULT 'member',
      nickname VARCHAR(80) NULL,
      phone VARCHAR(30) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_wangka_members_user (user_id),
      KEY idx_wangka_members_role (role)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  };

  if (conn) {
    await run(conn);
    schemaReady = true;
    return;
  }
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const target = await getDbConnection();
      if (!target) throw new Error("数据库连接不可用");
      await run(target);
      schemaReady = true;
    })().catch((error) => {
      schemaReady = false;
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
}

function normalizeVersionKey(value: unknown): string {
  return value == null ? "" : String(value).trim();
}

function toNumberOrNull(value: unknown): number | null {
  if (value == null || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/**
 * 计算某用户的生效版本 key。
 * 与 version-resolver 的 resolveTopSetter 语义一致：本人优先，否则最顶层祖先设置者优先。
 */
export function resolveEffectiveVersionKey(user: UserRow, usersById: Map<number, UserRow>): string {
  const selfVersion = normalizeVersionKey(user.version_key);
  if (selfVersion) return selfVersion;

  let currentId = toNumberOrNull(user.invited_by_user_id);
  let topSetterVersion = "";
  const visited = new Set<number>([user.id]);
  let depth = 0;

  while (currentId != null && depth < 50 && !visited.has(currentId)) {
    visited.add(currentId);
    const ancestor = usersById.get(currentId);
    if (!ancestor) break;
    const version = normalizeVersionKey(ancestor.version_key);
    if (version) topSetterVersion = version;
    currentId = toNumberOrNull(ancestor.invited_by_user_id);
    depth++;
  }

  return topSetterVersion;
}

function collectEligibleUserIds(users: UserRow[]): Set<number> {
  const byId = new Map<number, UserRow>();
  for (const user of users) byId.set(user.id, user);
  const eligible = new Set<number>();
  for (const user of users) {
    if (resolveEffectiveVersionKey(user, byId) === WANGKA_VERSION_KEY) eligible.add(user.id);
  }
  return eligible;
}

/** 单个用户是否处于旺咔版本范围内（用于设置管理员前的校验）。 */
export async function isWangkaEligibleUser(conn: DbConn, userId: number): Promise<boolean> {
  const [rows] = await conn.execute(
    `SELECT id, version_key, invited_by_user_id FROM users WHERE id = ? LIMIT 1`,
    [userId]
  );
  const start = (rows as any[])[0];
  if (!start) return false;

  const selfVersion = normalizeVersionKey(start.version_key);
  if (selfVersion) return selfVersion === WANGKA_VERSION_KEY;

  let currentId = toNumberOrNull(start.invited_by_user_id);
  let topSetterVersion = "";
  const visited = new Set<number>([userId]);
  let depth = 0;

  while (currentId != null && depth < 50 && !visited.has(currentId)) {
    visited.add(currentId);
    const [parentRows] = await conn.execute(
      `SELECT id, version_key, invited_by_user_id FROM users WHERE id = ? LIMIT 1`,
      [currentId]
    );
    const parent = (parentRows as any[])[0];
    if (!parent) break;
    const version = normalizeVersionKey(parent.version_key);
    if (version) topSetterVersion = version;
    currentId = toNumberOrNull(parent.invited_by_user_id);
    depth++;
  }

  return topSetterVersion === WANGKA_VERSION_KEY;
}

async function readWangkaMerchantIds(conn: DbConn): Promise<Set<number>> {
  try {
    const [rows] = await conn.execute(
      `SELECT DISTINCT sm.user_id
         FROM miban_supplier_members sm
         JOIN miban_suppliers sp ON sp.id = sm.supplier_id
         JOIN miban_supplier_series ss ON ss.supplier_id = sm.supplier_id
        WHERE sm.active = 1 AND sp.active = 1 AND ss.series_key = 'wangka'`
    );
    return new Set((rows as any[]).map((row) => Number(row.user_id)));
  } catch {
    // 商家体系尚未初始化时，不影响会员列表。
    return new Set();
  }
}

/**
 * 返回会员管理使用的合并列表：
 * - 已建档会员（包括进过店、被设过角色的人）；
 * - 生效版本为旺咔、但还没有建档的注册用户（虚拟会员，id 用负数避免冲突）。
 *
 * 虚拟会员只存在于查询结果中，不会因为一次列表查询而写生产库。
 */
export async function listMergedWangkaMembers(conn: DbConn): Promise<any[]> {
  await ensureWangkaMembersSchema(conn);

  const [rows] = await conn.execute(
    `SELECT u.id AS user_id, u.name, u.phone, u.avatar, u.role, u.version_key, u.invited_by_user_id,
            u.createdAt AS user_created_at,
            m.id AS member_id, m.role AS member_role, m.tier AS member_tier,
            m.nickname AS member_nickname, m.phone AS member_phone, m.created_at AS member_created_at
       FROM users u
       LEFT JOIN wangka_members m ON m.user_id = u.id`
  );

  const users: UserRow[] = (rows as any[]).map((row) => ({
    id: Number(row.user_id),
    name: row.name == null ? null : String(row.name),
    phone: row.phone == null ? null : String(row.phone),
    avatar: row.avatar == null ? null : String(row.avatar),
    role: row.role == null ? null : String(row.role),
    version_key: row.version_key == null ? null : String(row.version_key),
    invited_by_user_id: toNumberOrNull(row.invited_by_user_id),
    created_at: row.user_created_at,
  }));
  const eligible = collectEligibleUserIds(users);
  const usersById = new Map(users.map((user) => [user.id, user]));
  const merchantIds = await readWangkaMerchantIds(conn);
  const [orderRows] = await conn.execute(
    `SELECT user_id, COUNT(*) AS order_count, COALESCE(SUM(total_cny), 0) AS order_amount, MAX(created_at) AS last_order_at
       FROM wangka_orders
      GROUP BY user_id`
  );
  const orderStats = new Map<number, any>();
  for (const row of orderRows as any[]) orderStats.set(Number(row.user_id), row);
  const result: any[] = [];

  for (const row of rows as any[]) {
    const user = usersById.get(Number(row.user_id));
    if (!user) continue;
    const isMember = row.member_id != null;
    const isEligible = eligible.has(user.id);
    if (!isMember && !isEligible) continue;
    const stats = orderStats.get(user.id);
    result.push({
      id: isMember ? Number(row.member_id) : -user.id,
      userId: user.id,
      role: String(row.member_role || "member"),
      tier: String(row.member_tier || "member"),
      name: user.name || "",
      nickname: String(row.member_nickname || ""),
      phone: user.phone || row.member_phone || "",
      avatar: user.avatar || "",
      isSuperAdmin: String(user.role || "") === "super_admin",
      isMerchant: merchantIds.has(user.id),
      isVersionEligible: isEligible,
      isVirtual: !isMember,
      createdAt: isMember ? row.member_created_at : user.created_at,
      orderCount: Number(stats?.order_count) || 0,
      orderAmount: Number(stats?.order_amount) || 0,
      lastOrderAt: stats?.last_order_at || null,
    });
  }

  return result.sort((a, b) => {
    const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (bTime !== aTime) return bTime - aTime;
    return b.id - a.id;
  });
}
