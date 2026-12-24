import { getLedgerDb, getDbConnection, withDatabaseLock } from "./db";
import { pinyin } from 'pinyin-pro';
import { createNewMemberInitialBalances, readTagVisible } from "../shared/tag-visibility";
import { TRPCError } from '@trpc/server';
import { getLedgerRecordDateError } from '../shared/ledger-record-date';
import { isLedger37FullManager, canRecordLedger37Calendar } from '../shared/ledger37-permissions';
import { assertLedger37Owner, assertLedger37ResourceOwner, getLedger37Access } from './ledger37-calendar-recorder';
import { reviewAJInvoice, editAJInvoice, withdrawAJInvoice, assertAJCompanyAccess } from './aj-invoice-review';
import type { CampaignRewardResult } from './ledger-reward-campaigns';

/**
 * 从公司名提取拼音首字母缩写
 * 例：上海宇杰 -> YJ，北京科技有限公司 -> BJKJ
 */
function getCompanyInitials(companyName: string): string {
  if (!companyName) return 'EMP';
  // 1. 去掉公司后缀
  let cleaned = companyName
    .replace(/(有限责任公司|有限公司|股份有限公司|股份公司|集团有限公司|集团公司|集团|公司|企业|工作室|合伙企业|个体工商户)/g, '')
    .replace(/[（(][^）)]*[）)]/g, '') // 去掉括号内容
    .trim();
  // 2. 去掉省市地名前缀（省/市/区/县 级别）
  cleaned = cleaned
    .replace(/^(北京|上海|天津|重庆|香港|澳门|台湾)/g, '')
    .replace(/^(黑龙江|内蒙古|新疆|西藏)/g, '')
    .replace(/^[\u4e00-\u9fa5]{2,3}(省|市|区|县|州)/g, '') // 去掉 XX省/XX市/XXX市 等
    .trim();
  // 3. 去掉通用行业词（只在核心词后面出现时去掉）
  cleaned = cleaned
    .replace(/(商务|信息|咨询|科技|技术|贸易|实业|投资|管理|服务|文化|传媒|网络|电子|机械|建筑|装饰|装修|物流|运输|租赁|餐饮|食品|医疗|教育|培训|金融|保险|房地产|农业|能源|化工|纺织|服装)/g, '')
    .trim();
  if (!cleaned) {
    // 如果去掉太多，退回到只去后缀的版本
    cleaned = companyName
      .replace(/(有限责任公司|有限公司|股份有限公司|股份公司|集团有限公司|集团公司|集团|公司)/g, '')
      .replace(/[（(][^）)]*[）)]/g, '')
      .trim();
  }
  if (!cleaned) return 'EMP';
  // 4. 取前2~4个汉字的拼音首字母（不超过4个）
  const chars = cleaned.match(/[\u4e00-\u9fa5]/g) || [];
  const coreChars = chars.slice(0, 4).join('');
  if (!coreChars) return 'EMP';
  const initials = pinyin(coreChars, { pattern: 'first', toneType: 'none', separator: '' })
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  return initials || 'EMP';
}
import { ledgers, ledgerMembers, ledgerCategories, ledgerRecords, users } from "../drizzle/schema";
import { eq, and, desc, sql, isNull, isNotNull, asc, ne, inArray } from "drizzle-orm";
import { encryptFields, decryptFields, decryptFieldsArray } from "./encryption";

// 账目记录需要加密的字段
const LEDGER_RECORD_ENCRYPT_FIELDS = ['description'];
// 报销历史需要加密的字段
const REIMBURSEMENT_ENCRYPT_FIELDS = ['notes'];

function hasLedgerRecordImages(images: unknown, imageUrl: unknown): boolean {
  if (typeof imageUrl === 'string' && imageUrl.trim() !== '') return true;
  if (Array.isArray(images)) return images.some((item) => typeof item === 'string' && item.trim() !== '');
  if (typeof images !== 'string') return false;
  const text = images.trim();
  if (!text || text === '[]' || text === 'null') return false;
  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed)
      ? parsed.some((item) => typeof item === 'string' && item.trim() !== '')
      : Boolean(parsed);
  } catch {
    return true;
  }
}

// QAS-01: historical import-time maintenance is quarantined as non-executable
// review material in scripts/legacy-ledger-maintenance-review.ts. It is not
// called by module import, server listen, requests or background scheduling.

/**
 * 获取用户的所有账本（包括自己创建的和参与的）
 */
export async function getUserLedgers(userId: number, isArchived: boolean = false, isViewingAs = false) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 获取用户参与的所有账本ID
  const memberRecords = await db
    .select({ ledgerId: ledgerMembers.ledgerId, role: ledgerMembers.role })
    .from(ledgerMembers)
    .where(eq(ledgerMembers.userId, userId));

  const ledgerIds = memberRecords.map((m: any) => m.ledgerId);

  if (ledgerIds.length === 0) {
    return [];
  }

  // 获取账本详情（先不排序，后续按最近活动时间排序）
  const ledgerList = await db
    .select()
    .from(ledgers)
    .where(
      and(
        sql`${ledgers.id} IN (${sql.join(ledgerIds, sql`, `)})`,
        eq(ledgers.isArchived, isArchived)
      )
    );

  // 为每个账本获取成员信息和最近活动时间
  const result = await Promise.all(
    ledgerList.map(async (ledger: any) => {
      // 使用账本数据库连接,关联users表获取头像
      const membersRaw = await db
        .select({
          userId: ledgerMembers.userId,
          role: ledgerMembers.role,
          memberType: ledgerMembers.memberType,
          username: users.username,
          avatar: users.avatar,
        })
        .from(ledgerMembers)
        .leftJoin(users, eq(ledgerMembers.userId, users.id))
        .where(eq(ledgerMembers.ledgerId, ledger.id));
      
      // 对于AI分身且userId=0的旧数据，查询当前用户头像作为补唇
      const hasLegacyAI = membersRaw.some((m: any) => m.memberType === 'ai' && m.userId === 0);
      let currentUserAvatarForLedger: string | null = null;
      let currentUserUsernameForLedger: string | null = null;
      if (hasLegacyAI) {
        const currentUserInfo = await db
          .select({ avatar: users.avatar, username: users.username })
          .from(users)
          .where(eq(users.id, userId))
          .limit(1);
        if (currentUserInfo.length > 0) {
          currentUserAvatarForLedger = currentUserInfo[0].avatar;
          currentUserUsernameForLedger = currentUserInfo[0].username;
        }
      }
      
      // 将当前用户排在第一位，AI分身紧跟对应真人后面
      const mappedMembers = membersRaw.map((m: any) => ({
        ...m,
        avatar: (m.memberType === 'ai' && m.userId === 0) ? currentUserAvatarForLedger : m.avatar,
        username: (m.memberType === 'ai' && m.userId === 0) ? currentUserUsernameForLedger : m.username,
      }));
      
      // 分离真人和AI分身
      const realMembersForLedger = mappedMembers.filter((m: any) => m.memberType !== 'ai');
      const aiMembersForLedger = mappedMembers.filter((m: any) => m.memberType === 'ai');
      
      // 真人按当前用户优先排序
      realMembersForLedger.sort((a: any, b: any) => {
        if (a.userId === userId) return -1;
        if (b.userId === userId) return 1;
        return 0;
      });
      
      // AI分身插入到对应真人后面
      const sortedMembersForLedger: any[] = [];
      for (const real of realMembersForLedger) {
        sortedMembersForLedger.push(real);
        const correspondingAI = aiMembersForLedger.find((ai: any) => ai.userId === real.userId);
        if (correspondingAI) {
          sortedMembersForLedger.push(correspondingAI);
        }
      }
      // 孤立的AI分身追加到末尾
      for (const ai of aiMembersForLedger) {
        if (!sortedMembersForLedger.includes(ai)) {
          sortedMembersForLedger.push(ai);
        }
      }
      
      const permission37 = { ledgerId: ledger.id, userId, ownerId: ledger.ownerId, isViewingAs,
        memberRole: memberRecords.find((m: any) => m.ledgerId === ledger.id)?.role };
      const limited37 = ledger.id === 37 && !isLedger37FullManager(permission37);
      const members = (limited37 ? sortedMembersForLedger.filter((m: any) => m.userId === userId) : sortedMembersForLedger).slice(0, 4); // 最多显示4个成员头像

      // memberCount 排除AI分身，只计算真实成员数量
      const memberCount = (limited37 ? membersRaw.filter((m: any) => m.userId === userId) : membersRaw).filter((m: any) => m.memberType !== 'ai').length;

      // 获取账目数量
      const recordCount = await db
        .select({ count: sql<number>`count(*)` })
        .from(ledgerRecords)
        .where(and(eq(ledgerRecords.ledgerId, ledger.id), isNull(ledgerRecords.deletedAt)))
        .then((rows: any[]) => rows[0]?.count || 0);

      // 获取该账本最近一条账目的创建时间（作为最近活动时间）
      const latestRecord = await db
        .select({ latestAt: sql<string>`MAX(${ledgerRecords.createdAt})` })
        .from(ledgerRecords)
        .where(and(eq(ledgerRecords.ledgerId, ledger.id), isNull(ledgerRecords.deletedAt)))
        .then((rows: any[]) => rows[0]?.latestAt || null);

      // 获取当前用户在这个账本中的角色
      const userRole = memberRecords.find((m: any) => m.ledgerId === ledger.id)?.role || "member";

      // 最近活动时间：取账目最新时间和账本updatedAt中的较新值
      const lastActivityAt = latestRecord 
        ? new Date(Math.max(new Date(latestRecord).getTime(), new Date(ledger.updatedAt).getTime()))
        : new Date(ledger.updatedAt);

      // 统一架构后：opinion_book 类型直接用 ledger.id 跳转，不再需要 opinionBookId

      // 对 custom_ae / custom_af 类型账本，额外查询进行中的抽奖数量
      let activeLotteryCount = 0;
      if (ledger.type === 'custom_ae' || ledger.type === 'custom_af') {
        try {
          const lotteryRows = await db
            .select({ count: sql<number>`count(*)` })
            .from(sql`lottery_activities`)
            .where(sql`ledger_id = ${ledger.id} AND status IN ('active', 'open')`)
            .then((rows: any[]) => rows[0]?.count || 0);
          activeLotteryCount = lotteryRows;
        } catch {
          activeLotteryCount = 0;
        }
      }

      return {
        ...ledger,
        members,
        memberCount,
        recordCount,
        activeLotteryCount,
        userRole,
        lastActivityAt: lastActivityAt.toISOString(),
        ...(ledger.id === 37 ? { canManage: !limited37, canRecordCalendar: canRecordLedger37Calendar(permission37) } : {}),
      };
    })
  );

  // 按最近活动时间降序排列（最近使用的排最前）
  result.sort((a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime());

  return result;
}

/**
 * 创建新账本
 */
export async function createLedger(data: {
  name: string;
  description?: string;
  type?: string;
  currency?: string;
  createdBy: number;
  memberNickname?: string;
}) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 如果没有提供昵称，获取用户名作为默认昵称
  let finalNickname = data.memberNickname;
  if (!finalNickname || !finalNickname.trim()) {
    const { getDb } = await import("./db");
    const mainDb = await getDb();
    const userResult = await mainDb
      .select({ username: users.username })
      .from(users)
      .where(eq(users.id, data.createdBy))
      .limit(1);
    finalNickname = userResult[0]?.username || null;
  }
  
  // 使用原始 SQL 插入账本，避免 Drizzle 类型推断问题
  let newLedgerId: number;
  try {
    console.log("[createLedger] 开始插入账本，数据:", {
      name: data.name,
      description: data.description ?? null,
      type: data.type ?? "personal",
      currency: data.currency ?? "CNY",
      createdBy: data.createdBy
    });
    
    const result = await db.execute(sql`
      INSERT INTO ledgers (name, description, type, currency, icon, createdBy, ownerId, isVip, isArchived)
      VALUES (${data.name}, ${data.description ?? null}, ${data.type ?? "personal"}, ${data.currency ?? "CNY"}, ${null}, ${data.createdBy}, ${data.createdBy}, ${0}, ${0})
    `);
    
    console.log("[createLedger] result 结构:", JSON.stringify(result, null, 2));
    
    // TiDB 返回的是数组，需要从第一个元素获取 insertId
    newLedgerId = Number((result as any)[0]?.insertId || result.insertId);
    console.log("[createLedger] 账本插入成功， ID:", newLedgerId);
  } catch (error) {
    console.error("[createLedger] 插入账本失败:", error);
    throw error;
  }

   // 将创建者添加为账本所有者 - 使用原始 SQL 避免 Drizzle 驼峰列名问题
  const connCreate = await getDbConnection();
  if (!connCreate) throw new Error("Database connection failed");
  await connCreate.execute(
    `INSERT INTO ledger_members (ledgerId, userId, role, member_type, nickname, permission_view, permission_add, permission_edit, permission_delete, canEdit, canDelete, canInvite) VALUES (?, ?, 'owner', 'real', ?, 'all', 'all', 'all', 'all', 1, 1, 1)`,
    [newLedgerId, data.createdBy, finalNickname || null]
  );
  // 定制账本（AA/AB类型）自动将管理员 jiang（userId:870413）加入成员列表
  // 这样不管是谁创建的定制账本，jiang 都能在账本列表中看到并管理
  const ADMIN_JIANG_ID = 870413;
  const isCustomType = ['custom_aa', 'custom_ac', 'custom_ad', 'custom_aj', 'opinion_book', 'opinion_book_demo'].includes(data.type ?? '');
  if (isCustomType && data.createdBy !== ADMIN_JIANG_ID) {
    try {
      await connCreate.execute(
        `INSERT IGNORE INTO ledger_members (ledgerId, userId, role, member_type, nickname, permission_view, permission_add, permission_edit, permission_delete, canEdit, canDelete, canInvite) VALUES (?, ?, 'owner', 'real', 'jiang', 'all', 'all', 'all', 'all', 1, 1, 1)`,
        [newLedgerId, ADMIN_JIANG_ID]
      );
    } catch (e) {
      // 忽略重复插入错误
      console.warn('[createLedger] 添加jiang为成员时出错（可忽略）:', e);
    }
  }

  // 不再创建默认分类，用户可以自己添加或使用全局预设分类（ledgerId=0）

  return { id: newLedgerId, name: data.name };
}

/**
 * 复制账本（复制分类和成员）
 */
export async function copyLedger(sourceLedgerId: number, userId: number) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 首先检查用户是否是源账本的成员
  const member = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, sourceLedgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);
  
  if (member.length === 0) {
    throw new Error("您不是该账本的成员，无法复制");
  }
  
  // 获取源账本信息
  const sourceLedger = await db
    .select()
    .from(ledgers)
    .where(eq(ledgers.id, sourceLedgerId))
    .limit(1);
  
  if (sourceLedger.length === 0) {
    throw new Error("源账本不存在");
  }
  
  const source = sourceLedger[0];
  
  // 创建新账本，名称加上“复制”前缀
  const newLedgerName = `复制-${source.name}`;
  const result = await db.execute(sql`
    INSERT INTO ledgers (name, description, type, currency, icon, createdBy, ownerId, isVip, isArchived)
    VALUES (${newLedgerName}, ${source.description}, ${source.type}, ${source.currency}, ${source.icon}, ${userId}, ${userId}, ${0}, ${0})
  `);
  
  const newLedgerId = Number((result as any)[0]?.insertId || result.insertId);
  
  // 将创建者添加为账本所有者 - 使用原始 SQL 避免 Drizzle 驼峰列名问题
  const connCopy = await getDbConnection();
  if (!connCopy) throw new Error("Database connection failed");
  await connCopy.execute(
    `INSERT INTO ledger_members (ledgerId, userId, role, member_type, permission_view, permission_add, permission_edit, permission_delete, canEdit, canDelete, canInvite) VALUES (?, ?, 'owner', 'real', 'all', 'all', 'all', 'all', 1, 1, 1)`,
    [newLedgerId, userId]
  );
  
  // 复制分类
  const categories = await db
    .select()
    .from(ledgerCategories)
    .where(eq(ledgerCategories.ledgerId, sourceLedgerId));
  
  for (const category of categories) {
    await db.insert(ledgerCategories).values({
      ledgerId: newLedgerId,
      name: category.name,
      type: category.type,
      icon: category.icon,
      color: category.color,
      isDefault: category.isDefault,
      sortOrder: category.sortOrder,
    });
  }
  
  return { id: newLedgerId, name: newLedgerName };
}

/**
 * 获取单个账本详情
 */
export async function getLedgerById(ledgerId: number, userId: number, isViewingAs = false) {
  const scope37 = ledgerId === 37 ? await getLedger37Access({ user: { id: userId }, isViewingAs }) : null;
  try {
    const db = await getLedgerDb();
    if (!db) {
      console.error('[getLedgerById] 数据库连接失败');
      throw new Error("Ledger database connection failed");
    }
    // 先查用户角色
    const userRows = await db
      .select({ role: users.role })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const userRole = userRows[0]?.role;
    
    // 无论是否系统管理员，都先查该用户在该账本中的实际成员角色
    // super_admin/admin 只是跳过「必须是成员」的限制，但仍使用实际成员角色（含权限设置）
    let memberRole = 'viewer';
    const member = await db
      .select()
      .from(ledgerMembers)
      .where(
        and(
          eq(ledgerMembers.ledgerId, ledgerId),
          eq(ledgerMembers.userId, userId)
        )
      )
      .limit(1);

    if (member.length > 0) {
      // 用户是账本成员，使用实际角色
      memberRole = member[0].role;
    } else if (scope37?.canManage) {
      memberRole = 'owner';
    } else if (ledgerId !== 37 && (userRole === 'super_admin' || userRole === 'admin')) {
      // 系统管理员但不是账本成员，给予 admin 角色（可查看但无 owner 豁免）
      memberRole = 'admin';
    } else {
      throw new Error("您不是该账本的成员");
    }

    // 获取账本信息
    const ledger = await db
      .select()
      .from(ledgers)
      .where(eq(ledgers.id, ledgerId))
      .limit(1);

    if (ledger.length === 0) {
      throw new Error("账本不存在");
    }

    // 获取所有成员，关联users表获取username和avatar
    const members = await db
      .select({
        userId: ledgerMembers.userId,
        role: ledgerMembers.role,
        nickname: ledgerMembers.nickname,
        name: users.name,
        username: users.username,
        avatar: users.avatar,
      })
      .from(ledgerMembers)
      .leftJoin(users, eq(ledgerMembers.userId, users.id))
      .where(eq(ledgerMembers.ledgerId, ledgerId));

    const result = {
      ...ledger[0],
      members: scope37 && !scope37.canManage ? members.filter(m => m.userId === userId) : members,
      userRole: memberRole,
      ...(scope37 ? { canManage: scope37.canManage, canRecordCalendar: scope37.canRecordCalendar } : {}),
    };
    return result;
  } catch (error) {
    console.error('[getLedgerById] 错误:', error);
    throw error;
  }
}

/**
 * 存档/取消存档账本
 */
export async function archiveLedger(ledgerId: number, userId: number, isArchived: boolean) {
  await assertLedger37Owner({ user: { id: userId } }, ledgerId);
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 检查用户权限（只有所有者和管理员可以存档）
  const member = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .then((rows: any[]) => rows[0]);

  if (!member || (member.role !== "owner" && member.role !== "admin")) {
    throw new Error("没有权限存档此账本");
  }

  await db
    .update(ledgers)
    .set({ isArchived, updatedAt: new Date() })
    .where(eq(ledgers.id, ledgerId));

  return true;
}

/**
 * 删除账本
 */
export async function deleteLedger(ledgerId: number, userId: number) {
  await assertLedger37Owner({ user: { id: userId } }, ledgerId);
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 检查用户权限（只有所有者可以删除）
  const member = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .then((rows: any[]) => rows[0]);

  if (!member || member.role !== "owner") {
    throw new Error("只有账本所有者可以删除账本");
  }

  // 删除所有相关数据
  await db.delete(ledgerRecords).where(eq(ledgerRecords.ledgerId, ledgerId));
  await db.delete(ledgerCategories).where(eq(ledgerCategories.ledgerId, ledgerId));
  // TODO: 删除预算数据（待实现）
  // await db.delete(ledgerBudgets).where(eq(ledgerBudgets.ledgerId, ledgerId));
  await db.delete(ledgerMembers).where(eq(ledgerMembers.ledgerId, ledgerId));
  await db.delete(ledgers).where(eq(ledgers.id, ledgerId));

  return true;
}

/**
 * 邀请用户加入账本（通过用户名）
 */
export async function inviteMemberByUsername(ledgerId: number, inviterUserId: number, inviteeUsername: string) {
  await assertLedger37Owner({ user: { id: inviterUserId } }, ledgerId);
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 检查邀请者是否有权限邀请
  const inviterMember = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, inviterUserId)
      )
    )
    .then((rows: any[]) => rows[0]);

  if (!inviterMember) {
    throw new Error("您不是该账本的成员");
  }

  // 52号账本成员增减仅由账本创建人处理，不接受普通成员的 canInvite 权限例外。
  if (ledgerId === 52 && inviterMember.role !== "owner") {
    throw new Error("仅52号账本创建人可以添加成员");
  }

  if (!inviterMember.canInvite && inviterMember.role !== "owner" && inviterMember.role !== "admin") {
    throw new Error("您没有权限邀请成员");
  }

  // 从主数据库查找被邀请用户
  const { getDb } = await import("./db");
  const mainDb = await getDb();
  if (!mainDb) throw new Error("Main database connection failed");

  const inviteeUser = await mainDb
    .select()
    .from(users)
    .where(eq(users.username, inviteeUsername))
    .then((rows: any[]) => rows[0]);

  if (!inviteeUser) {
    throw new Error("用户不存在");
  }

  // 不能邀请自己
  if (inviteeUser.id === inviterUserId) {
    throw new Error("不能邀请自己");
  }

  // 检查用户是否已经是成员
  const existingMember = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, inviteeUser.id)
      )
    )
    .then((rows: any[]) => rows[0]);

  if (existingMember) {
    throw new Error("该用户已经是账本成员");
  }

  // 读取账本默认权限
  const defaultPermsA = await db.execute(
    sql`SELECT default_permission_view, default_permission_add, default_permission_edit, default_permission_delete FROM ledgers WHERE id = ${ledgerId}`
  );
  const defRowA = (Array.isArray((defaultPermsA as any)[0]) ? (defaultPermsA as any)[0][0] : (defaultPermsA as any)[0]) || {};

  // 添加为成员（使用账本默认权限）- 使用原始 SQL 避免 Drizzle 驼峰列名问题
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database connection failed");
  // ledger_members 表的 permission_* 列只允许 'all' 和 'own'，不允许 'none'
  const VALID_PERMS = ['all', 'own', 'none'];
  const sanitizePerm = (val: string | undefined, fallback: string) => {
    const v = val || fallback;
    return VALID_PERMS.includes(v) ? v : 'own';
  };
  const permView = sanitizePerm(defRowA.default_permission_view, "all");
  const permAdd = sanitizePerm(defRowA.default_permission_add, "all");
  const permEdit = sanitizePerm(defRowA.default_permission_edit, "own");
  const permDel = sanitizePerm(defRowA.default_permission_delete, "own");
  await conn.execute(
    `INSERT INTO ledger_members (ledgerId, userId, role, member_type, permission_view, permission_add, permission_edit, permission_delete, canEdit, canDelete, canInvite, invitedBy, initial_balances) VALUES (?, ?, 'member', 'real', ?, ?, ?, ?, 1, 0, 0, ?, ?)`,
    [ledgerId, inviteeUser.id, permView, permAdd, permEdit, permDel, inviterUserId, createNewMemberInitialBalances(ledgerId)]
  );

  return {
    success: true,
    member: {
      userId: inviteeUser.id,
      username: inviteeUser.username,
      name: inviteeUser.name,
      avatar: inviteeUser.avatar,
    },
  };
}

/**
 * 邀请用户加入账本（通过用户名，支持指定角色）
 */
export async function inviteMemberByUsernameWithRole(
  ledgerId: number,
  inviterUserId: number,
  inviteeUsername: string,
  role: 'member' | 'funder' | 'admin' = 'member'
) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  // 从主数据库查找被邀请用户
  const { getDb } = await import("./db");
  const mainDb = await getDb();
  if (!mainDb) throw new Error("Main database connection failed");

  const inviteeUser = await mainDb
    .select()
    .from(users)
    .where(eq(users.username, inviteeUsername))
    .then((rows: any[]) => rows[0]);

  if (!inviteeUser) throw new Error("用户不存在");
  if (inviteeUser.id === inviterUserId) throw new Error("不能邀请自己");

  // 检查是否已是成员
  const existingMember = await db
    .select()
    .from(ledgerMembers)
    .where(and(eq(ledgerMembers.ledgerId, ledgerId), eq(ledgerMembers.userId, inviteeUser.id)))
    .then((rows: any[]) => rows[0]);

  if (existingMember) throw new Error("该用户已经是账本成员");

  // 根据角色设置权限
  const isAdmin = role === 'admin';
  const isFunder = role === 'funder';

  // 读取账本默认权限（仅对 member/funder 角色生效，admin 保持全部权限）
  let defViewR: any = "all", defAddR: any = "own", defEditR: any = "own", defDelR: any = "own";
  if (!isAdmin) {
    const defaultPermsR = await db.execute(
      sql`SELECT default_permission_view, default_permission_add, default_permission_edit, default_permission_delete FROM ledgers WHERE id = ${ledgerId}`
    );
    const defRowR = (Array.isArray((defaultPermsR as any)[0]) ? (defaultPermsR as any)[0][0] : (defaultPermsR as any)[0]) || {};
    // ledger_members 表的 permission_* 列可能只允许 'all' 和 'own'（旧表结构未升级时）
  const VALID_PERMS_R = ['all', 'own', 'none'];
  const sanitizePermR = (val: string | undefined, fallback: string) => {
    const v = val || fallback;
    return VALID_PERMS_R.includes(v) ? v : 'own';
  };
    defViewR = sanitizePermR(defRowR.default_permission_view, "all");
    defAddR = sanitizePermR(defRowR.default_permission_add, "own");
    defEditR = sanitizePermR(defRowR.default_permission_edit, "own");
    defDelR = sanitizePermR(defRowR.default_permission_delete, "own");
  }

  // 使用原始 SQL 避免 Drizzle 驼峰列名问题
  const connR = await getDbConnection();
  if (!connR) throw new Error("Database connection failed");
  const pView = isAdmin ? "all" : defViewR;
  const pAdd = isAdmin ? "all" : defAddR;
  const pEdit = isAdmin ? "all" : defEditR;
  const pDel = isAdmin ? "all" : defDelR;
  const canEditVal = isAdmin ? 1 : 0;
  const canDeleteVal = isAdmin ? 1 : 0;
  const canInviteVal = isAdmin ? 1 : 0;
  await connR.execute(
    `INSERT INTO ledger_members (ledgerId, userId, role, member_type, permission_view, permission_add, permission_edit, permission_delete, canEdit, canDelete, canInvite, invitedBy, initial_balances) VALUES (?, ?, ?, 'real', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [ledgerId, inviteeUser.id, role, pView, pAdd, pEdit, pDel, canEditVal, canDeleteVal, canInviteVal, inviterUserId, createNewMemberInitialBalances(ledgerId, role)]
  );

  return {
    success: true,
    member: {
      userId: inviteeUser.id,
      username: inviteeUser.username,
      name: inviteeUser.name,
      avatar: inviteeUser.avatar,
    },
  };
}

/**
 * 加入账本（通过邀请码）
 */
export async function joinLedger(ledgerId: number, userId: number, invitedBy: number) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 检查账本是否存在
  const ledger = await db
    .select()
    .from(ledgers)
    .where(eq(ledgers.id, ledgerId))
    .then((rows: any[]) => rows[0]);

  if (!ledger) {
    throw new Error("账本不存在");
  }

  // 检查用户是否已经是成员
  const existingMember = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .then((rows: any[]) => rows[0]);

  if (existingMember) {
    throw new Error("您已经是此账本的成员");
  }

  // 读取账本默认权限
  const defaultPerms = await db.execute(
    sql`SELECT default_permission_view, default_permission_add, default_permission_edit, default_permission_delete, default_permission_backup FROM ledgers WHERE id = ${ledgerId}`
  );
  const defRow = (Array.isArray((defaultPerms as any)[0]) ? (defaultPerms as any)[0][0] : (defaultPerms as any)[0]) || {};

  // 添加为成员（使用账本默认权限）- 使用原始 SQL 避免 Drizzle 驼峰列名问题
  const connJ = await getDbConnection();
  if (!connJ) throw new Error("Database connection failed");
  const VALID_PERMS_J = ['all', 'own', 'none'];
  const jSanitize = (v: string | undefined, fb: string) => { const x = v || fb; return VALID_PERMS_J.includes(x) ? x : fb; };
  const jPermView = jSanitize(defRow.default_permission_view, "all");
  const jPermAdd = jSanitize(defRow.default_permission_add, "all");
  const jPermEdit = jSanitize(defRow.default_permission_edit, "own");
  const jPermDel = jSanitize(defRow.default_permission_delete, "own");
  await connJ.execute(
    `INSERT INTO ledger_members (ledgerId, userId, role, member_type, permission_view, permission_add, permission_edit, permission_delete, canEdit, canDelete, canInvite, invitedBy, initial_balances) VALUES (?, ?, 'member', 'real', ?, ?, ?, ?, 1, 0, 0, ?, ?)`,
    [ledgerId, userId, jPermView, jPermAdd, jPermEdit, jPermDel, invitedBy, createNewMemberInitialBalances(ledgerId)]
  );
  return true;
}

/**
 * 获取账本的所有分类（包括子分类）
 */
export async function getLedgerCategories(
  ledgerId: number,
  userId?: number,
  type?: 'income' | 'expense' | 'transfer',
  parentId?: number | null
) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  const scope37 = ledgerId === 37 && userId ? await getLedger37Access({ user: { id: userId } }) : null;

  // 预设分类（ledgerId=0）对所有用户可见，不需要验证成员身份
  // 用户自定义分类由后续逻辑处理
  
  // 构建查询条件：同时查询预设分类（ledgerId=0）和用户自定义分类（ledgerId=具体账本ID）
  const ledgerConditions = [eq(ledgerCategories.ledgerId, ledgerId)];
  const defaultConditions = [eq(ledgerCategories.ledgerId, 0)];
  
  if (type) {
    ledgerConditions.push(eq(ledgerCategories.type, type));
    defaultConditions.push(eq(ledgerCategories.type, type));
  }
  
  // 处理parentId查询：undefined表示查所有，null表示查顶级分类，number表示查指定父分类的子分类
  if (parentId === null) {
    ledgerConditions.push(isNull(ledgerCategories.parentId));
    defaultConditions.push(isNull(ledgerCategories.parentId));
  } else if (parentId !== undefined) {
    ledgerConditions.push(eq(ledgerCategories.parentId, parentId));
    defaultConditions.push(eq(ledgerCategories.parentId, parentId));
  }
  
  // 查询预设分类
  const defaultCategories = await db
    .select()
    .from(ledgerCategories)
    .where(and(...defaultConditions))
    .orderBy(asc(ledgerCategories.sortOrder), asc(ledgerCategories.id));
  
  // 查询用户自定义分类
  const customCategories = await db
    .select()
    .from(ledgerCategories)
    .where(and(...ledgerConditions))
    .orderBy(asc(ledgerCategories.sortOrder), asc(ledgerCategories.id));
  
  // 合并预设分类和自定义分类，预设分类在前
  const allCategories = [...defaultCategories, ...customCategories];

  // ===== 标签可见性过滤 =====
  // 仅对非-owner用户生效：读取该用户在该账本的 initial_balances，
  // 按显式可见性和新成员默认标记过滤顶级标签及其所有子孙分类。
  if (userId && ledgerId > 0) {
    try {
      // 查询该用户在该账本的角色
      const memberRows = await db
        .select({ role: ledgerMembers.role, initialBalances: ledgerMembers.initialBalances })
        .from(ledgerMembers)
        .where(and(eq(ledgerMembers.ledgerId, ledgerId), eq(ledgerMembers.userId, userId)))
        .limit(1);

      if (memberRows.length > 0) {
        const memberRole = memberRows[0].role;
        // owner 看到全部标签，不过滤
        if (scope37 ? !scope37.canManage : memberRole !== 'owner') {
          const raw = memberRows[0].initialBalances;
          if (raw) {
            const balances = JSON.parse(raw) as Record<string, unknown>;
            // 不受 type/parentId 返回列表限制：完整树用于判断顶级标签及递归子孙。
            const allLedgerCats = await db
              .select({ id: ledgerCategories.id, name: ledgerCategories.name, parentId: ledgerCategories.parentId })
              .from(ledgerCategories)
              .where(inArray(ledgerCategories.ledgerId, [0, ledgerId]));
            const hiddenIds = new Set<number>(
              allLedgerCats
                .filter(c => c.parentId === null && !readTagVisible(balances, c.name))
                .map(c => c.id)
            );

            if (hiddenIds.size > 0) {
              // BFS 收集子孙分类
              let changed = true;
              while (changed) {
                changed = false;
                for (const cat of allLedgerCats) {
                  if (!hiddenIds.has(cat.id) && cat.parentId !== null && hiddenIds.has(cat.parentId)) {
                    hiddenIds.add(cat.id);
                    changed = true;
                  }
                }
              }

              return allCategories.filter(c => !hiddenIds.has(c.id));
            }
          }
        }
      }
    } catch (e) {
      // 过滤失败时降级处理，返回全量
      if (ledgerId === 37) throw e;
      console.error('[getLedgerCategories] 标签可见性过滤失败:', e);
    }
  }

  return allCategories;
}

/**
 * 添加自定义分类
 */
async function insertLedgerCategoryRow(
  db: any,
  data: {
    ledgerId: number;
    name: string;
    type: "income" | "expense" | "branch";
    parentId: number | null;
    accountingMode: "manual_balance" | "stock_portfolio";
    icon: string;
    color: string;
    sortOrder: number;
    createdBy: number;
  }
): Promise<number> {
  // ledger_categories.id 在 Drizzle schema 中未声明 primaryKey，$returningId() 会返回空数组。
  // 直接读取 mysql2 的 insertId，确保“复制到另一端”能拿到新分类 ID。
  const [result] = await db.execute(sql`
    INSERT INTO ledger_categories
      (ledgerId, name, type, parentId, accounting_mode, icon, color, sortOrder, isDefault, createdBy)
    VALUES
      (${data.ledgerId}, ${data.name}, ${data.type}, ${data.parentId}, ${data.accountingMode},
       ${data.icon}, ${data.color}, ${data.sortOrder}, 0, ${data.createdBy})
  `);
  const insertId = Number((result as any)?.insertId);
  if (!insertId) throw new Error("分类创建失败：数据库未返回分类ID");
  return insertId;
}

async function ensureMirroredLedgerCategory(
  db: any,
  sourceCategoryId: number,
  targetType: "income" | "expense",
  createdBy: number,
  rootLedgerId: number,
  depth = 0
): Promise<number> {
  if (depth > 10) throw new Error("分类层级异常，无法复制到另一端");
  const [source] = await db
    .select()
    .from(ledgerCategories)
    .where(eq(ledgerCategories.id, sourceCategoryId))
    .limit(1);
  if (!source) throw new Error("待复制的分类不存在");
  if (source.accountingMode === "stock_portfolio") {
    throw new Error("股票持仓标签不可复制到另一端");
  }

  // 先确保父级在目标端存在，再复制当前层级，保持原有分类树结构。
  const mirroredParentId = source.parentId
    ? await ensureMirroredLedgerCategory(db, source.parentId, targetType, createdBy, rootLedgerId, depth + 1)
    : null;
  // 预设分类的 ledgerId=0；复制时必须落到当前账本，不能写入全局预设分类。
  const targetLedgerId = source.ledgerId === 0 ? rootLedgerId : source.ledgerId;
  const parentCondition = mirroredParentId
    ? eq(ledgerCategories.parentId, mirroredParentId)
    : isNull(ledgerCategories.parentId);
  const [existing] = await db
    .select({ id: ledgerCategories.id })
    .from(ledgerCategories)
    .where(
      and(
        eq(ledgerCategories.ledgerId, targetLedgerId),
        eq(ledgerCategories.type, targetType),
        eq(ledgerCategories.name, source.name),
        parentCondition
      )
    )
    .limit(1);
  if (existing) return existing.id;

  return await insertLedgerCategoryRow(db, {
    ledgerId: targetLedgerId,
    name: source.name,
    type: targetType,
    parentId: mirroredParentId,
    accountingMode: "manual_balance",
    icon: source.icon || "📝",
    color: targetType === "income" ? "#10b981" : "#ef4444",
    sortOrder: source.sortOrder,
    createdBy,
  });
}

export async function addLedgerCategory(data: {
  ledgerId: number;
  name: string;
  type: "income" | "expense" | "branch";
  parentId?: number;
  accountingMode?: "manual_balance" | "stock_portfolio";
  icon?: string;
  color?: string;
  sortOrder?: number;
  createdBy: number;
  // 用户明确确认后，才把新分类同步复制到另一端；默认不复制。
  mirrorType?: "income" | "expense";
}) {
  await assertLedger37Owner({ user: { id: data.createdBy } }, data.ledgerId);
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  // 权限验证：确认 createdBy 是该账本的成员，防止跨账本越权操作
  const memberCheck = await db
    .select({ id: ledgerMembers.id })
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, data.ledgerId),
        eq(ledgerMembers.userId, data.createdBy)
      )
    )
    .limit(1);
  if (memberCheck.length === 0) {
    throw new Error("权限不足：您不是此账本的成员，无法添加分类");
  }
  await requireLedger52CreatorInDb(db, data.ledgerId, data.createdBy);

  // 股票持仓模式只可作为37号账本的顶级标签在创建时设定，后续没有更新入口。
  if (data.accountingMode === "stock_portfolio" && (data.ledgerId !== 37 || data.parentId)) {
    throw new Error("股票持仓模式仅支持37号账本的一级标签");
  }
  if (data.parentId) {
    const [parent] = await db
      .select({ ledgerId: ledgerCategories.ledgerId, accountingMode: ledgerCategories.accountingMode })
      .from(ledgerCategories)
      .where(eq(ledgerCategories.id, data.parentId))
      .limit(1);
    if (!parent || parent.ledgerId !== data.ledgerId) {
      throw new Error("上级分类不存在或不属于当前账本");
    }
    if (parent.accountingMode === "stock_portfolio") {
      throw new Error("股票持仓标签不可添加子分类，以避免混用核算方式");
    }
  }
  
  // 如果没有指定排序，获取当前最大排序值+1
  let sortOrder = data.sortOrder;
  if (sortOrder === undefined) {
    const maxSortOrder = await db
      .select({ max: sql<number>`MAX(${ledgerCategories.sortOrder})` })
      .from(ledgerCategories)
      .where(
        and(
          eq(ledgerCategories.ledgerId, data.ledgerId),
          eq(ledgerCategories.type, data.type),
          data.parentId ? eq(ledgerCategories.parentId, data.parentId) : sql`${ledgerCategories.parentId} IS NULL`
        )
      )
      .then((rows: any[]) => rows[0]?.max || 0);
    
    sortOrder = maxSortOrder + 1;
  }
  
  const newCategoryId = await insertLedgerCategoryRow(db, {
    ledgerId: data.ledgerId,
    name: data.name,
    type: data.type,
    parentId: data.parentId || null,
    accountingMode: data.accountingMode || "manual_balance",
    icon: data.icon || "📝",
    color: data.color || (data.type === "income" ? "#10b981" : "#ef4444"),
    sortOrder: sortOrder ?? 0,
    createdBy: data.createdBy,
  });

  if (data.mirrorType && data.mirrorType !== data.type) {
    if (data.type !== "income" && data.type !== "expense") {
      throw new Error("仅收入或支出分类可以复制到另一端");
    }
    if (data.accountingMode === "stock_portfolio") {
      throw new Error("股票持仓标签不可复制到另一端");
    }
    let mirroredId: number;
    try {
      mirroredId = await ensureMirroredLedgerCategory(
        db,
        newCategoryId,
        data.mirrorType,
        data.createdBy,
        data.ledgerId
      );
    } catch (error) {
      // 复制失败时不要留下只存在于一端的半成品分类。
      await db.execute(sql`DELETE FROM ledger_categories WHERE id = ${newCategoryId}`);
      throw error;
    }
    return { id: newCategoryId, mirroredId };
  }

  return { id: newCategoryId };
}

// 52号账本的分类、设置等全局结构只能由不可变的账本创建人维护。
// YJH推荐链自动加入的普通成员仍可使用账本，但不获得这些管理权限。
async function requireLedger52CreatorInDb(db: any, ledgerId: number, userId: number): Promise<void> {
  if (Number(ledgerId) !== 52) return;
  const [ledger] = await db
    .select({ createdBy: ledgers.createdBy })
    .from(ledgers)
    .where(eq(ledgers.id, ledgerId))
    .limit(1);
  if (!ledger || Number(ledger.createdBy) !== Number(userId)) {
    throw new Error("仅52号账本创建人可以修改全局设置");
  }
}

/**
 * 更新分类排序
 */
export async function updateCategorySortOrder(categoryId: number, sortOrder: number) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  await db
    .update(ledgerCategories)
    .set({ sortOrder, updatedAt: new Date() })
    .where(eq(ledgerCategories.id, categoryId));
  
  return true;
}

/**
 * 批量更新分类排序
 */
export async function batchUpdateCategorySortOrder(updates: { id: number; sortOrder: number }[]) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 使用事务批量更新
  await Promise.all(
    updates.map(({ id, sortOrder }) =>
      db
        .update(ledgerCategories)
        .set({ sortOrder, updatedAt: new Date() })
        .where(eq(ledgerCategories.id, id))
    )
  );
  
  return true;
}

/**
 * 递归获取所有子分类ID
 */
async function getAllChildCategoryIds(db: any, parentId: number, ledgerId?: number): Promise<number[]> {
  const whereConditions: any[] = [eq(ledgerCategories.parentId, parentId)];
  // 如果提供了ledgerId，加入过滤防止跨账本污染
  if (ledgerId !== undefined && ledgerId > 0) {
    whereConditions.push(eq(ledgerCategories.ledgerId, ledgerId));
  }
  const children = await db
    .select({ id: ledgerCategories.id })
    .from(ledgerCategories)
    .where(and(...whereConditions));
  
  let allIds: number[] = [];
  for (const child of children) {
    allIds.push(child.id);
    const grandChildren = await getAllChildCategoryIds(db, child.id, ledgerId);
    allIds = allIds.concat(grandChildren);
  }
  
  return allIds;
}

/**
 * 删除分类(支持级联删除)
 */
export async function deleteLedgerCategory(categoryId: number, userId: number, cascade: boolean = false, force: boolean = false) {
  await assertLedger37ResourceOwner({ user: { id: userId } }, 'category', categoryId);
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 获取分类信息
  const category = await db
    .select()
    .from(ledgerCategories)
    .where(eq(ledgerCategories.id, categoryId))
    .then((rows: any[]) => rows[0]);
  
  if (!category) {
    throw new Error("分类不存在");
  }
  
    // 所有分类均可删除（已取消默认分类限制，isDefault字段不再作为删除保护）
  // 安全验证：确保 category.ledgerId 有效，防止跨账本误删
  if (!category.ledgerId || category.ledgerId <= 0) {
    throw new Error("分类数据异常：无法确定所属账本，拒绝执行删除操作");
  }
  // 权限验证：确认 userId 是该账本的成员，防止跨账本越权操作
  const memberCheck = await db
    .select({ id: ledgerMembers.id })
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, category.ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);
  if (memberCheck.length === 0) {
    throw new Error("权限不足：您不是此账本的成员，无法删除分类");
  }
  await requireLedger52CreatorInDb(db, category.ledgerId, userId);
  // 获取所有子分类ID（限制在同一账本内）
  const childIds = await getAllChildCategoryIds(db, categoryId, category.ledgerId);
  
  // 如果有子分类且不是级联删除,抛出错误
  if (childIds.length > 0 && !cascade) {
    throw new Error("此分类下有子分类，请确认是否级联删除");
  }
  
  // 收集所有要删除的分类ID(包括当前分类和所有子分类)
  const allIdsToDelete = [categoryId, ...childIds];
  
  // 检查是否有记录使用这些分类
  for (const id of allIdsToDelete) {
    const hasRecords = await db
      .select({ count: sql<number>`count(*)` })
      .from(ledgerRecords)
      .where(and(eq(ledgerRecords.categoryId, id), isNull(ledgerRecords.deletedAt)))
      .then((rows: any[]) => rows[0]?.count || 0);
    
    if (hasRecords > 0 && !force) {
      throw new Error("此分类或其子分类下有记录，不能删除");
    }
  }

  // 强制删除时，软删除该分类及子分类下的所有记录
  // 注意：必须同时过滤 ledgerId，防止跨账本误删（不同账本可能有相同 categoryId 的记录）
  if (force) {
    // 再次验证 ledgerId 有效性（双重保险）
    if (!category.ledgerId || category.ledgerId <= 0) {
      throw new Error("安全拒绝：分类所属账本无效，无法执行强制删除");
    }
    for (const id of allIdsToDelete) {
      await db
        .update(ledgerRecords)
        .set({ deletedAt: new Date(), deletedBy: userId } as any)
        .where(and(
          eq(ledgerRecords.categoryId, id),
          eq(ledgerRecords.ledgerId, category.ledgerId),  // 严格限制在同一账本
          isNull(ledgerRecords.deletedAt)
        ));
    }
  }
  
  // 删除所有子分类(从最深层开始删除)
  for (const id of childIds.reverse()) {
    await db.delete(ledgerCategories).where(eq(ledgerCategories.id, id));
  }
  
  // 删除当前分类
  await db.delete(ledgerCategories).where(eq(ledgerCategories.id, categoryId));
  
  return { success: true, deletedCount: allIdsToDelete.length };
}

/**
 * 获取分类使用数量
 */
export async function getCategoryUsageCount(
  ledgerId: number,
  categoryId: number,
  userId: number
) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 验证用户权限
  const member = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);
  if (member.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  
  // 查询使用该分类的记录数量
  const count = await db
    .select({ count: sql<number>`count(*)` })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.ledgerId, ledgerId),
        eq(ledgerRecords.categoryId, categoryId),
        isNull(ledgerRecords.deletedAt)
      )
    )
    .then((rows: any[]) => rows[0]?.count || 0);
  
  return { count };
}

/**
 * 分类角标：统计每个分类直接挂载的有效账目数（不含子分类），
 * 前端按三级树自行汇总。系统管理员无需是账本成员。
 */
// 标签级移动：把分类连同其下所有子分类一起挂到新的父分类下。
// 账目按 categoryId 关联，分类 ID 不变，因此账目会自动跟随。
export async function moveLedgerCategory(
  ledgerId: number,
  categoryId: number,
  newParentId: number | null
): Promise<{ movedId: number; childCount: number }> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Ledger database connection failed");

  const [rows] = await conn.execute(
    `SELECT id, name, type, parentId FROM ledger_categories WHERE ledgerId=?`,
    [ledgerId]
  );
  const all = (rows as any[]).map(r => ({
    id: Number(r.id),
    name: String(r.name),
    type: String(r.type),
    parentId: r.parentId === null || r.parentId === undefined ? null : Number(r.parentId),
  }));
  const byId = new Map(all.map(c => [c.id, c]));
  const src = byId.get(categoryId);
  if (!src) throw new Error("分类不存在");
  if ((src.parentId ?? null) === (newParentId ?? null)) throw new Error("已经在目标位置，无需移动");

  const kids = new Map<number, number[]>();
  all.forEach(c => {
    if (c.parentId !== null) {
      const arr = kids.get(c.parentId) || [];
      arr.push(c.id);
      kids.set(c.parentId, arr);
    }
  });
  const depthOf = (id: number): number => {
    let d = 1; let cur = byId.get(id);
    const seen = new Set<number>();
    while (cur && cur.parentId !== null && !seen.has(cur.id)) {
      seen.add(cur.id);
      d += 1;
      cur = byId.get(cur.parentId);
    }
    return d;
  };
  const heightOf = (id: number): number => {
    const ch = kids.get(id) || [];
    if (ch.length === 0) return 1;
    return 1 + Math.max(...ch.map(heightOf));
  };

  let target: (typeof all)[number] | undefined;
  if (newParentId !== null) {
    target = byId.get(newParentId);
    if (!target) throw new Error("目标分类不存在");
    if (target.type !== src.type) throw new Error("收入分类与支出分类之间不能互相移动");
    // 目标不能是自己或自己的子分类
    let cur: (typeof all)[number] | undefined = target;
    while (cur) {
      if (cur.id === categoryId) throw new Error("不能移动到它自己或它的子分类下面");
      cur = cur.parentId !== null ? byId.get(cur.parentId) : undefined;
    }
  }

  const dup = all.find(c =>
    c.id !== src.id && (c.parentId ?? null) === (newParentId ?? null) && c.type === src.type && c.name === src.name
  );
  if (dup) throw new Error(`目标位置下已有同名分类“${src.name}”`);

  // 只能同级平移：移动后所在的层级必须与原来一致（不会把子标签挤成四级）
  const srcDepth = depthOf(categoryId);
  const targetDepth = newParentId === null ? 1 : depthOf(newParentId) + 1;
  if (srcDepth === 1) throw new Error("一级标签不能移动");
  if (targetDepth !== srcDepth) {
    throw new Error(srcDepth === 2
      ? "二级标签只能移到另一个一级标签下"
      : "三级标签只能移到另一个二级标签下");
  }
  if (targetDepth + heightOf(categoryId) - 1 > 3) throw new Error("移动后层级会超过三级");

  await conn.execute(
    `UPDATE ledger_categories SET parentId=?, updatedAt=NOW() WHERE id=? AND ledgerId=?`,
    [newParentId, categoryId, ledgerId]
  );
  return { movedId: categoryId, childCount: heightOf(categoryId) - 1 };
}

export async function getLastRecordType(
  ledgerId: number,
  userId: number,
  isSystemAdmin: boolean
): Promise<'income' | 'expense' | null> {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  if (!isSystemAdmin) {
    const member = await db
      .select()
      .from(ledgerMembers)
      .where(
        and(
          eq(ledgerMembers.ledgerId, ledgerId),
          eq(ledgerMembers.userId, userId)
        )
      )
      .limit(1);
    if (member.length === 0) {
      throw new Error("您不是该账本的成员");
    }
  }

  const rows = await db
    .select({ type: ledgerRecords.type })
    .from(ledgerRecords)
    .where(
      and(eq(ledgerRecords.ledgerId, ledgerId), isNull(ledgerRecords.deletedAt))
    )
    .orderBy(desc(ledgerRecords.id))
    .limit(1);
  const t = (rows[0] as any)?.type;
  return t === 'income' || t === 'expense' ? t : null;
}

export async function getCategoryRecordCounts(
  ledgerId: number,
  userId: number,
  isSystemAdmin: boolean
) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  if (!isSystemAdmin) {
    const member = await db
      .select()
      .from(ledgerMembers)
      .where(
        and(
          eq(ledgerMembers.ledgerId, ledgerId),
          eq(ledgerMembers.userId, userId)
        )
      )
      .limit(1);
    if (member.length === 0) {
      throw new Error("您不是该账本的成员");
    }
  }

  const rows = await db
    .select({
      categoryId: ledgerRecords.categoryId,
      count: sql<number>`count(*)`,
    })
    .from(ledgerRecords)
    .where(
      and(eq(ledgerRecords.ledgerId, ledgerId), isNull(ledgerRecords.deletedAt))
    )
    .groupBy(ledgerRecords.categoryId);

  return (rows as any[]).map(row => ({
    categoryId: Number(row.categoryId),
    count: Number(row.count) || 0,
  }));
}

/**
 * 批量替换分类
 */
export async function replaceLedgerCategory(
  ledgerId: number,
  sourceCategoryId: number,
  targetCategoryId: number,
  userId: number
) {
  await assertLedger37Owner({ user: { id: userId } }, ledgerId);
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 验证用户权限
  const member2 = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);
  if (member2.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  await requireLedger52CreatorInDb(db, ledgerId, userId);
  
  // 验证源分类和目标分类是否存在
  const sourceCategory = await db
    .select()
    .from(ledgerCategories)
    .where(eq(ledgerCategories.id, sourceCategoryId))
    .then((rows: any[]) => rows[0]);
  
  const targetCategory = await db
    .select()
    .from(ledgerCategories)
    .where(eq(ledgerCategories.id, targetCategoryId))
    .then((rows: any[]) => rows[0]);
  
  if (!sourceCategory || !targetCategory) {
    throw new Error("分类不存在");
  }
  if (Number(sourceCategory.ledgerId) !== Number(ledgerId) || Number(targetCategory.ledgerId) !== Number(ledgerId)) {
    throw new Error("分类必须属于同一账本");
  }
  
  // 执行批量更新
  const result = await db
    .update(ledgerRecords)
    .set({ categoryId: targetCategoryId, updatedAt: sql`NOW()` })
    .where(
      and(
        eq(ledgerRecords.ledgerId, ledgerId),
        eq(ledgerRecords.categoryId, sourceCategoryId)
      )
    );
  
  // 获取更新的记录数
  const affectedCount = await db
    .select({ count: sql<number>`count(*)` })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.ledgerId, ledgerId),
        eq(ledgerRecords.categoryId, targetCategoryId),
        isNull(ledgerRecords.deletedAt)
      )
    )
    .then((rows: any[]) => rows[0]?.count || 0);
  
  return { 
    success: true, 
    affectedCount,
    sourceCategoryName: sourceCategory.name,
    targetCategoryName: targetCategory.name
  };
}

/**
 * 更新分类信息
 */
export async function updateLedgerCategory(
  categoryId: number,
  data: {
    name?: string;
    icon?: string;
    color?: string;
  },
  userId?: number
) {
  await assertLedger37ResourceOwner({ user: { id: userId ?? 0 } }, 'category', categoryId);
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  // 获取分类信息（用于权限验证）
  if (userId !== undefined) {
    const category = await db
      .select({ id: ledgerCategories.id, ledgerId: ledgerCategories.ledgerId })
      .from(ledgerCategories)
      .where(eq(ledgerCategories.id, categoryId))
      .then((rows: any[]) => rows[0]);
    if (!category) {
      throw new Error("分类不存在");
    }
    if (!category.ledgerId || category.ledgerId <= 0) {
      throw new Error("分类数据异常：无法确定所属账本");
    }
    // 权限验证：确认 userId 是该账本的成员
    const memberCheck = await db
      .select({ id: ledgerMembers.id })
      .from(ledgerMembers)
      .where(
        and(
          eq(ledgerMembers.ledgerId, category.ledgerId),
          eq(ledgerMembers.userId, userId)
        )
      )
      .limit(1);
    if (memberCheck.length === 0) {
      throw new Error("权限不足：您不是此账本的成员，无法修改分类");
    }
    await requireLedger52CreatorInDb(db, category.ledgerId, userId);
  }
  // 仅处理本次显式改名：当前名称与当前配置一起提交，不追溯/合并以前遗留数据。
  if (data.name !== undefined) {
    const { getDbTransactionConnection } = await import('./db');
    const { renameLedgerCategoryPreservingConfig } = await import('./ledger-category-rename');
    const connection = await getDbTransactionConnection();
    if (!connection) throw new Error("Ledger database connection failed");
    try {
      return await renameLedgerCategoryPreservingConfig(connection, categoryId, { ...data, name: data.name });
    } finally {
      (connection as any).release?.();
    }
  }

  await db
    .update(ledgerCategories)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(ledgerCategories.id, categoryId));
  return true;
}

/**
 * 获取账本成员列表
 */
export async function getLedgerMembers(ledgerId: number, userId: number, userRole?: string, isViewingAs = false) {
  const scope37 = ledgerId === 37 ? await getLedger37Access({ user: { id: userId }, isViewingAs }) : null;
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  console.log("[getLedgerMembers] 开始获取成员列表，参数:", { ledgerId, userId });
  
  // 检查用户是否是账本成员
  const membership = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);
  
  // 系统级 admin/super_admin 直接跳过成员检查（与 getLedgerById 逻辑一致）
  const isSysAdmin = ledgerId !== 37 && (userRole === 'admin' || userRole === 'super_admin');
  if (membership.length === 0 && !isSysAdmin && !scope37?.canManage) {
    throw new Error("您不是此账本的成员");
  }

  // 52号账本的成员管理仅向创建人展示统一智能钱包余额。
  // 这不是 52 账本内的订单金额，而是用户全局 USDT 钱包余额：基础余额 + 非 CNY/非基础快照调账。
  const currentMemberRole = membership[0]?.role;
  const canViewWalletBalance = ledgerId === 52 && currentMemberRole === 'owner';

  // 获取所有成员，关联users表获取username和avatar
  const members = await db
    .select({
      id: ledgerMembers.id,
      userId: ledgerMembers.userId,
      role: ledgerMembers.role,
      nickname: ledgerMembers.nickname,
      canEdit: ledgerMembers.canEdit,
      canDelete: ledgerMembers.canDelete,
      canInvite: ledgerMembers.canInvite,
      createdAt: ledgerMembers.createdAt,
      updatedAt: ledgerMembers.updatedAt,
      memberType: ledgerMembers.memberType,
      username: users.username,
      avatar: users.avatar,
      realName: users.name,
    })
    .from(ledgerMembers)
    .leftJoin(users, eq(ledgerMembers.userId, users.id))
    .where(eq(ledgerMembers.ledgerId, ledgerId))
    .orderBy(ledgerMembers.createdAt);
  
  console.log("[getLedgerMembers] 成员列表:", members);
  
  // 对于AI分身且userId=0的旧数据，查询请求者的头像作为补唇
  let currentUserAvatar: string | null = null;
  let currentUserUsername: string | null = null;
  const hasLegacyAI = members.some(m => m.memberType === 'ai' && m.userId === 0);
  if (hasLegacyAI) {
    const currentUserInfo = await db
      .select({ avatar: users.avatar, username: users.username })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (currentUserInfo.length > 0) {
      currentUserAvatar = currentUserInfo[0].avatar;
      currentUserUsername = currentUserInfo[0].username;
    }
  }
  
  // 标记当前用户
  const membersWithCurrentFlag = members.map(member => ({
    ...member,
    // AI分身且userId=0时，用请求者的头像和用户名补唇
    avatar: (member.memberType === 'ai' && member.userId === 0) ? currentUserAvatar : member.avatar,
    username: (member.memberType === 'ai' && member.userId === 0) ? currentUserUsername : member.username,
    isCurrentUser: member.userId === userId
  }));
  
  // 排序规则：
  // 1. 当前用户（真人）排在第一位
  // 2. AI分身紧跟其对应真人后面（按userId匹配）
  // 3. 其他真人成员按加入时间排列
  // 4. AI分身不出现在真人列表末尾
  
  // 先分离真人和AI分身
  const realMembers = membersWithCurrentFlag.filter(m => m.memberType !== 'ai');
  const aiMembers = membersWithCurrentFlag.filter(m => m.memberType === 'ai');
  
  // 真人按「当前用户优先」排序
  realMembers.sort((a, b) => {
    if (a.isCurrentUser) return -1;
    if (b.isCurrentUser) return 1;
    return 0;
  });
  
  // 将AI分身插入到对应真人后面
  const sortedMembers: typeof membersWithCurrentFlag = [];
  for (const real of realMembers) {
    sortedMembers.push(real);
    // 找到该真人对应的AI分身（同userId，memberType='ai'）
    const correspondingAI = aiMembers.find(ai => ai.userId === real.userId);
    if (correspondingAI) {
      sortedMembers.push(correspondingAI);
    }
  }
  // 如果有孤立的AI分身（找不到对应真人），追加到末尾
  for (const ai of aiMembers) {
    if (!sortedMembers.includes(ai)) {
      sortedMembers.push(ai);
    }
  }
  
  // 最终去重保险：按 userId 去重，保留第一条（防止数据库异常导致重复）
  const seenUserIds = new Set<number>();
  const deduped = sortedMembers.filter(m => {
    if (seenUserIds.has(m.userId)) return false;
    seenUserIds.add(m.userId);
    return true;
  });

  const walletBalanceByUserId = new Map<number, number>();
  if (canViewWalletBalance) {
    const memberUserIds = deduped
      .filter((member) => member.memberType !== 'ai' && Number(member.userId) > 0)
      .map((member) => Number(member.userId));
    if (memberUserIds.length > 0) {
      const conn = await getDbConnection();
      if (conn) {
        const placeholders = memberUserIds.map(() => '?').join(',');
        const [balanceRows] = await (conn as any).execute(
          `SELECT u.id AS user_id,
                  CAST(u.balance AS DECIMAL(20,8)) + COALESCE(SUM(
                    CASE
                      WHEN COALESCE(m.note, '') NOT LIKE '[CNY]%'
                       AND COALESCE(m.note, '') NOT LIKE '[BALANCE_BASE]%'
                      THEN m.amount ELSE 0
                    END
                  ), 0) AS wallet_balance
           FROM users u
           LEFT JOIN af_manual_balances m ON m.user_id = u.id
           WHERE u.id IN (${placeholders})
           GROUP BY u.id, u.balance`,
          memberUserIds,
        ) as any[];
        for (const row of (Array.isArray(balanceRows) ? balanceRows : [])) {
          walletBalanceByUserId.set(Number(row.user_id), Number(row.wallet_balance ?? 0));
        }
      }
    }
  }

  return (scope37 && !scope37.canManage ? deduped.filter(m => m.userId === userId) : deduped).map((member) => ({
    ...member,
    walletBalance: canViewWalletBalance && member.memberType !== 'ai'
      ? (walletBalanceByUserId.get(Number(member.userId)) ?? 0)
      : null,
  }));
}

/**
 * 生成邀请token
 */
export async function generateInviteToken(ledgerId: number, userId: number) {
  await assertLedger37Owner({ user: { id: userId } }, ledgerId);
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  // 验证用户是否是账本创建者
  const ledger = await db
    .select()
    .from(ledgers)
    .where(eq(ledgers.id, ledgerId))
    .limit(1);

  if (ledger.length === 0) {
    throw new Error("账本不存在");
  }

  if (ledger[0].createdBy !== userId) {
    throw new Error("只有账本创建人可以生成邀请链接");
  }

  // 生成唯一的token（使用ledgerId + 随机字符串）
  const { nanoid } = await import("nanoid");
  const token = `${ledgerId}-${nanoid(16)}`;

  return token;
}

/**
 * 通过邀请token加入账本
 */
export async function joinLedgerByToken(token: string, userId: number) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  // 从token中解析ledgerId
  const parts = token.split("-");
  if (parts.length < 2) {
    throw new Error("无效的邀请链接");
  }

  const ledgerId = parseInt(parts[0]);
  if (isNaN(ledgerId)) {
    throw new Error("无效的邀请链接");
  }

  // 验证账本是否存在
  const ledger = await db
    .select()
    .from(ledgers)
    .where(eq(ledgers.id, ledgerId))
    .limit(1);

  if (ledger.length === 0) {
    throw new Error("账本不存在");
  }

  // 52号账本成员只能由创建人在成员管理中逐个添加；不接受通用邀请链接自助加入。
  if (ledgerId === 52) {
    throw new Error("52号账本不支持通过邀请链接加入，请联系账本创建人添加成员");
  }

  // 检查用户是否已经是成员
  const existingMember = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);

  if (existingMember.length > 0) {
    throw new Error("您已经是该账本的成员");
  }

  // 读取账本默认权限
  const defaultPermsT = await db.execute(
    sql`SELECT default_permission_view, default_permission_add, default_permission_edit, default_permission_delete, default_permission_backup FROM ledgers WHERE id = ${ledgerId}`
  );
  const defRowT = (Array.isArray((defaultPermsT as any)[0]) ? (defaultPermsT as any)[0][0] : (defaultPermsT as any)[0]) || {};

  // 添加用户为账本成员（使用账本默认权限）- 使用原始 SQL 避免 Drizzle 驼峰列名问题
  const connT = await getDbConnection();
  if (!connT) throw new Error("Database connection failed");
  const VALID_PERMS_T = ['all', 'own', 'none'];
  const tSanitize = (v: string | undefined, fb: string) => { const x = v || fb; return VALID_PERMS_T.includes(x) ? x : fb; };
  const tPermView = tSanitize(defRowT.default_permission_view, "all");
  const tPermAdd = tSanitize(defRowT.default_permission_add, "all");
  const tPermEdit = tSanitize(defRowT.default_permission_edit, "own");
  const tPermDel = tSanitize(defRowT.default_permission_delete, "own");
  await connT.execute(
    `INSERT INTO ledger_members (ledgerId, userId, role, member_type, permission_view, permission_add, permission_edit, permission_delete, canEdit, canDelete, canInvite, initial_balances) VALUES (?, ?, 'member', 'real', ?, ?, ?, ?, 1, 0, 0, ?)`,
    [ledgerId, userId, tPermView, tPermAdd, tPermEdit, tPermDel, createNewMemberInitialBalances(ledgerId)]
  );

  // 自动初始化拨比：继承直接邀请人的完整波比配置
  try {
    await initAfPayoutRatiosFromInviter(ledgerId, userId);
  } catch (e) {
    console.error('[joinLedgerByToken] 初始化默认拨比失败:', e);
  }

  return ledger[0];
}

/**
 * 移除账本成员
 */
export async function removeLedgerMember(ledgerId: number, operatorId: number, targetUserId: number) {
  await assertLedger37Owner({ user: { id: operatorId } }, ledgerId);
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  // 验证操作者是否是账本创建者
  const ledger = await db
    .select()
    .from(ledgers)
    .where(eq(ledgers.id, ledgerId))
    .limit(1);

  if (ledger.length === 0) {
    throw new Error("账本不存在");
  }

  const isFounder = ledger[0].createdBy === operatorId;

  // 不能移除创建者自己
  if (targetUserId === ledger[0].createdBy) {
    throw new Error("不能移除账本创建人");
  }

  // 非创始人仅管理员可移除，且只能移除普通成员或资金方
  if (!isFounder) {
    const operator = await db
      .select({ role: ledgerMembers.role })
      .from(ledgerMembers)
      .where(and(eq(ledgerMembers.ledgerId, ledgerId), eq(ledgerMembers.userId, operatorId)))
      .limit(1);
    if (operator.length === 0 || operator[0].role !== 'admin') {
      throw new Error("只有账本创建人或管理员可以移除成员");
    }
    const target = await db
      .select({ role: ledgerMembers.role })
      .from(ledgerMembers)
      .where(and(eq(ledgerMembers.ledgerId, ledgerId), eq(ledgerMembers.userId, targetUserId)))
      .limit(1);
    if (target.length > 0 && target[0].role !== 'member' && target[0].role !== 'funder') {
      throw new Error("管理员不能移除其他管理员");
    }
  }

  // 移除成员
  await db
    .delete(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, targetUserId)
      )
    );
}

/**
 * 获取账本成员权限列表
 */
export async function getMemberPermissions(ledgerId: number, requestUserId: number) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 获取账本信息
  const ledger = await db
    .select()
    .from(ledgers)
    .where(eq(ledgers.id, ledgerId))
    .limit(1);
  
  if (ledger.length === 0) {
    throw new Error("账本不存在");
  }
  
  // 验证请求用户是否是账本成员
  const currentMember = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, requestUserId)
      )
    )
    .limit(1);
  
  if (currentMember.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  
  const currentUserRole = currentMember[0].role;
  const isOwner = ledger[0].createdBy === requestUserId;
  // 创始人或管理员可查看全部成员（用于首页头像成员面板）。
  const canViewAllMembers = isOwner || currentUserRole === 'admin';
  
  // 获取成员列表
  let members;
  if (canViewAllMembers) {
    // 创建人可以看到所有成员
    members = await db
      .select({
        id: ledgerMembers.id,
        userId: ledgerMembers.userId,
        role: ledgerMembers.role,
        permissionView: ledgerMembers.permissionView,
        permissionAdd: ledgerMembers.permissionAdd,
        permissionEdit: ledgerMembers.permissionEdit,
        permissionDelete: ledgerMembers.permissionDelete,
        permissionBackup: ledgerMembers.permissionBackup,
      })
      .from(ledgerMembers)
      .where(eq(ledgerMembers.ledgerId, ledgerId));
  } else {
    // 普通成员只能看到自己
    members = await db
      .select({
        id: ledgerMembers.id,
        userId: ledgerMembers.userId,
        role: ledgerMembers.role,
        permissionView: ledgerMembers.permissionView,
        permissionAdd: ledgerMembers.permissionAdd,
        permissionEdit: ledgerMembers.permissionEdit,
        permissionDelete: ledgerMembers.permissionDelete,
        permissionBackup: ledgerMembers.permissionBackup,
      })
      .from(ledgerMembers)
      .where(
        and(
          eq(ledgerMembers.ledgerId, ledgerId),
          eq(ledgerMembers.userId, requestUserId)
        )
      );
  }
  
  // 将当前用户排在第一位
  const sortedMembers = members.sort((a, b) => {
    if (a.userId === requestUserId) return -1;
    if (b.userId === requestUserId) return 1;
    return 0;
  });
  
  return {
    ledgerName: ledger[0].name,
    currentUserRole,
    ownerUserId: ledger[0].createdBy,
    isOwner,
    canManageMembers: canViewAllMembers,
    members: sortedMembers,
    defaultPermissions: {
      view: ledger[0].defaultPermissionView,
      add: ledger[0].defaultPermissionAdd,
      edit: ledger[0].defaultPermissionEdit,
      delete: ledger[0].defaultPermissionDelete,
      backup: ledger[0].defaultPermissionBackup || 'allow',
    },
  };
}

/**
 * 更新成员权限
 */
export async function updateMemberPermission(
  ledgerId: number,
  memberId: number,
  permissionType: "view" | "add" | "edit" | "delete" | "backup",
  permissionValue: "all" | "own" | "none" | "allow",
  requestUserId: number
) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 验证请求用户是否是账本创建者
  const ledger = await db
    .select()
    .from(ledgers)
    .where(eq(ledgers.id, ledgerId))
    .limit(1);
  
  if (ledger.length === 0) {
    throw new Error("账本不存在");
  }
  
  if (ledger[0].createdBy !== requestUserId) {
    throw new Error("只有账本创建者可以修改权限设置");
  }
  
  // 验证成员是否属于该账本
  const member = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.id, memberId),
        eq(ledgerMembers.ledgerId, ledgerId)
      )
    )
    .limit(1);
  
  if (member.length === 0) {
    throw new Error("成员不存在");
  }
  
  // 不能修改创建者的权限
  if (member[0].role === "owner") {
    throw new Error("不能修改创建者的权限");
  }
  
  // 根据权限类型更新对应字段（使用原生 SQL 参数绑定，避免 Drizzle 枚举字段处理问题）
  const columnMap: Record<string, string> = {
    view: 'permission_view',
    add: 'permission_add',
    edit: 'permission_edit',
    delete: 'permission_delete',
    backup: 'permission_backup',
  };
  const columnName = columnMap[permissionType];
  if (!columnName) throw new Error(`无效的权限类型: ${permissionType}`);
  
  const conn = await getDbConnection();
  if (!conn) throw new Error('Database connection failed');
  await conn.execute(
    `UPDATE ledger_members SET \`${columnName}\` = ? WHERE \`id\` = ?`,
    [String(permissionValue), memberId]
  );
  
  return { success: true };
}

/**
 * 更新默认成员权限
 */
export async function updateDefaultPermission(
  ledgerId: number,
  permissionType: "view" | "add" | "edit" | "delete" | "backup",
  permissionValue: "all" | "own" | "none" | "allow",
  requestUserId: number
) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 验证请求用户是否是账本创建者
  const ledger = await db
    .select()
    .from(ledgers)
    .where(eq(ledgers.id, ledgerId))
    .limit(1);
  
  if (ledger.length === 0) {
    throw new Error("账本不存在");
  }
  
  if (ledger[0].createdBy !== requestUserId) {
    throw new Error("只有账本创建者可以修改默认权限设置");
  }
  // 根据权限类型更新对应字段（使用原生 SQL 参数绑定，避免 Drizzle 枚举字段处理问题）
  const defaultColumnMap: Record<string, string> = {
    view: 'default_permission_view',
    add: 'default_permission_add',
    edit: 'default_permission_edit',
    delete: 'default_permission_delete',
    backup: 'default_permission_backup',
  };
  const defaultColumnName = defaultColumnMap[permissionType];
  if (!defaultColumnName) throw new Error(`无效的权限类型: ${permissionType}`);
  
  const conn = await getDbConnection();
  if (!conn) throw new Error('Database connection failed');
  await conn.execute(
    `UPDATE ledgers SET \`${defaultColumnName}\` = ? WHERE \`id\` = ?`,
    [String(permissionValue), ledgerId]
  );
  
  return { success: true };
}

/**
 * 获取账本的AI雇员列表
 */
export async function getAIEmployees(ledgerId: number, requestUserId: number) {
  // 使用原生SQL查询，避免Drizzle ORM列映射问题
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database connection failed");
  
  // 验证请求用户是否是账本成员
  const [memberRows] = await conn.execute(
    'SELECT id FROM ledger_members WHERE ledgerId = ? AND userId = ? LIMIT 1',
    [ledgerId, requestUserId]
  ) as any;
  
  if (!memberRows || memberRows.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  
  // 获取所有AI分身，并join users表获取用户头像
  const [aiRows] = await conn.execute(
    `SELECT m.id, m.ledgerId, m.userId, m.role, m.nickname, 
            m.member_type as memberType, m.avatar_type as avatarType, m.createdAt,
            u.avatar as avatarUrl, u.username
     FROM ledger_members m
     LEFT JOIN users u ON m.userId = u.id
     WHERE m.ledgerId = ? AND m.member_type = 'ai'`,
    [ledgerId]
  ) as any;
  
  return aiRows || [];
}

/**
 * 添加AI雇员到账本
 */
export async function addAIEmployee(
  ledgerId: number,
  avatarType: string,
  nickname: string,
  requestUserId: number
) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 验证请求用户是否是账本成员
  const membership = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, requestUserId)
      )
    )
    .limit(1);
  
  if (membership.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  
  // 检查该头像类型是否已存在
  const existing = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.memberType, 'ai'),
        eq(ledgerMembers.avatarType, avatarType)
      )
    )
    .limit(1);
  
  if (existing.length > 0) {
    throw new Error("该虚拟成员已添加");
  }
  
  // 添加AI分身，使用原生SQL绕过Drizzle ORM的列映射问题
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database connection failed");
  
  await conn.execute(
    `INSERT INTO ledger_members 
     (ledgerId, userId, role, nickname, member_type, avatar_type, 
      permission_view, permission_add, permission_edit, permission_delete, 
      canEdit, canDelete, canInvite) 
     VALUES (?, ?, 'member', ?, 'ai', ?, 'all', 'all', 'own', 'own', 1, 0, 0)`,
    [ledgerId, requestUserId, nickname, avatarType]
  );
  
  return { success: true };
}

/**
 * 开关AI分身：开启则自动创建，关闭则删除
 * 使用原生SQL绕过Drizzle ORM的列映射问题和UNIQUE KEY约束
 */
export async function toggleAIEmployee(
  ledgerId: number,
  enabled: boolean,
  requestUserId: number
) {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database connection failed");

  // 验证请求用户是否是账本成员（非 AI 成员）
  const [memberRows] = await conn.execute(
    'SELECT id FROM ledger_members WHERE ledgerId = ? AND userId = ? AND member_type = ? LIMIT 1',
    [ledgerId, requestUserId, 'real']
  ) as any;

  if (!memberRows || memberRows.length === 0) {
    throw new Error("您不是该账本的成员");
  }

  // 查找该用户已有的AI分身
  const [aiRows] = await conn.execute(
    'SELECT id FROM ledger_members WHERE ledgerId = ? AND userId = ? AND member_type = ? LIMIT 1',
    [ledgerId, requestUserId, 'ai']
  ) as any;

  const hasAI = aiRows && aiRows.length > 0;

  if (enabled) {
    // 开启：如果还没有AI分身则创建
    if (!hasAI) {
      // 获取用户名称
      const [userRows] = await conn.execute(
        'SELECT username FROM users WHERE id = ? LIMIT 1',
        [requestUserId]
      ) as any;
      const nickname = userRows?.[0]?.username || 'AI分身';

      // 先清理可能存在的所有旧AI分身记录（防止重复，同时清理userId=0的旧数据）
      await conn.execute(
        'DELETE FROM ledger_members WHERE ledgerId = ? AND member_type = ? AND (userId = ? OR userId = 0)',
        [ledgerId, 'ai', requestUserId]
      );

      // 使用原生SQL插入，只包含数据库实际存在的列
      await conn.execute(
        `INSERT INTO ledger_members 
         (ledgerId, userId, role, nickname, member_type, avatar_type, 
          permission_view, permission_add, permission_edit, permission_delete, 
          canEdit, canDelete, canInvite) 
         VALUES (?, ?, 'member', ?, 'ai', 'user', 'all', 'all', 'own', 'own', 1, 0, 0)`,
        [ledgerId, requestUserId, nickname]
      );
    } else {
      // 已有AI分身，清理重复的，只保留第一个
      const [allAiRows] = await conn.execute(
        'SELECT id FROM ledger_members WHERE ledgerId = ? AND userId = ? AND member_type = ? ORDER BY id ASC',
        [ledgerId, requestUserId, 'ai']
      ) as any;
      if (allAiRows && allAiRows.length > 1) {
        // 删除除第一个以外的所有重复AI分身
        const idsToDelete = allAiRows.slice(1).map((r: any) => r.id);
        await conn.execute(
          `DELETE FROM ledger_members WHERE id IN (${idsToDelete.join(',')})`,
        );
      }
    }
    return { success: true, enabled: true };
  } else {
    // 关闭：删除该用户在该账本的所有AI分身（确保彻底清理）
    // 同时清理userId=requestUserId和userId=0的旧数据
    await conn.execute(
      'DELETE FROM ledger_members WHERE ledgerId = ? AND member_type = ? AND (userId = ? OR userId = 0)',
      [ledgerId, 'ai', requestUserId]
    );
    return { success: true, enabled: false };
  }
}

/**
 * 删除账本中的AI雇员
 */
export async function removeAIEmployee(
  ledgerId: number,
  employeeId: number,
  requestUserId: number
) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 验证请求用户是否是账本成员
  const membership = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, requestUserId)
      )
    )
    .limit(1);
  
  if (membership.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  
  // 验证要删除的是AI雇员
  const employee = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.id, employeeId),
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.memberType, 'ai')
      )
    )
    .limit(1);
  
  if (employee.length === 0) {
    throw new Error("AI雇员不存在");
  }
  
  // 删除AI雇员
  await db
    .delete(ledgerMembers)
    .where(eq(ledgerMembers.id, employeeId));
  
  return { success: true };
}

/**
 * 更新账本信息
 */
export async function updateLedger(
  ledgerId: number,
  requestUserId: number,
  data: {
    name?: string;
    description?: string;
  }
) {
  await assertLedger37Owner({ user: { id: requestUserId } }, ledgerId);
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 验证请求用户是否是账本成员
  const membership = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, requestUserId)
      )
    )
    .limit(1);
  
  if (membership.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  await requireLedger52CreatorInDb(db, ledgerId, requestUserId);
  
  // 更新账本信息
  const updateData: any = {};
  if (data.name !== undefined) updateData.name = data.name;
  if (data.description !== undefined) updateData.description = data.description;
  
  if (Object.keys(updateData).length > 0) {
    await db
      .update(ledgers)
      .set(updateData)
      .where(eq(ledgers.id, ledgerId));
  }
  
  return { success: true };
}

/**
 * 更新成员昵称
 */
export async function updateMemberNickname(
  ledgerId: number,
  requestUserId: number,
  nickname: string
) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 验证请求用户是否是账本成员
  const membership = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, requestUserId)
      )
    )
    .limit(1);
  
  if (membership.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  
  // 更新成员昵称
  await db
    .update(ledgerMembers)
    .set({ nickname })
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, requestUserId)
      )
    );
  
  return { success: true };
}

/**
 * 获取账本报表数据
 */
export async function getLedgerReport(
  ledgerId: number,
  requestUserId: number,
  year: number,
  startDate?: string,
  endDate?: string
) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 验证请求用户是否是账本成员并获取权限
  const membership = await db
    .select({
      permissionView: ledgerMembers.permissionView,
      role: ledgerMembers.role,
    })
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, requestUserId)
      )
    )
    .limit(1);
  
  if (membership.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  
  const userPermission = membership[0].permissionView;
  
  // 检查查看权限
  if (userPermission === 'none') {
    // 不允许查看，返回空数据
    return {
      income: 0,
      expense: 0,
      memberStats: [],
      monthlyStats: Array.from({ length: 12 }, (_, i) => ({
        month: i + 1,
        income: 0,
        expense: 0,
      })),
      dailyStats: [],
      categoryStats: { income: [], expense: [] },
    };
  }
  
  // 构建权限筛选条件
  const permissionCondition = userPermission === 'own'
    ? sql`${ledgerRecords.createdBy} = ${requestUserId}`
    : undefined;
  
  // 获取年度统计数据
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  
  // 获取年度总收入和支出
  const yearlyStats = await db
    .select({
      totalIncome: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerRecords.type} = 'income' THEN ${ledgerRecords.amount} ELSE 0 END), 0)`,
      totalExpense: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerRecords.type} = 'expense' THEN ${ledgerRecords.amount} ELSE 0 END), 0)`,
    })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.ledgerId, ledgerId),
        sql`${ledgerRecords.recordDate} >= ${yearStart}`,
        sql`${ledgerRecords.recordDate} <= ${yearEnd}`,
        isNull(ledgerRecords.deletedAt),
        permissionCondition
      )
    );
  
  const income = Number(yearlyStats[0]?.totalIncome || 0);
  const expense = Number(yearlyStats[0]?.totalExpense || 0);
  
  // 获取成员统计数据
  const memberStatsRaw = await db
    .select({
      userId: ledgerRecords.createdBy,
      totalIncome: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerRecords.type} = 'income' THEN ${ledgerRecords.amount} ELSE 0 END), 0)`,
      totalExpense: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerRecords.type} = 'expense' THEN ${ledgerRecords.amount} ELSE 0 END), 0)`,
    })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.ledgerId, ledgerId),
        sql`${ledgerRecords.recordDate} >= ${yearStart}`,
        sql`${ledgerRecords.recordDate} <= ${yearEnd}`,
        isNull(ledgerRecords.deletedAt),
        permissionCondition
      )
    )
    .groupBy(ledgerRecords.createdBy);
  
  // 获取成员昵称和用户名
  const members = await db
    .select({
      userId: ledgerMembers.userId,
      nickname: ledgerMembers.nickname,
      username: users.username,
      avatar: users.avatar,
    })
    .from(ledgerMembers)
    .leftJoin(users, eq(ledgerMembers.userId, users.id))
    .where(eq(ledgerMembers.ledgerId, ledgerId));
  
  const memberInfoMap = new Map(members.map((m: any) => [m.userId, m]));
  
  const memberStats = memberStatsRaw.map((stat: any) => {
    const memberInfo = memberInfoMap.get(stat.userId);
    return {
      userId: stat.userId,
      nickname: memberInfo?.nickname,
      username: memberInfo?.username,
      avatar: memberInfo?.avatar,
      income: Number(stat.totalIncome || 0),
      expense: Number(stat.totalExpense || 0),
    };
  });
  
  // 获取月度统计数据
  const monthlyStatsRaw = await db
    .select({
      month: sql<number>`MONTH(${ledgerRecords.recordDate})`,
      totalIncome: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerRecords.type} = 'income' THEN ${ledgerRecords.amount} ELSE 0 END), 0)`,
      totalExpense: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerRecords.type} = 'expense' THEN ${ledgerRecords.amount} ELSE 0 END), 0)`,
    })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.ledgerId, ledgerId),
        sql`${ledgerRecords.recordDate} >= ${yearStart}`,
        sql`${ledgerRecords.recordDate} <= ${yearEnd}`,
        isNull(ledgerRecords.deletedAt),
        permissionCondition
      )
    )
    .groupBy(sql`MONTH(${ledgerRecords.recordDate})`);
  
  const monthlyStats = Array.from({ length: 12 }, (_, i) => {
    const monthData = monthlyStatsRaw.find((m: any) => Number(m.month) === i + 1);
    return {
      month: i + 1,
      income: Number(monthData?.totalIncome || 0),
      expense: Number(monthData?.totalExpense || 0),
    };
  });
  
  // 获取分类统计数据
  const categoryStatsRaw = await db
    .select({
      categoryId: ledgerRecords.categoryId,
      type: ledgerRecords.type,
      totalAmount: sql<number>`COALESCE(SUM(${ledgerRecords.amount}), 0)`,
    })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.ledgerId, ledgerId),
        sql`${ledgerRecords.recordDate} >= ${yearStart}`,
        sql`${ledgerRecords.recordDate} <= ${yearEnd}`,
        isNull(ledgerRecords.deletedAt),
        permissionCondition
      )
    )
    .groupBy(ledgerRecords.categoryId, ledgerRecords.type);
  
  // 获取分类名称
  const categoryIds = categoryStatsRaw.map((c: any) => c.categoryId);
  let categories: any[] = [];
  if (categoryIds.length > 0) {
    categories = await db
      .select({
        id: ledgerCategories.id,
        name: ledgerCategories.name,
      })
      .from(ledgerCategories)
      .where(sql`${ledgerCategories.id} IN (${sql.join(categoryIds, sql`, `)})`);
  }
  
  const categoryNameMap = new Map(categories.map((c: any) => [c.id, c.name]));
  
  const expenseCategories = categoryStatsRaw
    .filter((c: any) => c.type === 'expense')
    .map((c: any) => ({
      category: categoryNameMap.get(c.categoryId) || '未分类',
      amount: Number(c.totalAmount || 0),
    }))
    .sort((a: any, b: any) => b.amount - a.amount);
  
  const incomeCategories = categoryStatsRaw
    .filter((c: any) => c.type === 'income')
    .map((c: any) => ({
      category: categoryNameMap.get(c.categoryId) || '未分类',
      amount: Number(c.totalAmount || 0),
    }))
    .sort((a: any, b: any) => b.amount - a.amount);
  
  // 获取最近时间范围的统计数据
  // 如果提供了 startDate 和 endDate，则使用自定义时间范围
  // 否则使用最近30天
  let recentStartDate: string;
  let recentEndDate: string;
  let daysPassed: number;
  
  if (startDate && endDate) {
    recentStartDate = startDate;
    recentEndDate = endDate;
    // 计算天数
    const start = new Date(startDate);
    const end = new Date(endDate);
    daysPassed = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  } else {
    const today = new Date();
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(today.getDate() - 29); // 包含当天共30天
    recentStartDate = thirtyDaysAgo.toISOString().split('T')[0];
    recentEndDate = today.toISOString().split('T')[0];
    daysPassed = 30;
  }
  
  const recentStats = await db
    .select({
      totalIncome: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerRecords.type} = 'income' THEN ${ledgerRecords.amount} ELSE 0 END), 0)`,
      totalExpense: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerRecords.type} = 'expense' THEN ${ledgerRecords.amount} ELSE 0 END), 0)`,
    })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.ledgerId, ledgerId),
        sql`${ledgerRecords.recordDate} >= ${recentStartDate}`,
        sql`${ledgerRecords.recordDate} <= ${recentEndDate}`,
        isNull(ledgerRecords.deletedAt)
      )
    );
  
  const recentIncome = Number(recentStats[0]?.totalIncome || 0);
  const recentExpense = Number(recentStats[0]?.totalExpense || 0);
  
  // 获取最近30天每日收支数据
  const dailyStatsRaw = await db
    .select({
      date: ledgerRecords.recordDate,
      totalIncome: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerRecords.type} = 'income' THEN ${ledgerRecords.amount} ELSE 0 END), 0)`,
      totalExpense: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerRecords.type} = 'expense' THEN ${ledgerRecords.amount} ELSE 0 END), 0)`,
    })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.ledgerId, ledgerId),
        sql`${ledgerRecords.recordDate} >= ${recentStartDate}`,
        sql`${ledgerRecords.recordDate} <= ${recentEndDate}`,
        isNull(ledgerRecords.deletedAt)
      )
    )
    .groupBy(ledgerRecords.recordDate)
    .orderBy(asc(ledgerRecords.recordDate));
  
  // 生成完整的日期范围数据(包含没有记录的日期)
  const dailyStats = [];
  const startDateObj = new Date(recentStartDate);
  for (let i = 0; i < daysPassed; i++) {
    const currentDate = new Date(startDateObj);
    currentDate.setDate(startDateObj.getDate() + i);
    const dateStr = currentDate.toISOString().split('T')[0];
    
    const dayData = dailyStatsRaw.find((d: any) => d.date === dateStr);
    dailyStats.push({
      date: dateStr,
      income: Number(dayData?.totalIncome || 0),
      expense: Number(dayData?.totalExpense || 0),
    });
  }
  
  // 获取最近30天的分类统计数据
  const recentCategoryStatsRaw = await db
    .select({
      categoryId: ledgerRecords.categoryId,
      type: ledgerRecords.type,
      totalAmount: sql<number>`COALESCE(SUM(${ledgerRecords.amount}), 0)`,
    })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.ledgerId, ledgerId),
        sql`${ledgerRecords.recordDate} >= ${recentStartDate}`,
        sql`${ledgerRecords.recordDate} <= ${recentEndDate}`,
        isNull(ledgerRecords.deletedAt)
      )
    )
    .groupBy(ledgerRecords.categoryId, ledgerRecords.type);
  
  // 获取最近30天的分类名称
  const recentCategoryIds = recentCategoryStatsRaw.map((c: any) => c.categoryId);
  let recentCategories: any[] = [];
  if (recentCategoryIds.length > 0) {
    recentCategories = await db
      .select({
        id: ledgerCategories.id,
        name: ledgerCategories.name,
      })
      .from(ledgerCategories)
      .where(sql`${ledgerCategories.id} IN (${sql.join(recentCategoryIds, sql`, `)})`);
  }
  
  const recentCategoryNameMap = new Map(recentCategories.map((c: any) => [c.id, c.name]));
  
  const recentExpenseCategories = recentCategoryStatsRaw
    .filter((c: any) => c.type === 'expense')
    .map((c: any) => ({
      category: recentCategoryNameMap.get(c.categoryId) || '未分类',
      amount: Number(c.totalAmount || 0),
    }))
    .sort((a: any, b: any) => b.amount - a.amount);
  
  const recentIncomeCategories = recentCategoryStatsRaw
    .filter((c: any) => c.type === 'income')
    .map((c: any) => ({
      category: recentCategoryNameMap.get(c.categoryId) || '未分类',
      amount: Number(c.totalAmount || 0),
    }))
    .sort((a: any, b: any) => b.amount - a.amount);
  
  return {
    yearlyStats: {
      income,
      expense,
    },
    recentStats: {
      income: recentIncome,
      expense: recentExpense,
      days: daysPassed,
    },
    dailyStats,
    memberStats,
    monthlyStats,
    categoryStats: {
      expense: expenseCategories,
      income: incomeCategories,
    },
    recentCategoryStats: {
      expense: recentExpenseCategories,
      income: recentIncomeCategories,
    },
  };
}


/**
 * 获取日历数据（指定月份的每日收支统计）
 */
export async function getCalendarData(
  ledgerId: number,
  requestUserId: number,
  year: number,
  month: number,
  memberIds?: number[]
) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 验证请求用户是否是账本成员并获取权限
  const membership = await db
    .select({
      permissionView: ledgerMembers.permissionView,
      role: ledgerMembers.role,
    })
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, requestUserId)
      )
    )
    .limit(1);
  
  if (membership.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  
  const userPermission = membership[0].permissionView;
  
  // 检查查看权限
  if (userPermission === 'none') {
    // 不允许查看，返回空数据
    return {
      monthlyStats: { income: 0, expense: 0 },
      dailyStats: [],
    };
  }
  
  // 构建日期范围
  const monthStr = String(month).padStart(2, '0');
  const monthStart = `${year}-${monthStr}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const monthEnd = `${year}-${monthStr}-${lastDay}`;
  
  // 构建成员筛选条件（根据权限进行安全检查）
  let memberCondition;
  if (userPermission === 'own') {
    // 如果权限是"仅自己"，强制只查看自己创建的记录
    memberCondition = sql`${ledgerRecords.createdBy} = ${requestUserId}`;
  } else if (userPermission === 'all' && memberIds && memberIds.length > 0) {
    // 如果权限是"全部"，允许使用 memberIds 筛选
    // 查询 memberIds 对应的 userId
    const memberUserIds = await db
      .select({ userId: ledgerMembers.userId })
      .from(ledgerMembers)
      .where(
        and(
          eq(ledgerMembers.ledgerId, ledgerId),
          sql`${ledgerMembers.id} IN (${sql.join(memberIds.map(id => sql`${id}`), sql`, `)})`
        )
      );
    
    if (memberUserIds.length > 0) {
      const userIds = memberUserIds.map((m: any) => m.userId);
      memberCondition = sql`${ledgerRecords.createdBy} IN (${sql.join(userIds.map(id => sql`${id}`), sql`, `)})`;
    } else {
      memberCondition = sql`1 = 0`;
    }
  }
  // 如果权限是 'all' 且没有指定 memberIds，则 memberCondition 为 undefined
  
  // 获取月度总统计
  const monthlyStatsRaw = await db
    .select({
      totalIncome: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerRecords.type} = 'income' THEN ${ledgerRecords.amount} ELSE 0 END), 0)`,
      totalExpense: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerRecords.type} = 'expense' THEN ${ledgerRecords.amount} ELSE 0 END), 0)`,
    })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.ledgerId, ledgerId),
        sql`${ledgerRecords.recordDate} >= ${monthStart}`,
        sql`${ledgerRecords.recordDate} <= ${monthEnd}`,
        memberCondition,
        isNull(ledgerRecords.deletedAt)
      )
    );
  
  const monthlyStats = {
    income: Number(monthlyStatsRaw[0]?.totalIncome || 0),
    expense: Number(monthlyStatsRaw[0]?.totalExpense || 0),
  };
  
  // 获取每日统计
  const dailyStatsRaw = await db
    .select({
      recordDate: ledgerRecords.recordDate,
      totalIncome: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerRecords.type} = 'income' THEN ${ledgerRecords.amount} ELSE 0 END), 0)`,
      totalExpense: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerRecords.type} = 'expense' THEN ${ledgerRecords.amount} ELSE 0 END), 0)`,
    })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.ledgerId, ledgerId),
        sql`${ledgerRecords.recordDate} >= ${monthStart}`,
        sql`${ledgerRecords.recordDate} <= ${monthEnd}`,
        memberCondition,
        isNull(ledgerRecords.deletedAt)
      )
    )
    .groupBy(ledgerRecords.recordDate);
  
  const dailyStats = dailyStatsRaw.map((day: any) => {
    // 从日期字符串中提取天数
    const dateStr = String(day.recordDate);
    const dayNum = parseInt(dateStr.split('-')[2], 10);
    return {
      day: dayNum,
      income: Number(day.totalIncome || 0),
      expense: Number(day.totalExpense || 0),
    };
  });
  
  return {
    monthlyStats,
    dailyStats,
  };
}

/**
 * 获取指定日期的记账记录
 */
export async function getDayRecords(
  ledgerId: number,
  requestUserId: number,
  date: string,
  memberIds?: number[]
) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 验证请求用户是否是账本成员并获取权限
  const membership = await db
    .select({
      permissionView: ledgerMembers.permissionView,
      role: ledgerMembers.role,
    })
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, requestUserId)
      )
    )
    .limit(1);
  
  if (membership.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  
  const userPermission = membership[0].permissionView;
  const userRole = membership[0].role;
  
  // 检查查看权限
  if (userPermission === 'none') {
    // 不允许查看任何账目
    return [];
  }
  
  // 构建成员筛选条件（根据权限进行安全检查）
  let memberCondition;
  if (userPermission === 'own') {
    // 如果权限是"仅自己"，强制只查看自己创建的记录，忽略 memberIds 参数
    memberCondition = sql`${ledgerRecords.createdBy} = ${requestUserId}`;
  } else if (userPermission === 'all') {
    // 如果权限是"全部"，允许使用 memberIds 筛选
    if (memberIds && memberIds.length > 0) {
      // 注意：ledgerRecords 表中没有 memberId 字段，需要通过 createdBy 关联到成员
      // 这里先查询 memberIds 对应的 userId
      const memberUserIds = await db
        .select({ userId: ledgerMembers.userId })
        .from(ledgerMembers)
        .where(
          and(
            eq(ledgerMembers.ledgerId, ledgerId),
            sql`${ledgerMembers.id} IN (${sql.join(memberIds.map(id => sql`${id}`), sql`, `)})`
          )
        );
      
      if (memberUserIds.length > 0) {
        const userIds = memberUserIds.map((m: any) => m.userId);
        memberCondition = sql`${ledgerRecords.createdBy} IN (${sql.join(userIds.map(id => sql`${id}`), sql`, `)})`;
      } else {
        // 如果没有找到对应的成员，返回空结果
        memberCondition = sql`1 = 0`;
      }
    }
    // 如果没有指定 memberIds，则 memberCondition 为 undefined，查看所有记录
  }
  // 如果权限是 'none'，已经在前面返回空数组了
  
  // 获取指定日期的记录
  const records = await db
    .select({
      id: ledgerRecords.id,
      type: ledgerRecords.type,
      amount: ledgerRecords.amount,
      categoryId: ledgerRecords.categoryId,
      description: ledgerRecords.description,
      date: ledgerRecords.recordDate,
      createdBy: ledgerRecords.createdBy,
    })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.ledgerId, ledgerId),
        sql`${ledgerRecords.recordDate} = ${date}`,
        memberCondition,
        isNull(ledgerRecords.deletedAt)
      )
    )
    .orderBy(desc(ledgerRecords.createdAt));
  
  // 获取分类名称
  const categoryIds = records.map((r: any) => r.categoryId).filter((id: any) => id);
  let categories: any[] = [];
  if (categoryIds.length > 0) {
    categories = await db
      .select({
        id: ledgerCategories.id,
        name: ledgerCategories.name,
      })
      .from(ledgerCategories)
      .where(sql`${ledgerCategories.id} IN (${sql.join(categoryIds, sql`, `)})`);
  }
  
  const categoryNameMap = new Map(categories.map((c: any) => [c.id, c.name]));
  
  return records.map((record: any) => ({
    ...record,
    amount: Number(record.amount),
    categoryName: categoryNameMap.get(record.categoryId) || '未分类',
  }));
}

/**
 * 添加记账记录
 */
export async function addTransaction(data: {
  ledgerId: number;
  userId: number;
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  categoryId: number;
  subcategoryId?: number;
  description?: string;
  imageUrl?: string;
  transactionDate: string;
  images?: string[];
  memberId?: number; // 为谁记账（默认为自己）
  accountId?: number; // 付款/收款方式
  reimbursementStatus?: 'none' | 'pending' | 'completed'; // 报销状态
  pendingType?: 'receivable' | 'payable'; // 待结类型（代收/代付）
  pendingIncludeStats?: number; // 待结账目是否计入统计（0=仅显示不计入，1=显示并计入）
  ajCompanyId?: number; // AJ账本开票企业ID
  ajCompanyName?: string; // AJ账本开票企业名称
  stockCodes?: Array<{code: string; name: string}>; // 股票代码
  overwriteExisting?: boolean; // 37号账本重复日期+标签时，仅在用户明确确认后覆盖
  aaLockHeld?: boolean; // 内部标记：同日同标签命名锁已持有
}): Promise<{
  id: number;
  success: boolean;
  needApproval: boolean;
  approverIds: number[];
  overwritten: boolean;
  campaignReward?: CampaignRewardResult | null;
  campaignRewardError?: string | null;
}> {
  await assertLedger37Owner({ user: { id: data.userId } }, data.ledgerId);
  // 仅限制37号实际账目；必须在加锁、覆盖旧记录及其他写入前拒绝未来日期。
  const dateError = getLedgerRecordDateError(data.ledgerId, data.transactionDate);
  if (dateError) throw new TRPCError({ code: 'BAD_REQUEST', message: dateError });

  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  // 37号余额记录必须按“日期+标签”串行处理，避免同秒双击或网络重试同时穿过先查后写。
  if (data.ledgerId === 37 && data.type !== 'transfer' && !data.aaLockHeld) {
    const lockName = `ledger37:${data.categoryId}:${data.transactionDate}`;
    return withDatabaseLock(lockName, () => addTransaction({ ...data, aaLockHeld: true }));
  }
  
  // 验证用户是否是账本成员
  const membership = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, data.ledgerId),
        eq(ledgerMembers.userId, data.userId)
      )
    )
    .limit(1);
  
  if (membership.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  
  // 检查是否需要审批
  const approvalCheck = await checkNeedApproval(data.ledgerId, data.userId);
  
  // 确定审批状态
  let approvalStatus: 'pending' | 'approved' | 'rejected' | 'not_required' = 'not_required';
  let approverIds: number[] = [];
  
  if (approvalCheck.needApproval && approvalCheck.rule) {
    approvalStatus = 'pending';
    
    // 获取审批人列表
    if (approvalCheck.rule.approverType === 'all') {
      // 需要全部成员审批（除了记账人自己）
      const allMembers = await db
        .select({ userId: ledgerMembers.userId })
        .from(ledgerMembers)
        .where(eq(ledgerMembers.ledgerId, data.ledgerId));
      
      approverIds = allMembers
        .map(m => m.userId)
        .filter(id => id !== data.userId);
    } else if (approvalCheck.rule.approverType === 'specific') {
      // 指定审批人
      const approverIdsJson = approvalCheck.rule.approverIds as any;
      approverIds = typeof approverIdsJson === 'string' 
        ? JSON.parse(approverIdsJson) 
        : approverIdsJson || [];
    }
  }
  
  // 唯一性逻辑：仅37号账本（日历型定制账本）同一标签同一日期只保留一条。
  // 发现已有记录时先返回冲突，只有用户在前端明确确认后才覆盖。
  // 其他普通账本允许同一天同一类目多条；transfer（历史提现/增减本金）不受限制。
  const existingRecord = (data.ledgerId === 37 && data.type !== 'transfer') ? await db
    .select({ id: ledgerRecords.id })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.ledgerId, data.ledgerId),
        eq(ledgerRecords.categoryId, data.categoryId),
        eq(ledgerRecords.recordDate, data.transactionDate),
        // 同日的提现、增加本金、减少本金均为独立流水，绝不能作为余额记录的覆盖对象。
        ne(ledgerRecords.type, 'transfer'),
        isNull(ledgerRecords.deletedAt)
      )
    )
    .orderBy(desc(ledgerRecords.id)) : [];

  if (existingRecord.length > 0 && !data.overwriteExisting) {
    throw new Error('AA_DUPLICATE_TRANSACTION:该日期的这个标签已经填写过，请选择取消或覆盖原记录');
  }

  // 插入记账记录（加密敏感字段）
  // 判断是否是AJ账本：账本类型为 custom_aj 或传入了 ajCompanyId
  const ledgerInfo = await db
    .select({ type: ledgers.type })
    .from(ledgers)
    .where(eq(ledgers.id, data.ledgerId))
    .limit(1);
  const isAJRecord = ledgerInfo[0]?.type === 'custom_aj' || !!data.ajCompanyId;
  const recordData = {
    ledgerId: data.ledgerId,
    type: data.type,
    amount: Math.abs(data.amount).toString(),
    categoryId: data.categoryId,
    description: data.description || null,
    imageUrl: data.images && data.images.length > 0 ? data.images[0] : null,
    images: data.images && data.images.length > 0 ? JSON.stringify(data.images) : null,
    recordDate: data.transactionDate,
    createdBy: data.userId,
    reimbursementStatus: data.reimbursementStatus || 'none',
    pendingType: data.pendingType || null,
    pendingIncludeStats: data.pendingType ? (data.pendingIncludeStats ?? 1) : null,
    // 股票代码（必须手动JSON.stringify，Drizzle json()字段不会自动序列化）
    ...(data.stockCodes && data.stockCodes.length > 0 ? { stockCodes: JSON.stringify(data.stockCodes) } : {}),
    // AJ账本开票申请字段
    ...(isAJRecord ? {
      ajStatus: 'pending' as const,  // 提交后自动设为「申请中」
      ajCompanyId: data.ajCompanyId || null,
      ajCompanyName: data.ajCompanyName || null,
    } : {}),
  };

  // AJ账本：自动生成员工编号（每用户每账本唯一，一旦生成不变，格式：公司拼音缩写-4位数字）
  if (isAJRecord) {
    try {
      const conn = await getDbConnection();
      if (conn) {
        // 先查该用户在该账本是否已有编号（包括已删除的记录，确保移除再加入编号不变）
        const [existingRows] = await (conn as any).execute(
          `SELECT aj_employee_no FROM ledger_records WHERE ledgerId = ? AND createdBy = ? AND aj_employee_no IS NOT NULL LIMIT 1`,
          [data.ledgerId, data.userId]
        ) as any;
        const existingEmployeeNo = existingRows?.[0]?.aj_employee_no || null;
        if (existingEmployeeNo) {
          (recordData as any).ajEmployeeNo = existingEmployeeNo;
        } else {
          // 生成新编号：公司名拼音缩写 + 该账本内的序号
          const companyName = data.ajCompanyName || '';
          const prefix = getCompanyInitials(companyName);
          // 查该账本内同前缀的最大序号
          const [maxRows] = await (conn as any).execute(
            `SELECT MAX(CAST(SUBSTRING_INDEX(aj_employee_no, '-', -1) AS UNSIGNED)) as maxNum FROM ledger_records WHERE ledgerId = ? AND aj_employee_no LIKE ? AND aj_employee_no IS NOT NULL`,
            [data.ledgerId, `${prefix}-%`]
          ) as any;
          const maxNo = maxRows?.[0]?.maxNum || 0;
          const nextNum = (Number(maxNo) || 0) + 1;
          (recordData as any).ajEmployeeNo = `${prefix}-${String(nextNum).padStart(4, '0')}`;
        }
      }
    } catch (e: any) {
      console.error('[addTransaction] 员工编号生成失败:', e.message);
      // 生成失败不影响主流程，编号留空
     }
  }
  const encryptedRecordData = await encryptFields(db, 'ledger_records', recordData, LEDGER_RECORD_ENCRYPT_FIELDS);

  let result: any;
  let overwritten = false;
  if (existingRecord.length > 0) {
    // 仅在前端用户明确确认后覆盖；如果历史上已经重复，保留最新一条并软删除其余重复项。
    const existingId = existingRecord[0].id;
    await db
      .update(ledgerRecords)
      .set({
        ...encryptedRecordData as any,
        updatedAt: sql`NOW()`,
      })
      .where(eq(ledgerRecords.id, existingId));
    if (existingRecord.length > 1) {
      const redundantIds = existingRecord.slice(1).map((record) => record.id);
      await db
        .update(ledgerRecords)
        .set({ deletedAt: new Date(), deletedBy: data.userId })
        .where(inArray(ledgerRecords.id, redundantIds));
    }
    result = { insertId: existingId };
    overwritten = true;
  } else {
    // 不存在，正常插入
    const insertResult: any = await db.insert(ledgerRecords).values(encryptedRecordData as any);
    // Drizzle/mysql2 在不同连接实现下可能返回 { insertId } 或 [ResultSetHeader, fields]。
    // 活动奖励必须关联真实账目 ID，不能把 undefined/NaN 写进奖励流水。
    const insertedId = Number(insertResult?.insertId ?? insertResult?.[0]?.insertId ?? 0);
    if (!Number.isSafeInteger(insertedId) || insertedId <= 0) {
      throw new Error('账目保存失败：数据库未返回有效的账目ID');
    }
    result = { insertId: insertedId };
  }
  
  // 如果需要审批，创建审批记录
  if (approvalStatus === 'pending' && approverIds.length > 0) {
    await createApprovalRecords(data.ledgerId, result.insertId, approverIds);
  }

  // 活动奖励：仅对新插入、且不处于待审批的账目发放；覆盖旧记录不重复奖励。
  // 奖励失败不回滚账目，但把明确错误返回给前端，避免静默丢失。
  let campaignReward: CampaignRewardResult | null = null;
  let campaignRewards: CampaignRewardResult[] = [];
  let campaignRewardError: string | null = null;
  if (!overwritten && approvalStatus !== 'pending') {
    try {
      const { grantLedgerRewardForRecord } = await import('./ledger-reward-campaigns');
      const granted = await grantLedgerRewardForRecord({
        ledgerId: data.ledgerId,
        recordId: Number(result.insertId),
        sourceUserId: data.userId,
        recordType: data.type,
        recordAmount: Math.abs(Number(data.amount)),
        recordDate: data.transactionDate,
        hasImages: hasLedgerRecordImages(data.images, data.imageUrl),
      });
      campaignReward = granted.reward;
      campaignRewards = granted.rewards || (granted.reward ? [granted.reward] : []);
      campaignRewardError = granted.error;
    } catch (error: any) {
      campaignRewardError = `活动奖励发放失败：${error?.message || '未知错误'}`;
      console.error('[addTransaction] 活动奖励发放异常:', campaignRewardError);
    }
  }

  return {
    id: result.insertId,
    success: true,
    needApproval: approvalStatus === 'pending',
    approverIds,
    overwritten,
    campaignReward,
    campaignRewards,
    campaignRewardError,
  };
}

/**
 * 获取账本的记账记录列表（按日期分组）
 */
export async function getTransactionsList(
  ledgerId: number,
  userId: number,
  options?: {
    startDate?: string;
    endDate?: string;
    type?: 'income' | 'expense' | 'transfer';
    categoryId?: number;
    memberId?: number;
    amountMin?: string;
    amountMax?: string;
    note?: string;
    limit?: number;
    offset?: number;
  }
) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 验证用户是否是账本成员并获取权限
  const membership = await db
    .select({
      permissionView: ledgerMembers.permissionView,
      permissionDelete: ledgerMembers.permissionDelete,
      role: ledgerMembers.role,
    })
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);
  
  if (membership.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  
  const userPermission = membership[0].permissionView;
  const userPermissionDelete = membership[0].permissionDelete || 'own';
  
  // 检查查看权限
  if (userPermission === 'none') {
    return [];
  }
  
  // 构建查询条件
  const conditions = [eq(ledgerRecords.ledgerId, ledgerId)];
  
  // 如果权限是"仅自己"，强制只查看自己创建的记录
  if (userPermission === 'own') {
    conditions.push(sql`${ledgerRecords.createdBy} = ${userId}`);
  }
  const ledgerInfo = await db.select({ type: ledgers.type }).from(ledgers).where(eq(ledgers.id, ledgerId)).limit(1);
  if (ledgerInfo[0]?.type === 'custom_aj') {
    const role = membership[0].role;
    if (!['owner', 'admin', 'funder'].includes(role)) conditions.push(eq(ledgerRecords.createdBy, userId));
    if (role === 'funder') {
      conditions.push(sql`EXISTS (SELECT 1 FROM aj_companies ac
        INNER JOIN aj_company_access a ON a.company_id=ac.id AND a.ledger_id=ac.ledger_id
        WHERE ac.id=${ledgerRecords.ajCompanyId} AND ac.ledger_id=${ledgerRecords.ledgerId}
          AND a.user_id=${userId} AND a.is_enabled=1 AND COALESCE(a.access_type,'worker')='funder')`);
    } else if (['owner', 'admin'].includes(role)) {
      conditions.push(sql`(${ledgerRecords.ajCompanyId} IS NULL OR ${ledgerRecords.ajCompanyId}=0 OR EXISTS
        (SELECT 1 FROM aj_companies ac WHERE ac.id=${ledgerRecords.ajCompanyId} AND ac.ledger_id=${ledgerRecords.ledgerId}))`);
    } else {
      conditions.push(sql`EXISTS (SELECT 1 FROM aj_companies ac WHERE ac.id=${ledgerRecords.ajCompanyId}
        AND ac.ledger_id=${ledgerRecords.ledgerId} AND (ac.created_by=${userId} OR EXISTS
          (SELECT 1 FROM aj_company_access a WHERE a.company_id=ac.id AND a.ledger_id=ac.ledger_id
            AND a.user_id=${userId} AND a.is_enabled=1)))`);
    }
  }
  
  if (options?.startDate) {
    conditions.push(sql`${ledgerRecords.recordDate} >= ${options.startDate}`);
  }
  if (options?.endDate) {
    conditions.push(sql`${ledgerRecords.recordDate} <= ${options.endDate}`);
  }
  if (options?.type) {
    conditions.push(eq(ledgerRecords.type, options.type));
  }
  if (options?.categoryId) {
    // 先查出该分类下所有子分类ID（支持一级分类筛选出所有二级分类记录）
    const childCats = await db
      .select({ id: ledgerCategories.id })
      .from(ledgerCategories)
      .where(eq(ledgerCategories.parentId, options.categoryId));
    const allCategoryIds = [options.categoryId, ...childCats.map((c: any) => c.id)];
    if (allCategoryIds.length === 1) {
      conditions.push(eq(ledgerRecords.categoryId, options.categoryId));
    } else {
      conditions.push(sql`${ledgerRecords.categoryId} IN (${sql.join(allCategoryIds.map((id: number) => sql`${id}`), sql`, `)})`);
    }
  }
  if (options?.amountMin) {
    conditions.push(sql`${ledgerRecords.amount} >= ${options.amountMin}`);
  }
  if (options?.amountMax) {
    conditions.push(sql`${ledgerRecords.amount} <= ${options.amountMax}`);
  }
  if (options?.memberId) {
    conditions.push(eq(ledgerRecords.createdBy, options.memberId));
  }
  if (options?.note) {
    conditions.push(sql`${ledgerRecords.description} LIKE ${`%${options.note}%`}`);
  }
  
  // 注意：不过滤审批状态，返回所有记账（包括待审批的）
  // 前端会根据 approvalStatus 字段显示不同的状态图标
  
  // 获取记录
  const records = await db
    .select({
      id: ledgerRecords.id,
      type: ledgerRecords.type,
      amount: ledgerRecords.amount,
      categoryId: ledgerRecords.categoryId,
      description: ledgerRecords.description,
      date: ledgerRecords.recordDate,
      createdBy: ledgerRecords.createdBy,
      createdAt: ledgerRecords.createdAt,
      imageUrl: ledgerRecords.imageUrl,
      images: ledgerRecords.images,
      reimbursementStatus: ledgerRecords.reimbursementStatus,
      pendingType: ledgerRecords.pendingType,
      pendingIncludeStats: ledgerRecords.pendingIncludeStats,
      ajStatus: ledgerRecords.ajStatus,
      ajCompanyId: ledgerRecords.ajCompanyId,
      ajCompanyName: ledgerRecords.ajCompanyName,
      ajApprovedBy: ledgerRecords.ajApprovedBy,
      ajApprovedAt: ledgerRecords.ajApprovedAt,
      ajApproveComment: ledgerRecords.ajApproveComment,
      ajTaxCategory: ledgerRecords.ajTaxCategory,
      ajAccountingCode: ledgerRecords.ajAccountingCode,
      ajExpenseReason: ledgerRecords.ajExpenseReason,
      ajEmployeeNo: ledgerRecords.ajEmployeeNo,
      stockCodes: (ledgerRecords as any).stockCodes,
    })
    .from(ledgerRecords)
    .where(and(...conditions, isNull(ledgerRecords.deletedAt)))
    .orderBy(desc(ledgerRecords.recordDate), desc(ledgerRecords.createdAt))
    .limit(options?.limit || 100)
    .offset(options?.offset || 0);
  
  // 只对 AJ 记录一次集合读取重提标记；不增加普通账本的日志表依赖，也不逐单查询。
  const ajRecordIds = records.filter(record => record.ajStatus != null).map(record => record.id);
  const resubmittedIds = new Set<number>();
  if (ajRecordIds.length > 0) {
    const conn = await getDbConnection();
    if (!conn) throw new Error("数据库连接失败");
    const [logRows] = await conn.execute(
      `SELECT DISTINCT record_id FROM ledger_record_logs WHERE ledger_id=?
         AND record_id IN (${ajRecordIds.map(() => '?').join(',')})
         AND field_name='aj_status' AND action='resubmit'`, [ledgerId, ...ajRecordIds]
    );
    for (const log of logRows as any[]) resubmittedIds.add(Number(log.record_id));
  }

  // 获取所有涉及的分类ID
  const categoryIds = new Set<number>();
  records.forEach((r: any) => {
    if (r.categoryId) categoryIds.add(r.categoryId);
  });
  
  // 获取分类信息（包括所有父级分类）
  let categories: any[] = [];
  if (categoryIds.size > 0) {
    // 首先获取当前分类
    categories = await db
      .select({
        id: ledgerCategories.id,
        name: ledgerCategories.name,
        icon: ledgerCategories.icon,
        parentId: ledgerCategories.parentId,
      })
      .from(ledgerCategories)
      .where(sql`${ledgerCategories.id} IN (${sql.join(Array.from(categoryIds).map(id => sql`${id}`), sql`, `)})`);
    
    // 获取所有父级分类ID
    const parentIds = new Set<number>();
    categories.forEach((c: any) => {
      if (c.parentId) parentIds.add(c.parentId);
    });
    
    // 如果有父级分类，递归获取
    if (parentIds.size > 0) {
      const parentCategories = await db
        .select({
          id: ledgerCategories.id,
          name: ledgerCategories.name,
          icon: ledgerCategories.icon,
          parentId: ledgerCategories.parentId,
        })
        .from(ledgerCategories)
        .where(sql`${ledgerCategories.id} IN (${sql.join(Array.from(parentIds).map(id => sql`${id}`), sql`, `)})`);
      
      categories = [...categories, ...parentCategories];
      
      // 再获取父级的父级（最多3层）
      const grandParentIds = new Set<number>();
      parentCategories.forEach((c: any) => {
        if (c.parentId) grandParentIds.add(c.parentId);
      });
      
      if (grandParentIds.size > 0) {
        const grandParentCategories = await db
          .select({
            id: ledgerCategories.id,
            name: ledgerCategories.name,
            icon: ledgerCategories.icon,
            parentId: ledgerCategories.parentId,
          })
          .from(ledgerCategories)
          .where(sql`${ledgerCategories.id} IN (${sql.join(Array.from(grandParentIds).map(id => sql`${id}`), sql`, `)})`);
        
        categories = [...categories, ...grandParentCategories];
      }
    }
  }
  
  const categoryMap = new Map(categories.map((c: any) => [c.id, c]));
  
  // 构建分类路径的辅助函数
  const buildCategoryPath = (categoryId: number | null): string => {
    if (!categoryId) return '未分类';
    
    const path: string[] = [];
    let currentId: number | null = categoryId;
    
    // 最多遍历3层，防止无限循环
    for (let i = 0; i < 3 && currentId; i++) {
      const cat = categoryMap.get(currentId);
      if (!cat) break;
      
      path.unshift(cat.name); // 在前面插入，保证顺序是 一级 > 二级 > 三级
      currentId = cat.parentId;
    }
    
    return path.length > 0 ? path.join('-') : '未分类';
  };
  
  // 获取所有涉及的创建者ID
  const creatorIds = new Set<number>();
  records.forEach((r: any) => {
    if (r.createdBy) creatorIds.add(r.createdBy);
  });
  
  // 获取创建者用户信息
  let creators: any[] = [];
  if (creatorIds.size > 0) {
    creators = await db
      .select({
        id: users.id,
        username: users.username,
        avatar: users.avatar,
      })
      .from(users)
      .where(sql`${users.id} IN (${sql.join(Array.from(creatorIds).map(id => sql`${id}`), sql`, `)})`);
  }
  
  const creatorMap = new Map(creators.map((c: any) => [c.id, c]));
  
  // 解密敏感字段
  const decryptedRecords = await decryptFieldsArray(db, 'ledger_records', records, LEDGER_RECORD_ENCRYPT_FIELDS);
  
  // 按日期分组
  const groupedRecords: Record<string, any> = {};
  
  decryptedRecords.forEach((record: any) => {
    const date = record.date;
    
    if (!groupedRecords[date]) {
      groupedRecords[date] = {
        date,
        records: [],
        income: 0,
        expense: 0,
      };
    }
    
    const category = categoryMap.get(record.categoryId);
    const creator = creatorMap.get(record.createdBy);
    
    const amount = Math.abs(Number(record.amount));
    
    groupedRecords[date].records.push({
      id: record.id,
      type: record.type,
      amount,
      category: buildCategoryPath(record.categoryId),
      categoryIcon: category?.icon,
      description: record.description,
      createdAt: record.createdAt,
      imageUrl: record.imageUrl,
      images: (() => {
        if (record.images) {
          const parsed = typeof record.images === 'string' ? JSON.parse(record.images) : record.images;
          return Array.isArray(parsed) ? parsed : [];
        }
        return record.imageUrl ? [record.imageUrl] : [];
      })(),
      reimbursementStatus: record.reimbursementStatus,
      pendingType: record.pendingType,
      pendingIncludeStats: record.pendingIncludeStats,
      ajStatus: record.ajStatus || null,
      ajCompanyId: record.ajCompanyId || null,
      ajCompanyName: record.ajCompanyName || null,
      ajApprovedBy: record.ajApprovedBy || null,
      ajApprovedAt: record.ajApprovedAt || null,
      ajApproveComment: record.ajApproveComment ?? null,
      ajResubmitted: resubmittedIds.has(record.id),
      ajTaxCategory: record.ajTaxCategory || null,
      ajAccountingCode: record.ajAccountingCode || null,
      ajExpenseReason: record.ajExpenseReason || null,
      ajEmployeeNo: record.ajEmployeeNo || null,
      stockCodes: (() => {
        if ((record as any).stockCodes) {
          const parsed = typeof (record as any).stockCodes === 'string' ? JSON.parse((record as any).stockCodes) : (record as any).stockCodes;
          return Array.isArray(parsed) ? parsed : [];
        }
        return [];
      })(),
      member: creator ? {
        id: creator.id,
        username: creator.username,
        avatar: creator.avatar,
      } : null,
    });
    
    // 待结账目且 pendingIncludeStats === 0 时不计入统计
    const shouldIncludeInStats = !(record.pendingType && record.pendingIncludeStats === 0);
    
    if (shouldIncludeInStats) {
      if (record.type === 'income') {
        groupedRecords[date].income += amount;
      } else {
        groupedRecords[date].expense += amount;
      }
    }
  });
  
  // 转换为数组并计算每日余额
  const result = Object.values(groupedRecords).map((day: any) => ({
    ...day,
    balance: day.income - day.expense,
  }));
  
  return result;
}

/**
 * 获取单条记账详情
 */
export async function getTransactionDetail(
  ledgerId: number,
  transactionId: number,
  userId: number
) {
  try {
  console.log('[getTransactionDetail] 开始查询:', { ledgerId, transactionId, userId });
  
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 验证用户是否是账本成员并获取权限（使用原生 SQL 确保读取真实字段値）
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database connection failed");
  const [membershipRows] = await conn.execute(
    'SELECT permission_view, permission_delete, role FROM ledger_members WHERE ledgerId = ? AND userId = ? LIMIT 1',
    [ledgerId, userId]
  ) as any;
  
  if (!membershipRows || membershipRows.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  
  const userPermission = membershipRows[0].permission_view as string;
  const userPermissionDelete = (membershipRows[0].permission_delete as string) || 'none';
  const userRole = membershipRows[0].role as string;
  
  // 检查查看权限
  if (userPermission === 'none') {
    throw new Error("您没有查看账目的权限");
  }
  
  // 获取记账详情
  const record = await db
    .select({
      id: ledgerRecords.id,
      ledgerId: ledgerRecords.ledgerId,
      categoryId: ledgerRecords.categoryId,
      amount: ledgerRecords.amount,
      type: ledgerRecords.type,
      date: ledgerRecords.recordDate,
      description: ledgerRecords.description,
      createdBy: ledgerRecords.createdBy,
      createdAt: ledgerRecords.createdAt,
      updatedAt: ledgerRecords.updatedAt,
      imageUrl: ledgerRecords.imageUrl,
      images: ledgerRecords.images,
      reimbursementStatus: ledgerRecords.reimbursementStatus,
      reimbursementNotes: ledgerRecords.reimbursementNotes,
      reimbursementVoucherUrl: ledgerRecords.reimbursementVoucherUrl,
      reimbursedAt: ledgerRecords.reimbursedAt,
      reimbursedBy: ledgerRecords.reimbursedBy,
      pendingType: ledgerRecords.pendingType,
      pendingIncludeStats: ledgerRecords.pendingIncludeStats,
      ajStatus: ledgerRecords.ajStatus,
      ajApproveComment: ledgerRecords.ajApproveComment,
      ajApprovedBy: ledgerRecords.ajApprovedBy,
      ajApprovedAt: ledgerRecords.ajApprovedAt,
      ajCompanyId: ledgerRecords.ajCompanyId,
      ajCompanyName: ledgerRecords.ajCompanyName,
      ajCreatedBy: ledgerRecords.createdBy,
      ajTaxCategory: ledgerRecords.ajTaxCategory,
      ajAccountingCode: ledgerRecords.ajAccountingCode,
      ajExpenseReason: ledgerRecords.ajExpenseReason,
      ajEmployeeNo: ledgerRecords.ajEmployeeNo,
      stockCodes: (ledgerRecords as any).stockCodes,
    })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.id, transactionId),
        eq(ledgerRecords.ledgerId, ledgerId),
        isNull(ledgerRecords.deletedAt)
      )
    )
    .limit(1);
  
  console.log('[getTransactionDetail] 查询结果:', { recordLength: record.length, record: record[0] });
  
  if (record.length === 0) {
    throw new Error("记账不存在");
  }
  
  const transaction = record[0];
  // AJ详情与日志统一企业scope；普通permission_view='all'不是AJ他人单授权。
  await assertAJRecordLogAccess(conn, transactionId, ledgerId, userId, userRole);
  
  // 如果权限是"仅自己"，检查该记录是否是自己创建的
  if (userPermission === 'own' && transaction.createdBy !== userId) {
    throw new Error("您没有查看该账目的权限");
  }
  
  // 获取分类信息
  const category = await db
    .select({
      id: ledgerCategories.id,
      name: ledgerCategories.name,
      parentId: ledgerCategories.parentId,
    })
    .from(ledgerCategories)
    .where(eq(ledgerCategories.id, transaction.categoryId))
    .limit(1);
  
  let categoryName = '';
  let subcategoryName = '';
  
  if (category.length > 0) {
    if (category[0].parentId) {
      // 这是二级分类，需要获取父分类
      const parentCategory = await db
        .select({ name: ledgerCategories.name })
        .from(ledgerCategories)
        .where(eq(ledgerCategories.id, category[0].parentId))
        .limit(1);
      
      if (parentCategory.length > 0) {
        categoryName = parentCategory[0].name;
        subcategoryName = category[0].name;
      }
    } else {
      // 这是一级分类
      categoryName = category[0].name;
    }
  }
  
  // 获取成员信息(关联users表)
  const memberResult = await db
    .select({
      userId: ledgerMembers.userId,
      nickname: ledgerMembers.nickname,
      role: ledgerMembers.role,
      username: users.username,
      avatar: users.avatar,
    })
    .from(ledgerMembers)
    .leftJoin(users, eq(ledgerMembers.userId, users.id))
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, transaction.createdBy)
      )
    )
    .limit(1);
  
  const memberWithAvatar = memberResult.length > 0 ? memberResult[0] : null;
  
  // 构建分类路径
  const categoryPath: number[] = [];
  if (category.length > 0) {
    if (category[0].parentId) {
      // 有父分类，添加父分类 ID
      categoryPath.push(category[0].parentId);
    }
    // 添加当前分类 ID
    categoryPath.push(category[0].id);
  }
  
  // 解密敏感字段
  const decryptedTransaction = await decryptFields(db, 'ledger_records', transaction, LEDGER_RECORD_ENCRYPT_FIELDS);
  
  const result = {
    id: decryptedTransaction.id,
    ledgerId: decryptedTransaction.ledgerId,
    amount: decryptedTransaction.amount,
    type: decryptedTransaction.type,
    date: decryptedTransaction.date,
    description: decryptedTransaction.description,
    categoryId: transaction.categoryId,
    categoryPath,
    category: categoryName,
    subcategory: subcategoryName,
    createdBy: transaction.createdBy,
    createdAt: transaction.createdAt,
    updatedAt: transaction.updatedAt,
    member: memberWithAvatar,
    recordDate: transaction.date,
    approvalStatus: (() => {
      // AJ账本发票审批状态映射
      const aj = transaction.ajStatus;
      if (aj === 'pending') return 'pending' as const;
      if (aj === 'approved') return 'approved' as const;
      if (aj === 'rejected') return 'rejected' as const;
      if (aj === 'support_needed') return 'support_needed' as const;
      return 'not_required' as const;
    })(),
    images: (() => {
      // 优先使用 images JSON 字段（多图），降级到 imageUrl（单图兼容旧数据）
      if (transaction.images) {
        const parsed = typeof transaction.images === 'string' ? JSON.parse(transaction.images) : transaction.images;
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      return transaction.imageUrl ? [transaction.imageUrl] : [];
    })(),
    reimbursementStatus: transaction.reimbursementStatus || 'none',
    reimbursementNotes: transaction.reimbursementNotes || null,
    reimbursementVoucherUrl: transaction.reimbursementVoucherUrl || null,
    reimbursedAt: transaction.reimbursedAt || null,
    reimbursedBy: transaction.reimbursedBy || null,
    pendingType: transaction.pendingType || null,
    pendingIncludeStats: transaction.pendingIncludeStats ?? null,
    ajStatus: transaction.ajStatus ?? null,
    ajApproveComment: transaction.ajApproveComment ?? null,
    ajApprovedBy: transaction.ajApprovedBy ?? null,
    ajApprovedAt: transaction.ajApprovedAt ?? null,
    ajCompanyId: transaction.ajCompanyId ?? null,
    ajCompanyName: transaction.ajCompanyName ?? null,
    userPermissionDelete: userPermissionDelete as 'all' | 'own' | 'none',
    stockCodes: (() => {
      const raw = (transaction as any).stockCodes;
      if (!raw) return [];
      try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })(),
  };
  
  console.log('[getTransactionDetail] 返回结果:', result);
  return result;
  } catch (error) {
    console.error('[getTransactionDetail] 错误:', error);
    throw error;
  }
}

/**
 * 删除记账记录
 */
export async function deleteTransaction(
  recordId: number,
  userId: number
) {
  await assertLedger37ResourceOwner({ user: { id: userId } }, 'record', recordId);
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database connection failed");
  
  // 获取记录信息（使用原始mysql2连接）
  const [recordRows] = await conn.execute(
    `SELECT r.id, r.ledgerId, r.createdBy, r.aj_status AS ajStatus, l.type AS ledgerType
     FROM ledger_records r INNER JOIN ledgers l ON l.id=r.ledgerId
     WHERE r.id = ? AND r.deleted_at IS NULL LIMIT 1`,
    [recordId]
  ) as any;
  
  if (!recordRows || recordRows.length === 0) {
    throw new Error("记录不存在");
  }
  const record = recordRows[0];
  const ledgerId = record.ledgerId;
  if (record.ledgerType === 'custom_aj' || record.ajStatus != null) {
    return withdrawAJInvoice({ ledgerId, transactionId: recordId, userId });
  }
  console.log('[deleteTransaction] 找到记录:', { recordId, ledgerId, createdBy: record.createdBy });
  
  // 验证用户是否是账本成员，并获取权限
  const [memberRows] = await conn.execute(
    'SELECT id, role, permission_delete FROM ledger_members WHERE ledgerId = ? AND userId = ? LIMIT 1',
    [ledgerId, userId]
  ) as any;
  
  if (!memberRows || memberRows.length === 0) {
    throw new Error("您不是该账本的成员");
  }

  const memberRole = memberRows[0].role as string;
  const permDelete = (memberRows[0].permission_delete as string) || 'none';
  const isOwner = memberRole === 'owner';

  // 权限校验：只有 owner（账本创建者）始终可删除，不受 permission_delete 限制
  // 其他所有人（包括 admin）都必须遵守 permission_delete 设置
  if (!isOwner) {
    if (permDelete === 'none') {
      throw new Error("您没有删除账目的权限");
    }
    // own = 只能删自己添加的
    if (permDelete === 'own' && record.createdBy !== userId) {
      throw new Error("您只能删除自己添加的账目");
    }
  }

  // 软删除：使用原始SQL直接更新 deleted_at 和 deleted_by
  console.log('[deleteTransaction] 执行软删除:', { recordId, userId });
  await conn.execute(
    'UPDATE ledger_records SET deleted_at = NOW(), deleted_by = ? WHERE id = ?',
    [userId, recordId]
  );
  console.log('[deleteTransaction] 软删除成功');
  
  // 验证删除是否成功
  const [verifyRows] = await conn.execute(
    'SELECT id, deleted_at, deleted_by FROM ledger_records WHERE id = ?',
    [recordId]
  ) as any;
  console.log('[deleteTransaction] 验证结果:', verifyRows?.[0]);
  
  // 写入修改日志
  await insertRecordLog({
    recordId,
    ledgerId,
    operatorId: userId,
    action: 'delete',
    note: '删除账目',
  });

  // 删除账目必须扣回该账目已发的活动奖励。奖励扣回失败不回滚删除，
  // 但把结果返回给前端，避免账目删了、奖励却静默留在钱包里。
  let campaignClawback: any = null;
  let campaignClawbackError: string | null = null;
  try {
    const { clawbackLedgerRewardForRecord } = await import('./ledger-reward-campaigns');
    campaignClawback = await clawbackLedgerRewardForRecord({
      ledgerId,
      recordId,
      reason: '删除账目',
      createdBy: userId,
    });
    if (campaignClawback.errors.length > 0) {
      campaignClawbackError = campaignClawback.errors.join('；');
    }
  } catch (error: any) {
    campaignClawbackError = `活动奖励扣回失败：${error?.message || '未知错误'}`;
    console.error('[deleteTransaction] 活动奖励扣回异常:', campaignClawbackError);
  }

  return { success: true, campaignClawback, campaignClawbackError };
}

/**
 * 获取已删除的账目记录（60天内）
 */
export async function getDeletedTransactions(
  ledgerId: number,
  userId: number
) {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database connection failed");
  const db = await getLedgerDb();
  
  console.log('[getDeletedTransactions] 开始查询:', { ledgerId, userId });
  
  // 验证用户是否是账本成员并获取权限
  const [memberRows] = await conn.execute(
    'SELECT permission_view, role FROM ledger_members WHERE ledgerId = ? AND userId = ? LIMIT 1',
    [ledgerId, userId]
  ) as any;
  
  if (!memberRows || memberRows.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  
  const userPermission = memberRows[0].permission_view;
  console.log('[getDeletedTransactions] 用户权限:', userPermission);
  
  // 检查查看权限
  if (userPermission === 'none') {
    return [];
  }
  
  // 使用原始mysql2连接查询已删除的记录
  let records: any[];
  if (userPermission === 'own') {
    const [rows] = await conn.execute(
      'SELECT id, type, amount, categoryId, description, recordDate, createdBy, createdAt, imageUrl, deleted_at, deleted_by, reimbursement_status, pending_type, pending_include_stats FROM ledger_records WHERE ledgerId = ? AND deleted_at IS NOT NULL AND deleted_at >= DATE_SUB(NOW(), INTERVAL 60 DAY) AND (deleted_by = ? OR createdBy = ?) ORDER BY deleted_at DESC',
      [ledgerId, userId, userId]
    ) as any;
    records = rows || [];
  } else {
    const [rows] = await conn.execute(
      'SELECT id, type, amount, categoryId, description, recordDate, createdBy, createdAt, imageUrl, deleted_at, deleted_by, reimbursement_status, pending_type, pending_include_stats FROM ledger_records WHERE ledgerId = ? AND deleted_at IS NOT NULL AND deleted_at >= DATE_SUB(NOW(), INTERVAL 60 DAY) ORDER BY deleted_at DESC',
      [ledgerId]
    ) as any;
    records = rows || [];
  }
  
  console.log('[getDeletedTransactions] 查询结果:', { recordCount: records?.length || 0 });
  
  if (!records || records.length === 0) {
    return [];
  }
  
  // 获取分类信息
  const categoryIds = new Set<number>();
  records.forEach((r: any) => {
    if (r.categoryId) categoryIds.add(r.categoryId);
  });
  
  let categoriesMap: Record<number, string> = {};
  if (categoryIds.size > 0) {
    const catIdArr = [...categoryIds];
    const placeholders = catIdArr.map(() => '?').join(',');
    const [catRows] = await conn.execute(
      `SELECT id, name FROM ledger_categories WHERE id IN (${placeholders})`,
      catIdArr
    ) as any;
    (catRows || []).forEach((c: any) => {
      categoriesMap[c.id] = c.name;
    });
  }
  
  // 获取用户信息（删除人和创建人）
  const userIdSet = new Set<number>();
  records.forEach((r: any) => {
    if (r.deleted_by) userIdSet.add(r.deleted_by);
    if (r.createdBy) userIdSet.add(r.createdBy);
  });
  
  let usersMap: Record<number, string> = {};
  let avatarsMap: Record<number, string | null> = {};
  if (userIdSet.size > 0) {
    const userIdArr = [...userIdSet];
    const placeholders = userIdArr.map(() => '?').join(',');
    const [userRows] = await conn.execute(
      `SELECT id, username, name, avatar FROM users WHERE id IN (${placeholders})`,
      userIdArr
    ) as any;
    (userRows || []).forEach((u: any) => {
      usersMap[u.id] = u.name || u.username || '未知';
      avatarsMap[u.id] = u.avatar || null;
    });
  }
  
  // 辅助函数：将Date对象转为字符串
  const toStr = (v: any) => {
    if (!v) return null;
    if (v instanceof Date) return v.toISOString();
    return String(v);
  };
  // 辅助函数：将日期格式化为YYYY-MM-DD
  const toDateStr = (v: any) => {
    if (!v) return null;
    if (v instanceof Date) {
      const y = v.getFullYear();
      const m = String(v.getMonth() + 1).padStart(2, '0');
      const d = String(v.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    // 如果已经是字符串，截取前10位（YYYY-MM-DD）
    return String(v).substring(0, 10);
  };
  
  // 格式化结果（确保所有字段都是可序列化的基本类型）
  const formattedRecords = records.map((r: any) => ({
    id: r.id,
    type: r.type,
    amount: r.amount ? String(r.amount) : '0',
    categoryId: r.categoryId,
    description: r.description || '',
    date: toDateStr(r.recordDate),
    createdBy: r.createdBy,
    createdAt: toStr(r.createdAt),
    imageUrl: r.imageUrl || null,
    deletedAt: toDateStr(r.deleted_at),
    deletedBy: r.deleted_by,
    categoryName: r.categoryId ? (categoriesMap[r.categoryId] || '未分类') : '未分类',
    createdByName: usersMap[r.createdBy] || '未知',
    createdByAvatar: avatarsMap[r.createdBy] || null,
    deletedByName: r.deleted_by ? (usersMap[r.deleted_by] || '未知') : '未知',
    reimbursementStatus: r.reimbursement_status || 'none',
    pendingType: r.pending_type || null,
    pendingIncludeStats: r.pending_include_stats ?? 1,
  }));
  
  // 解密敏感字段
  if (db) {
    const decryptedRecords = await decryptFieldsArray(db, 'ledger_records', formattedRecords, LEDGER_RECORD_ENCRYPT_FIELDS);
    return decryptedRecords;
  }
  
  return formattedRecords;
}

/**
 * 恢复已删除的账目记录
 */
export async function restoreTransaction(
  recordId: number,
  userId: number
) {
  await assertLedger37ResourceOwner({ user: { id: userId } }, 'record', recordId);
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database connection failed");
  
  // 获取记录信息
  const [recordRows] = await conn.execute(
    "SELECT id, ledgerId, DATE_FORMAT(recordDate, '%Y-%m-%d') AS recordDate, deleted_at FROM ledger_records WHERE id = ? LIMIT 1",
    [recordId]
  ) as any;
  
  if (!recordRows || recordRows.length === 0) {
    throw new Error("记录不存在");
  }
  
  const record = recordRows[0];
  // 恢复同样是实际账目写入：按记录真实账本校验，不删除或改动未来误录的旧记录。
  const dateError = getLedgerRecordDateError(record.ledgerId, record.recordDate);
  if (dateError) throw new TRPCError({ code: 'BAD_REQUEST', message: dateError });
  
  if (!record.deleted_at) {
    throw new Error("该记录未被删除");
  }
  
  // 检查是否超过60天
  const deletedDate = new Date(record.deleted_at);
  const now = new Date();
  const diffDays = (now.getTime() - deletedDate.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays > 60) {
    throw new Error("该记录已超过60天，无法恢复");
  }
  
  // 验证用户是否是账本成员
  const [memberRows] = await conn.execute(
    'SELECT id FROM ledger_members WHERE ledgerId = ? AND userId = ? LIMIT 1',
    [record.ledgerId, userId]
  ) as any;
  
  if (!memberRows || memberRows.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  
  // 恢复记录：清除 deleted_at 和 deleted_by
  await conn.execute(
    'UPDATE ledger_records SET deleted_at = NULL, deleted_by = NULL WHERE id = ?',
    [recordId]
  );
  
  console.log('[restoreTransaction] 恢复成功:', { recordId });
  
  // 写入修改日志
  await insertRecordLog({
    recordId,
    ledgerId: record.ledgerId,
    operatorId: userId,
    action: 'restore',
    note: '恢复已删除账目',
  });
  
  return { success: true };
}

/**
 * 清理超过60天的已删除记录（永久删除）
 */
export async function purgeExpiredDeletedRecords(includeLedger37 = false) {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database connection failed");
  
  await conn.execute(
    `DELETE FROM ledger_records WHERE deleted_at IS NOT NULL AND deleted_at < DATE_SUB(NOW(), INTERVAL 60 DAY) ${includeLedger37 ? '' : 'AND ledgerId <> 37'}`
  );
  
  return { success: true };
}

/**
 * 更新记账记录
 */
export async function updateTransaction(
  recordId: number,
  userId: number,
  data: {
    type?: 'income' | 'expense' | 'transfer';
    amount?: number;
    categoryId?: number;
    subcategoryId?: number;
    description?: string;
    transactionDate?: string;
    images?: string[];
    stockCodes?: Array<{code: string; name: string}>;
    memberId?: number;
    accountId?: number;
    reimbursementStatus?: 'none' | 'pending' | 'completed';
    pendingType?: 'receivable' | 'payable' | null;
    pendingIncludeStats?: number | null;
    overwriteExisting?: boolean; // 37号账本：编辑冲突时用户确认覆盖
    aaLockHeld?: boolean; // 内部标记：同日同标签命名锁已持有
  }
): Promise<{ success: boolean; overwritten: boolean; campaignClawbacks?: Array<{ recordId: number; result: any; error: string | null }> }> {
  await assertLedger37ResourceOwner({ user: { id: userId } }, 'record', recordId);
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 获取完整的旧记录信息（用于对比变更）
  const oldRecords = await db
    .select()
    .from(ledgerRecords)
    .where(and(eq(ledgerRecords.id, recordId), isNull(ledgerRecords.deletedAt)))
    .limit(1);
  
  if (oldRecords.length === 0) {
    throw new Error("记录不存在");
  }
  
  const oldRecord = oldRecords[0] as any;

  const finalType = data.type ?? oldRecord.type;
  const finalCategoryId = data.categoryId ?? oldRecord.categoryId;
  const finalTransactionDate = data.transactionDate ?? oldRecord.recordDate;
  // 即使仅编辑备注/金额，也必须校验最终日期；可将历史未来误录纠正为今天或过去。
  const dateError = getLedgerRecordDateError(oldRecord.ledgerId, finalTransactionDate);
  if (dateError) throw new TRPCError({ code: 'BAD_REQUEST', message: dateError });

  const ledgerInfo = await db.select({ type: ledgers.type }).from(ledgers).where(eq(ledgers.id, oldRecord.ledgerId)).limit(1);
  if (ledgerInfo[0]?.type === 'custom_aj' || oldRecord.ajStatus != null) {
    return editAJInvoice(recordId, userId, data);
  }

  if (oldRecord.ledgerId === 37 && finalType !== 'transfer' && !data.aaLockHeld) {
    const lockName = `ledger37:${finalCategoryId}:${finalTransactionDate}`;
    return withDatabaseLock(lockName, () => updateTransaction(recordId, userId, { ...data, aaLockHeld: true }));
  }
  
  // 解密旧记录的敏感字段
  const decryptedOldRecord = await decryptFields(db, 'ledger_records', oldRecord, LEDGER_RECORD_ENCRYPT_FIELDS);
  
  // 验证用户是否是账本成员
  const membership = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, oldRecord.ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);
  
  if (membership.length === 0) {
    throw new Error("您不是该账本的成员");
  }

  let duplicateRecordIds: number[] = [];
  if (oldRecord.ledgerId === 37 && finalType !== 'transfer') {
    const duplicateRecords = await db
      .select({ id: ledgerRecords.id })
      .from(ledgerRecords)
      .where(
        and(
          eq(ledgerRecords.ledgerId, oldRecord.ledgerId),
          eq(ledgerRecords.categoryId, finalCategoryId),
          eq(ledgerRecords.recordDate, finalTransactionDate),
          // 只允许覆盖同标签、同日期的余额记录；保留独立的提现及增减本金历史流水。
          ne(ledgerRecords.type, 'transfer'),
          ne(ledgerRecords.id, recordId),
          isNull(ledgerRecords.deletedAt)
        )
      );
    duplicateRecordIds = duplicateRecords.map((record) => record.id);
    if (duplicateRecordIds.length > 0 && !data.overwriteExisting) {
      throw new Error('AA_DUPLICATE_TRANSACTION:该日期的这个标签已经有另一条记录，请选择取消或覆盖原记录');
    }
  }
  
  // 构建更新数据，并对比旧值只记录真正变化的字段
  const updateData: any = {};
  const logChanges: Array<{ fieldName: string; oldValue: string | null; newValue: string | null }> = [];
  
  const typeLabel = (t: string) => t === 'income' ? '收入' : '支出';
  const reimbursementLabel = (s: string) => ({ none: '无报销', pending: '待报销', completed: '已报销' }[s] || s);
  const pendingLabel = (t: string | null) => t === 'receivable' ? '代收' : t === 'payable' ? '代付' : '无';
  
  if (data.type && data.type !== decryptedOldRecord.type) {
    updateData.type = data.type;
    logChanges.push({ fieldName: '类型', oldValue: typeLabel(decryptedOldRecord.type), newValue: typeLabel(data.type) });
  } else if (data.type) {
    updateData.type = data.type; // 仍然更新，但不记录日志
  }
  
  if (data.amount !== undefined && String(Math.abs(data.amount)) !== String(Math.abs(parseFloat(decryptedOldRecord.amount)))) {
    updateData.amount = Math.abs(data.amount).toString();
    logChanges.push({ fieldName: '金额', oldValue: String(Math.abs(parseFloat(decryptedOldRecord.amount))), newValue: String(Math.abs(data.amount)) });
  } else if (data.amount !== undefined) {
    updateData.amount = Math.abs(data.amount).toString();
  }
  
  if (data.categoryId && data.categoryId !== decryptedOldRecord.categoryId) {
    updateData.categoryId = data.categoryId;
    // 查询旧分类名称
    let oldCategoryName = String(decryptedOldRecord.categoryId);
    let newCategoryName = String(data.categoryId);
    try {
      if (decryptedOldRecord.categoryId) {
        const oldCat = await db.select({ name: ledgerCategories.name, parentId: ledgerCategories.parentId })
          .from(ledgerCategories).where(eq(ledgerCategories.id, decryptedOldRecord.categoryId)).limit(1);
        if (oldCat.length > 0) {
          if (oldCat[0].parentId) {
            const parentCat = await db.select({ name: ledgerCategories.name })
              .from(ledgerCategories).where(eq(ledgerCategories.id, oldCat[0].parentId)).limit(1);
            oldCategoryName = parentCat.length > 0 ? `${parentCat[0].name}/${oldCat[0].name}` : oldCat[0].name;
          } else {
            oldCategoryName = oldCat[0].name;
          }
        }
      }
      const newCat = await db.select({ name: ledgerCategories.name, parentId: ledgerCategories.parentId })
        .from(ledgerCategories).where(eq(ledgerCategories.id, data.categoryId)).limit(1);
      if (newCat.length > 0) {
        if (newCat[0].parentId) {
          const parentCat = await db.select({ name: ledgerCategories.name })
            .from(ledgerCategories).where(eq(ledgerCategories.id, newCat[0].parentId)).limit(1);
          newCategoryName = parentCat.length > 0 ? `${parentCat[0].name}/${newCat[0].name}` : newCat[0].name;
        } else {
          newCategoryName = newCat[0].name;
        }
      }
    } catch (e) {
      console.error('[updateTransaction] 查询分类名称失败:', e);
    }
    logChanges.push({ fieldName: '分类', oldValue: oldCategoryName, newValue: newCategoryName });
  } else if (data.categoryId) {
    updateData.categoryId = data.categoryId;
  }
  
  if (data.subcategoryId !== undefined) { updateData.subcategoryId = data.subcategoryId; }
  
  if (data.description !== undefined && (data.description || '') !== (decryptedOldRecord.description || '')) {
    updateData.description = data.description;
    logChanges.push({ fieldName: '备注', oldValue: decryptedOldRecord.description || '无', newValue: data.description || '无' });
  } else if (data.description !== undefined) {
    updateData.description = data.description;
  }
  
  if (data.transactionDate && data.transactionDate !== decryptedOldRecord.recordDate) {
    updateData.recordDate = data.transactionDate;
    logChanges.push({ fieldName: '日期', oldValue: decryptedOldRecord.recordDate, newValue: data.transactionDate });
  } else if (data.transactionDate) {
    updateData.recordDate = data.transactionDate;
  }
  
  if (data.images !== undefined) {
    // 同时更新 imageUrl（展示层兼容）和 images（多图完整列表）
    const newImageUrl = data.images && data.images.length > 0 ? data.images[0] : null;
    const newImages = data.images && data.images.length > 0 ? JSON.stringify(data.images) : null;
    if (newImageUrl !== decryptedOldRecord.imageUrl) {
      logChanges.push({ fieldName: '凭证图片', oldValue: decryptedOldRecord.imageUrl ? '有' : '无', newValue: newImageUrl ? '已更新' : '已删除' });
    }
    updateData.imageUrl = newImageUrl;
    (updateData as any).images = newImages;
  }
  
  if (data.memberId && data.memberId !== decryptedOldRecord.memberId) {
    updateData.memberId = data.memberId;
    logChanges.push({ fieldName: '支出人', oldValue: String(decryptedOldRecord.memberId || '无'), newValue: String(data.memberId) });
  } else if (data.memberId) {
    updateData.memberId = data.memberId;
  }
  
  if (data.accountId !== undefined && data.accountId !== decryptedOldRecord.accountId) {
    updateData.accountId = data.accountId;
    logChanges.push({ fieldName: '账户', oldValue: decryptedOldRecord.accountId ? String(decryptedOldRecord.accountId) : '无', newValue: data.accountId ? String(data.accountId) : '无' });
  } else if (data.accountId !== undefined) {
    updateData.accountId = data.accountId;
  }
  
  if (data.reimbursementStatus !== undefined && data.reimbursementStatus !== decryptedOldRecord.reimbursementStatus) {
    updateData.reimbursementStatus = data.reimbursementStatus;
    logChanges.push({ fieldName: '报销状态', oldValue: reimbursementLabel(decryptedOldRecord.reimbursementStatus), newValue: reimbursementLabel(data.reimbursementStatus) });
  } else if (data.reimbursementStatus !== undefined) {
    updateData.reimbursementStatus = data.reimbursementStatus;
  }
  
  if (data.pendingType !== undefined) {
    const oldPending = decryptedOldRecord.pendingType || null;
    const newPending = data.pendingType || null;
    if (newPending !== oldPending) {
      updateData.pendingType = data.pendingType;
      if (data.pendingType === null) {
        updateData.pendingIncludeStats = null;
      }
      logChanges.push({ fieldName: '待结状态', oldValue: pendingLabel(oldPending), newValue: pendingLabel(newPending) });
    } else {
      updateData.pendingType = data.pendingType;
    }
  }
  if (data.pendingIncludeStats !== undefined) updateData.pendingIncludeStats = data.pendingIncludeStats;

  if (data.stockCodes !== undefined) {
    // 必须手动JSON.stringify，Drizzle json()字段不会自动序列化
    (updateData as any).stockCodes = data.stockCodes && data.stockCodes.length > 0 ? JSON.stringify(data.stockCodes) : null;
  }
  
  // 加密敏感字段
  const encryptedUpdateData = await encryptFields(db, 'ledger_records', updateData, LEDGER_RECORD_ENCRYPT_FIELDS);
  
  // 更新记录
  await db
    .update(ledgerRecords)
    .set(encryptedUpdateData)
    .where(eq(ledgerRecords.id, recordId));

  if (duplicateRecordIds.length > 0 && data.overwriteExisting) {
    await db
      .update(ledgerRecords)
      .set({ deletedAt: new Date(), deletedBy: userId })
      .where(inArray(ledgerRecords.id, duplicateRecordIds));
  }

  // 编辑账目本身不重新发奖；但覆盖操作会软删除同日同标签的其他账目，
  // 这些账目的活动奖励必须逐条扣回，否则旧奖励会永久留在钱包。
  const campaignClawbacks: Array<{ recordId: number; result: any; error: string | null }> = [];
  if (duplicateRecordIds.length > 0 && data.overwriteExisting) {
    const { clawbackLedgerRewardForRecord } = await import('./ledger-reward-campaigns');
    for (const duplicateId of duplicateRecordIds) {
      try {
        const result = await clawbackLedgerRewardForRecord({
          ledgerId: oldRecord.ledgerId,
          recordId: duplicateId,
          reason: '编辑账目覆盖旧记录',
          createdBy: userId,
        });
        campaignClawbacks.push({
          recordId: duplicateId,
          result,
          error: result.errors.length > 0 ? result.errors.join('；') : null,
        });
      } catch (error: any) {
        campaignClawbacks.push({
          recordId: duplicateId,
          result: null,
          error: `活动奖励扣回失败：${error?.message || '未知错误'}`,
        });
      }
    }
  }
  
  // 只有真正有变化的字段才写入修改日志
  if (logChanges.length > 0) {
    console.log('[updateTransaction] 准备写入日志, logChanges数量:', logChanges.length, 'recordId:', recordId, 'ledgerId:', oldRecord.ledgerId, 'userId:', userId);
    for (const change of logChanges) {
      await insertRecordLog({
        recordId,
        ledgerId: oldRecord.ledgerId,
        operatorId: userId,
        action: 'edit',
        fieldName: change.fieldName,
        oldValue: change.oldValue,
        newValue: change.newValue,
      });
    }
  } else {
    console.log('[updateTransaction] 没有字段变化，不写入日志');
  }
  
  return {
    success: true,
    overwritten: duplicateRecordIds.length > 0 && !!data.overwriteExisting,
    campaignClawbacks,
  };
}

// ==================== 审批相关函数 ====================

/**
 * 获取账本的审批规则列表
 */
export async function getApprovalRules(ledgerId: number, userId: number) {
  const db = await getLedgerDb();
  const { ledgerApprovalRules, ledgerMembers, ledgers } = await import("../drizzle/schema.js");
  
  // 验证用户权限 - 只有账本创建人(owner)和管理员(admin)才能查看审批规则
  const member = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);
  
  if (member.length === 0 || (member[0].role !== 'owner' && member[0].role !== 'admin')) {
    throw new Error("只有账本创建人和管理员可以查看审批规则");
  }
  
  // 获取审批规则
  const rules = await db
    .select()
    .from(ledgerApprovalRules)
    .where(eq(ledgerApprovalRules.ledgerId, ledgerId));
  
  return rules;
}

/**
 * 保存审批规则
 */
export async function saveApprovalRules(
  ledgerId: number,
  userId: number,
  rules: Array<{
    recorderId: number | null;
    approverType: 'all' | 'specific';
    approverIds?: number[];
  }>
) {
  const db = await getLedgerDb();
  const { ledgerApprovalRules, ledgerMembers } = await import("../drizzle/schema.js");
  
  // 验证用户权限 - 只有账本创建人(owner)和管理员(admin)才能设置审批规则
  const member = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);
  
  if (member.length === 0 || (member[0].role !== 'owner' && member[0].role !== 'admin')) {
    throw new Error("只有账本创建人和管理员可以设置审批规则");
  }
  
  // 删除旧规则
  await db
    .delete(ledgerApprovalRules)
    .where(eq(ledgerApprovalRules.ledgerId, ledgerId));
  
  // 插入新规则
  for (const rule of rules) {
    await db.insert(ledgerApprovalRules).values({
      ledgerId,
      recorderId: rule.recorderId,
      approverType: rule.approverType,
      approverIds: rule.approverIds ? JSON.stringify(rule.approverIds) : null,
      isEnabled: 1,
      createdBy: userId,
    });
  }
  
  return { success: true };
}

/**
 * 删除审批规则
 */
export async function deleteApprovalRule(ruleId: number, userId: number) {
  const db = await getLedgerDb();
  const { ledgerApprovalRules, ledgers } = await import("../drizzle/schema.js");
  
  // 获取规则
  const rule = await db
    .select()
    .from(ledgerApprovalRules)
    .where(eq(ledgerApprovalRules.id, ruleId))
    .limit(1);
  
  if (rule.length === 0) {
    throw new Error("规则不存在");
  }
  
  // 验证用户权限
  const ledger = await db
    .select()
    .from(ledgers)
    .where(eq(ledgers.id, rule[0].ledgerId))
    .limit(1);
  
  if (ledger.length === 0 || ledger[0].ownerId !== userId) {
    throw new Error("只有账本创建者可以删除审批规则");
  }
  
  // 删除规则
  await db
    .delete(ledgerApprovalRules)
    .where(eq(ledgerApprovalRules.id, ruleId));
  
  return { success: true };
}

/**
 * 检查记账是否需要审批
 */
export async function checkNeedApproval(ledgerId: number, recorderId: number) {
  try {
    const db = await getLedgerDb();
    const { ledgerApprovalRules } = await import("../drizzle/schema.js");
    
    // 查找特殊规则（recorderId 匹配）
    const specificRule = await db
      .select()
      .from(ledgerApprovalRules)
      .where(
        and(
          eq(ledgerApprovalRules.ledgerId, ledgerId),
          eq(ledgerApprovalRules.recorderId, recorderId),
          eq(ledgerApprovalRules.isEnabled, 1)
        )
      )
      .limit(1);
    
    if (specificRule.length > 0) {
      return {
        needApproval: true,
        rule: specificRule[0],
      };
    }
    
    // 查找默认规则（recorderId 为 null）
    const defaultRule = await db
      .select()
      .from(ledgerApprovalRules)
      .where(
        and(
          eq(ledgerApprovalRules.ledgerId, ledgerId),
          isNull(ledgerApprovalRules.recorderId),
          eq(ledgerApprovalRules.isEnabled, 1)
        )
      )
      .limit(1);
    
    if (defaultRule.length > 0) {
      return {
        needApproval: true,
        rule: defaultRule[0],
      };
    }
    
    return {
      needApproval: false,
      rule: null,
    };
  } catch (err) {
    // 审批规则表可能尚未创建，跳过审批检查
    console.warn('[checkNeedApproval] 审批规则表不可用，跳过审批检查:', (err as Error).message);
    return {
      needApproval: false,
      rule: null,
    };
  }
}

/**
 * 创建审批记录
 */
export async function createApprovalRecords(
  ledgerId: number,
  transactionId: number,
  approverIds: number[]
) {
  const db = await getLedgerDb();
  const { ledgerApprovalRecords } = await import("../drizzle/schema.js");
  
  // 为每个审批人创建审批记录
  for (const approverId of approverIds) {
    await db.insert(ledgerApprovalRecords).values({
      ledgerId,
      transactionId,
      approverId,
      status: 'pending',
    });
  }
  
  return { success: true };
}

/**
 * 审批记账
 */
export async function approveTransaction(
  transactionId: number,
  userId: number,
  action: 'approved' | 'rejected' | 'support_needed' | 'pending',
  comment?: string
) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  // 以账本类型识别 AJ（包括旧 aj_status=NULL 单），避免走普通审批绕过保护。
  const recordInfo = await db
    .select({ ledgerId: ledgerRecords.ledgerId, ledgerType: ledgers.type, ajStatus: ledgerRecords.ajStatus })
    .from(ledgerRecords)
    .innerJoin(ledgers, eq(ledgers.id, ledgerRecords.ledgerId))
    .where(and(eq(ledgerRecords.id, transactionId), isNull(ledgerRecords.deletedAt)))
    .limit(1);

  if (recordInfo[0]?.ledgerType === 'custom_aj' || recordInfo[0]?.ajStatus != null) {
    const result = await reviewAJInvoice({
      ledgerId: recordInfo[0].ledgerId, transactionId, userId, status: action, comment,
    });
    return { ...result, allApproved: action === 'approved', anyRejected: action === 'rejected' };
  }

  // 普通账本审批流程（原有逻辑）
  const { ledgerApprovalRecords } = await import("../drizzle/schema.js");
  
  // 更新审批记录
  await db
    .update(ledgerApprovalRecords)
    .set({
      status: action,
      comment: comment || null,
    })
    .where(
      and(
        eq(ledgerApprovalRecords.transactionId, transactionId),
        eq(ledgerApprovalRecords.approverId, userId)
      )
    );
  
  // 检查是否所有审批人都已审批
  const allRecords = await db
    .select()
    .from(ledgerApprovalRecords)
    .where(eq(ledgerApprovalRecords.transactionId, transactionId));
  
  const allApproved = allRecords.every(r => r.status === 'approved');
  const anyRejected = allRecords.some(r => r.status === 'rejected');

  // transactions表已废弃，不再更新（普通账本审批状态通过ledgerApprovalRecords管理）

  // 待审批账目在全部审批通过后补发活动奖励；重复调用由奖励唯一键保证幂等。
  let campaignReward: CampaignRewardResult | null = null;
  let campaignRewardError: string | null = null;
  if (allApproved && action === 'approved') {
    try {
      const recordRows = await db
        .select({
          ledgerId: ledgerRecords.ledgerId,
          type: ledgerRecords.type,
          amount: ledgerRecords.amount,
          createdBy: ledgerRecords.createdBy,
          recordDate: ledgerRecords.recordDate,
          images: ledgerRecords.images,
          imageUrl: ledgerRecords.imageUrl,
        })
        .from(ledgerRecords)
        .where(and(eq(ledgerRecords.id, transactionId), isNull(ledgerRecords.deletedAt)))
        .limit(1);
      const record = recordRows[0];
      if (record) {
        const { grantLedgerRewardForRecord } = await import('./ledger-reward-campaigns');
        const granted = await grantLedgerRewardForRecord({
          ledgerId: Number(record.ledgerId),
          recordId: transactionId,
          sourceUserId: Number(record.createdBy),
          recordType: record.type,
          recordAmount: Math.abs(Number(record.amount)),
          recordDate: record.recordDate,
          hasImages: hasLedgerRecordImages(record.images, record.imageUrl),
        });
        campaignReward = granted.reward;
        campaignRewards = granted.rewards || (granted.reward ? [granted.reward] : []);
        campaignRewardError = granted.error;
      }
    } catch (error: any) {
      campaignRewardError = `活动奖励发放失败：${error?.message || '未知错误'}`;
      console.error('[approveTransaction] 活动奖励发放异常:', campaignRewardError);
    }
  }

  return { success: true, allApproved, anyRejected, campaignReward, campaignRewards, campaignRewardError };
}

/**
 * 获取待审批的记账列表
 */
export async function getPendingApprovals(ledgerId: number, userId: number) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  // 先判断是否是AJ账本
  const ledgerInfo = await db
    .select({ type: ledgers.type })
    .from(ledgers)
    .where(eq(ledgers.id, ledgerId))
    .limit(1);
  const isAJLedger = ledgerInfo.length > 0 && ledgerInfo[0].type === 'custom_aj';

  if (isAJLedger) {
    // AJ账本：查询 ledger_records 表中 aj_status = 'pending' 的记录
    // 只有账本管理员和owner可以看到待审批列表
    const membership = await db
      .select({ role: ledgerMembers.role })
      .from(ledgerMembers)
      .where(and(eq(ledgerMembers.ledgerId, ledgerId), eq(ledgerMembers.userId, userId)))
      .limit(1);
    if (membership.length === 0 || !['owner', 'admin'].includes(membership[0].role)) {
      return []; // 普通成员看不到待审批列表
    }
    const pendingRecords = await db
      .select({
        id: ledgerRecords.id,
        transactionId: ledgerRecords.id,
        status: ledgerRecords.ajStatus,
        comment: ledgerRecords.ajApproveComment,
        createdAt: ledgerRecords.createdAt,
        transaction: {
          id: ledgerRecords.id,
          type: ledgerRecords.type,
          amount: ledgerRecords.amount,
          description: ledgerRecords.description,
          date: ledgerRecords.recordDate,
          ajStatus: ledgerRecords.ajStatus,
          ajCompanyId: ledgerRecords.ajCompanyId,
          ajCompanyName: ledgerRecords.ajCompanyName,
          createdBy: ledgerRecords.createdBy,
          createdAt: ledgerRecords.createdAt,
        },
      })
      .from(ledgerRecords)
      .where(
        and(
          eq(ledgerRecords.ledgerId, ledgerId),
          sql`${ledgerRecords.ajStatus} = 'pending'`,
          isNull(ledgerRecords.deletedAt)
        )
      )
      .orderBy(desc(ledgerRecords.createdAt));
    // 获取创建者信息
    const creatorIds = [...new Set(pendingRecords.map((r: any) => r.transaction.createdBy).filter(Boolean))];
    let creatorMap: Record<number, any> = {};
    if (creatorIds.length > 0) {
      const creators = await db
        .select({ id: users.id, username: users.username, avatar: users.avatar })
        .from(users)
        .where(sql`${users.id} IN (${sql.join(creatorIds.map((id: any) => sql`${id}`), sql`, `)})`);
      creatorMap = Object.fromEntries(creators.map((c: any) => [c.id, c]));
    }
    return pendingRecords.map((r: any) => ({
      ...r,
      transaction: {
        ...r.transaction,
        amount: Number(r.transaction.amount),
        member: creatorMap[r.transaction.createdBy] || null,
      },
    }));
  }

  // 普通账本审批流程（原有逻辑）
  const { ledgerApprovalRecords } = await import("../drizzle/schema.js");
  
  // 获取待审批的记录（不再join已废弃的transactions表）
  const records = await db
    .select({
      id: ledgerApprovalRecords.id,
      transactionId: ledgerApprovalRecords.transactionId,
      status: ledgerApprovalRecords.status,
      comment: ledgerApprovalRecords.comment,
      createdAt: ledgerApprovalRecords.createdAt,
    })
    .from(ledgerApprovalRecords)
    .where(
      and(
        eq(ledgerApprovalRecords.ledgerId, ledgerId),
        eq(ledgerApprovalRecords.approverId, userId),
        eq(ledgerApprovalRecords.status, 'pending')
      )
    );
  
  return records;
}

/**
 * 获取AJ账本已审批历史（approved/rejected），含发放USDT金额
 */
export async function getApprovalHistory(ledgerId: number, userId: number, page = 1, pageSize = 20) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  // 权限检查：只有owner/admin可以看
  const membership = await db
    .select({ role: ledgerMembers.role })
    .from(ledgerMembers)
    .where(and(eq(ledgerMembers.ledgerId, ledgerId), eq(ledgerMembers.userId, userId)))
    .limit(1);
  if (membership.length === 0 || !['owner', 'admin'].includes(membership[0].role)) {
    return { list: [], total: 0 };
  }

  const offset = (page - 1) * pageSize;

  // 查询已审批记录
  const records = await db
    .select({
      id: ledgerRecords.id,
      amount: ledgerRecords.amount,
      reimbursementAmount: ledgerRecords.reimbursementAmount,
      ajStatus: ledgerRecords.ajStatus,
      ajCompanyName: ledgerRecords.ajCompanyName,
      ajApprovedAt: ledgerRecords.ajApprovedAt,
      ajApprovedBy: ledgerRecords.ajApprovedBy,
      ajApproveComment: ledgerRecords.ajApproveComment,
      description: ledgerRecords.description,
      createdBy: ledgerRecords.createdBy,
      createdAt: ledgerRecords.createdAt,
      recordDate: ledgerRecords.recordDate,
    })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.ledgerId, ledgerId),
        sql`${ledgerRecords.ajStatus} IN ('approved', 'rejected')`,
        isNull(ledgerRecords.deletedAt)
      )
    )
    .orderBy(desc(ledgerRecords.ajApprovedAt))
    .limit(pageSize)
    .offset(offset);

  // 获取提交人和审批人信息
  const allUserIds = [...new Set([
    ...records.map((r: any) => r.createdBy),
    ...records.map((r: any) => r.ajApprovedBy),
  ].filter(Boolean))];
  let userMap: Record<number, any> = {};
  if (allUserIds.length > 0) {
    const userList = await db
      .select({ id: users.id, username: users.username, avatar: users.avatar })
      .from(users)
      .where(sql`${users.id} IN (${sql.join(allUserIds.map((id: any) => sql`${id}`), sql`, `)})`);
    userMap = Object.fromEntries(userList.map((u: any) => [u.id, u]));
  }

  // 计算每条记录发放的USDT（按7.2兜底汇率，仅approved才有）
  const list = records.map((r: any) => {
    const baseAmount = parseFloat(String(r.reimbursementAmount || r.amount || 0));
    const usdtRewarded = r.ajStatus === 'approved' ? parseFloat((baseAmount * 0.01 / 7.2).toFixed(6)) : 0;
    return {
      ...r,
      amount: Number(r.amount),
      reimbursementAmount: r.reimbursementAmount ? Number(r.reimbursementAmount) : null,
      usdtRewarded,
      submitter: userMap[r.createdBy] || null,
      approver: userMap[r.ajApprovedBy] || null,
    };
  });

  return { list, total: list.length };
}

/**
 * 设置成员角色（仅owner可操作）
 * 重写版本：使用targetUserId而不是memberId来标识目标成员
 */
export async function setMemberRole(
  ledgerId: number,
  operatorUserId: number,
  targetUserId: number,
  role: 'admin' | 'member' | 'funder'
) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  console.log('[setMemberRole] 调用参数:', { ledgerId, operatorUserId, targetUserId, role });
  
  // 第1步：验证操作者是owner
  const operatorRows = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, operatorUserId)
      )
    )
    .limit(1);
  
  console.log('[setMemberRole] 操作者查询结果:', operatorRows);
  
  if (operatorRows.length === 0 || (operatorRows[0].role !== 'owner' && operatorRows[0].role !== 'admin')) {
    throw new Error('只有账本创始人或管理员可以设置角色');
  }
  
  // 第2步：通过userId+ledgerId查找目标成员
  const targetRows = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, targetUserId)
      )
    )
    .limit(1);
  
  console.log('[setMemberRole] 目标成员查询结果:', targetRows);
  
  if (targetRows.length === 0) {
    throw new Error('目标成员不存在于该账本中');
  }
  
  const targetMember = targetRows[0];
  
  // 第3步：不能修改owner的角色
  if (targetMember.role === 'owner' || targetUserId === operatorUserId) {
    throw new Error('不能修改创始人或自己的角色');
  }

  // 管理员只能调整普通成员/资金方，不能授予或撤销管理员
  if (operatorRows[0].role !== 'owner' && (role === 'admin' || targetMember.role === 'admin')) {
    throw new Error('管理员不能授予或撤销管理员');
  }
  
  // 第4步：更新角色（通过记录的主键id更新）
  await db
    .update(ledgerMembers)
    .set({ role })
    .where(eq(ledgerMembers.id, targetMember.id));
  
  console.log('[setMemberRole] 角色更新成功:', { targetMemberId: targetMember.id, newRole: role });
  
  return { success: true };
}

/**
 * 管理报销（管理员/owner操作）
 */
export async function manageReimbursement(
  recordId: number,
  userId: number,
  status: 'none' | 'pending' | 'completed',
  notes?: string,
  voucherImage?: string
) {
  console.log('[manageReimbursement] 开始执行', { recordId, userId, status, notes, hasVoucherImage: !!voucherImage });
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 获取账目信息
  const record = await db
    .select()
    .from(ledgerRecords)
    .where(and(eq(ledgerRecords.id, recordId), isNull(ledgerRecords.deletedAt)))
    .limit(1)
    .then((rows: any[]) => rows[0]);
  
  if (!record) {
    console.log('[manageReimbursement] 账目不存在', recordId);
    throw new Error('账目不存在');
  }
  console.log('[manageReimbursement] 找到账目', { recordId, ledgerId: record.ledgerId, currentStatus: record.reimbursementStatus });
  
  // 验证权限（admin或owner）
  const member = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, record.ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1)
    .then((rows: any[]) => rows[0]);
  
  if (!member || (member.role !== 'admin' && member.role !== 'owner')) {
    console.log('[manageReimbursement] 权限不足', { userId, memberRole: member?.role });
    throw new Error('只有管理员和所有者可以管理报销');
  }
  console.log('[manageReimbursement] 权限验证通过', { userId, role: member.role });
  
  // 上传凭证图片（如果有）
  let voucherUrl = record.reimbursementVoucherUrl;
  if (voucherImage) {
    const { uploadImageToCOS } = await import('./cos-upload');
    voucherUrl = await uploadImageToCOS(voucherImage, 'reimbursement-vouchers');
  }
  
  // 记录旧状态
  const oldStatus = record.reimbursementStatus;
  
  // 更新报销状态
  const updateData: any = {
    reimbursementStatus: status,
    reimbursementNotes: notes || record.reimbursementNotes,
  };
  
  if (voucherUrl) {
    updateData.reimbursementVoucherUrl = voucherUrl;
  }
  
  if (status === 'completed') {
    updateData.reimbursedAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
    updateData.reimbursedBy = userId;
  }
  
  console.log('[manageReimbursement] 准备更新数据库', { recordId, updateData });
  await db
    .update(ledgerRecords)
    .set(updateData)
    .where(eq(ledgerRecords.id, recordId));
  console.log('[manageReimbursement] 数据库更新成功');
  
  // 记录历史
  // 加密报销备注
  const historyData = {
    recordId,
    ledgerId: record.ledgerId,
    operatedBy: userId,
    action: status === 'completed' ? 'mark_completed' : (status === 'pending' ? 'mark_pending' : 'update'),
    oldStatus,
    newStatus: status,
    notes: notes || null,
    voucherUrl: voucherUrl || null,
  };
  const encryptedHistoryData = await encryptFields(db, 'reimbursement_history', historyData, REIMBURSEMENT_ENCRYPT_FIELDS);
  
  const { reimbursementHistory } = await import("../drizzle/schema.js");
  await db.insert(reimbursementHistory).values(encryptedHistoryData as any);
  
  console.log('[manageReimbursement] 完成所有操作', { recordId, newStatus: status });
  return { 
    success: true, 
    voucherUrl: voucherUrl || undefined 
  };
}

/**
 * 获取报销历史
 */
export async function getReimbursementHistory(recordId: number, userId: number) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 获取账目信息
  const record = await db
    .select()
    .from(ledgerRecords)
    .where(and(eq(ledgerRecords.id, recordId), isNull(ledgerRecords.deletedAt)))
    .limit(1)
    .then((rows: any[]) => rows[0]);
  
  if (!record) {
    throw new Error('账目不存在');
  }
  
  // 验证权限（必须是账本成员）
  const member = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, record.ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1)
    .then((rows: any[]) => rows[0]);
  
  if (!member) {
    throw new Error('无权查看此账目');
  }
  
  // 获取历史记录
  const { reimbursementHistory } = await import("../drizzle/schema.js");
  const history = await db
    .select({
      id: reimbursementHistory.id,
      operatedBy: reimbursementHistory.operatedBy,
      action: reimbursementHistory.action,
      oldStatus: reimbursementHistory.oldStatus,
      newStatus: reimbursementHistory.newStatus,
      notes: reimbursementHistory.notes,
      voucherUrl: reimbursementHistory.voucherUrl,
      createdAt: reimbursementHistory.createdAt,
      operatorName: users.username,
      operatorNickname: ledgerMembers.nickname,
    })
    .from(reimbursementHistory)
    .leftJoin(users, eq(reimbursementHistory.operatedBy, users.id))
    .leftJoin(
      ledgerMembers,
      and(
        eq(ledgerMembers.userId, reimbursementHistory.operatedBy),
        eq(ledgerMembers.ledgerId, record.ledgerId)
      )
    )
    .where(eq(reimbursementHistory.recordId, recordId))
    .orderBy(desc(reimbursementHistory.createdAt));
  
  // 解密敏感字段
  const decryptedHistory = await decryptFieldsArray(db, 'reimbursement_history', history, REIMBURSEMENT_ENCRYPT_FIELDS);
  
  // 格式化返回数据
  return decryptedHistory.map((h: any) => ({
    id: h.id,
    operatedBy: h.operatorNickname || h.operatorName || '未知',
    action: h.action,
    oldStatus: h.oldStatus,
    newStatus: h.newStatus,
    notes: h.notes,
    voucherUrl: h.voucherUrl,
    createdAt: h.createdAt,
  }));
}

/**
 * 获取报销统计
 */
export async function getReimbursementStats(ledgerId: number, userId: number) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 验证权限
  const member = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1)
    .then((rows: any[]) => rows[0]);
  
  if (!member) {
    throw new Error('无权查看此账本');
  }
  
  // 统计待报销
  const pendingStats = await db
    .select({
      count: sql<number>`count(*)`,
      amount: sql<number>`sum(${ledgerRecords.amount})`,
    })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.ledgerId, ledgerId),
        eq(ledgerRecords.reimbursementStatus, 'pending'),
        sql`(${ledgerRecords.ajStatus} IS NULL OR ${ledgerRecords.ajStatus} NOT IN ('rejected', 'support_needed'))`,
        isNull(ledgerRecords.deletedAt)
      )
    )
    .then((rows: any[]) => rows[0]);
  
  // 统计已报销
  const completedStats = await db
    .select({
      count: sql<number>`count(*)`,
      amount: sql<number>`sum(${ledgerRecords.amount})`,
    })
    .from(ledgerRecords)
    .where(
      and(
        eq(ledgerRecords.ledgerId, ledgerId),
        eq(ledgerRecords.reimbursementStatus, 'completed'),
        isNull(ledgerRecords.deletedAt)
      )
    )
    .then((rows: any[]) => rows[0]);

  const rejectedStats = await db.select({
    count: sql<number>`count(*)`, amount: sql<number>`sum(${ledgerRecords.amount})`,
  }).from(ledgerRecords).where(and(
    eq(ledgerRecords.ledgerId, ledgerId), eq(ledgerRecords.ajStatus, 'rejected'), isNull(ledgerRecords.deletedAt)
  )).then((rows: any[]) => rows[0]);

  return {
    pending: {
      count: pendingStats?.count || 0,
      amount: Number(pendingStats?.amount || 0),
    },
    completed: {
      count: completedStats?.count || 0,
      amount: Number(completedStats?.amount || 0),
    },
    rejected: {
      count: Number(rejectedStats?.count || 0),
      amount: Number(rejectedStats?.amount || 0),
    },
  };
}


/**
 * 获取账本所有带图片的记录
 * 完全参照 getTransactionsList 的实现方式
 */
export async function getLedgerImages(ledgerId: number, userId: number) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 验证用户是否是账本成员
  const membership = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);
  
  if (membership.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  
  // 获取记录 - 完全复制 getTransactionsList 的查询方式
  const records = await db
    .select({
      id: ledgerRecords.id,
      type: ledgerRecords.type,
      amount: ledgerRecords.amount,
      categoryId: ledgerRecords.categoryId,
      description: ledgerRecords.description,
      date: ledgerRecords.recordDate,
      createdBy: ledgerRecords.createdBy,
      createdAt: ledgerRecords.createdAt,
      imageUrl: ledgerRecords.imageUrl,
    })
    .from(ledgerRecords)
    .where(and(eq(ledgerRecords.ledgerId, ledgerId), isNull(ledgerRecords.deletedAt)))
    .orderBy(desc(ledgerRecords.recordDate), desc(ledgerRecords.createdAt))
    .limit(500);
  
  // 解密敏感字段 - 使用和 getTransactionsList 完全相同的4参数调用
  const decryptedRecords = await decryptFieldsArray(db, 'ledger_records', records, LEDGER_RECORD_ENCRYPT_FIELDS);
  
  // 在应用层过滤出有图片的记录
  const recordsWithImages = decryptedRecords.filter((record: any) => {
    return record.imageUrl && String(record.imageUrl).trim() !== '';
  });
  
  // 获取分类名称
  const categoryIds = new Set<number>();
  recordsWithImages.forEach((r: any) => {
    if (r.categoryId) categoryIds.add(r.categoryId);
  });
  
  let categories: any[] = [];
  if (categoryIds.size > 0) {
    categories = await db
      .select({
        id: ledgerCategories.id,
        name: ledgerCategories.name,
      })
      .from(ledgerCategories)
      .where(sql`${ledgerCategories.id} IN (${sql.join(Array.from(categoryIds).map(id => sql`${id}`), sql`, `)})`);
  }
  
  const categoryNameMap = new Map(categories.map((c: any) => [c.id, c.name]));
  
  return recordsWithImages.map((record: any) => ({
    id: record.id,
    amount: Number(record.amount),
    type: record.type,
    category: categoryNameMap.get(record.categoryId) || '未分类',
    description: record.description,
    imageUrl: record.imageUrl,
    date: record.date,
  }));
}

/**
 * 获取账本导出统计信息
 */
export async function getLedgerExportStats(ledgerId: number, userId: number) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  
  // 验证用户是否是账本成员
  const membership = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);
  
  if (membership.length === 0) {
    throw new Error("您不是该账本的成员");
  }
  
  // 获取账本信息
  const ledger = await db
    .select()
    .from(ledgers)
    .where(eq(ledgers.id, ledgerId))
    .limit(1);
  
  if (ledger.length === 0) {
    throw new Error("账本不存在");
  }
  
  // 获取所有记录（不包括已删除的）
  const records = await db
    .select({
      id: ledgerRecords.id,
      type: ledgerRecords.type,
      amount: ledgerRecords.amount,
      recordDate: ledgerRecords.recordDate,
    })
    .from(ledgerRecords)
    .where(and(eq(ledgerRecords.ledgerId, ledgerId), isNull(ledgerRecords.deletedAt)))
  
  // 解密金额字段
  const decryptedRecords = await decryptFieldsArray(db, 'ledger_records', records, ['amount']);
  
  // 统计数据
  let totalRecords = decryptedRecords.length;
  let totalIncome = 0;
  let totalExpense = 0;
  let earliestDate: string | null = null;
  let latestDate: string | null = null;
  
  decryptedRecords.forEach((record: any) => {
    const amount = parseFloat(record.amount || '0');
    if (record.type === 'income') {
      totalIncome += amount;
    } else if (record.type === 'expense') {
      totalExpense += amount;
    }
    
    const recordDate = record.recordDate;
    if (recordDate) {
      if (!earliestDate || recordDate < earliestDate) {
        earliestDate = recordDate;
      }
      if (!latestDate || recordDate > latestDate) {
        latestDate = recordDate;
      }
    }
  });
  
  return {
    ledgerName: ledger[0].name,
    totalRecords,
    totalIncome: totalIncome.toFixed(2),
    totalExpense: totalExpense.toFixed(2),
    balance: (totalIncome - totalExpense).toFixed(2),
    earliestDate,
    latestDate,
  };
}

/**
 * 转移账本创建人（所有权转移）
 * 将当前owner的角色降为admin，将目标成员提升为owner
 * 同时更新ledgers表的ownerId和createdBy
 */
export async function transferOwnership(
  ledgerId: number,
  currentOwnerId: number,
  newOwnerId: number
) {
  await assertLedger37Owner({ user: { id: currentOwnerId } }, ledgerId);
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  // 验证当前用户是owner
  const ownerRows = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, currentOwnerId)
      )
    )
    .limit(1);

  if (ownerRows.length === 0 || ownerRows[0].role !== 'owner') {
    throw new Error('只有账本创建人才能转移所有权');
  }

  // 验证目标用户是账本成员
  const targetRows = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, newOwnerId)
      )
    )
    .limit(1);

  if (targetRows.length === 0) {
    throw new Error('目标用户不是该账本的成员');
  }

  if (targetRows[0].userId === currentOwnerId) {
    throw new Error('不能转移给自己');
  }

  // 将当前owner降为admin
  await db
    .update(ledgerMembers)
    .set({ role: 'admin' })
    .where(eq(ledgerMembers.id, ownerRows[0].id));

  // 将目标成员提升为owner，并赋予全部权限
  await db
    .update(ledgerMembers)
    .set({
      role: 'owner',
      permissionView: 'all',
      permissionAdd: 'all',
      permissionEdit: 'all',
      permissionDelete: 'all',
      canEdit: 1,
      canDelete: 1,
      canInvite: 1,
    })
    .where(eq(ledgerMembers.id, targetRows[0].id));

  // 更新ledgers表的ownerId
  await db.execute(sql`UPDATE ledgers SET ownerId = ${newOwnerId} WHERE id = ${ledgerId}`);

  console.log('[transferOwnership] 所有权转移成功:', {
    ledgerId,
    from: currentOwnerId,
    to: newOwnerId,
  });

  return { success: true };
}

/**
 * 获取或生成账本密钥（Web3风格的长密钥）
 * 密钥存储在数据库中，如果不存在则自动生成
 */
export async function getLedgerSecretKey(ledgerId: number, userId: number) {
  await assertLedger37Owner({ user: { id: userId } }, ledgerId);
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  // 验证用户是否是账本成员且有管理权限（owner或admin）
  const memberRows = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);

  if (memberRows.length === 0) {
    throw new Error('您不是该账本的成员');
  }

  if (memberRows[0].role !== 'owner' && memberRows[0].role !== 'admin') {
    throw new Error('只有管理员或创建人可以查看账本密钥');
  }

  if (ledgerId === 52 && memberRows[0].role !== 'owner') {
    throw new Error('仅52号账本创建人可以查看账本密钥');
  }

  // QAS-01: secret_key 必须由获授权的离线迁移预先准备；请求不执行 DDL。

  // 查询现有密钥
  const result = await db.execute(sql`SELECT secret_key FROM ledgers WHERE id = ${ledgerId}`);
  const rows = (result as any)[0] || result;
  const existingKey = Array.isArray(rows) ? rows[0]?.secret_key : null;

  if (existingKey) {
    return { secretKey: existingKey };
  }

  // 生成Web3风格的密钥：0x + 64位十六进制字符
  const crypto = await import('crypto');
  const randomBytes = crypto.randomBytes(32);
  const secretKey = '0x' + randomBytes.toString('hex');

  // 保存到数据库
  await db.execute(sql`UPDATE ledgers SET secret_key = ${secretKey} WHERE id = ${ledgerId}`);

  console.log('[getLedgerSecretKey] 生成新密钥:', { ledgerId });
  return { secretKey };
}

/**
 * 通过密钥加入账本
 */
export async function joinLedgerBySecretKey(secretKey: string, userId: number) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  // QAS-01: secret_key 必须由获授权的离线迁移预先准备；请求不执行 DDL。

  // 通过密钥查找账本
  const result = await db.execute(sql`SELECT id, name FROM ledgers WHERE secret_key = ${secretKey}`);
  const rows = (result as any)[0] || result;
  const ledgerRow = Array.isArray(rows) ? rows[0] : null;

  if (!ledgerRow) {
    throw new Error('无效的账本密钥，请检查后重试');
  }

  const ledgerId = ledgerRow.id;

  // 52号账本不允许通过密钥绕过创建人的成员管理流程。
  if (Number(ledgerId) === 52) {
    throw new Error('52号账本不支持通过密钥加入，请联系账本创建人添加成员');
  }

  // 检查用户是否已经是成员
  const existingMember = await db
    .select()
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);

  if (existingMember.length > 0) {
    throw new Error('您已经是该账本的成员');
  }

  // 检查账本是否已封存
  const ledger = await db
    .select()
    .from(ledgers)
    .where(eq(ledgers.id, ledgerId))
    .limit(1);

  if (ledger.length > 0 && ledger[0].isArchived) {
    throw new Error('该账本已封存，无法加入');
  }

  // 读取账本默认权限
  const defaultPermsS = await db.execute(
    sql`SELECT default_permission_view, default_permission_add, default_permission_edit, default_permission_delete FROM ledgers WHERE id = ${ledgerId}`
  );
  const defRowS = (Array.isArray((defaultPermsS as any)[0]) ? (defaultPermsS as any)[0][0] : (defaultPermsS as any)[0]) || {};

  // 添加用户为账本成员（使用账本默认权限）- 使用原始 SQL 避免 Drizzle 驼峰列名问题
  const connS = await getDbConnection();
  if (!connS) throw new Error("Database connection failed");
  const sPermView = defRowS.default_permission_view || "all";
  const sPermAdd = defRowS.default_permission_add || "all";
  const sPermEdit = defRowS.default_permission_edit || "own";
  const sPermDel = defRowS.default_permission_delete || "own";
  await connS.execute(
    `INSERT INTO ledger_members (ledgerId, userId, role, member_type, permission_view, permission_add, permission_edit, permission_delete, canEdit, canDelete, canInvite, initial_balances) VALUES (?, ?, 'member', 'real', ?, ?, ?, ?, 1, 0, 0, ?)`,
    [ledgerId, userId, sPermView, sPermAdd, sPermEdit, sPermDel, createNewMemberInitialBalances(Number(ledgerId))]
  );
  // 自动初始化拨比：继承直接邀请人的完整波比配置
  try {
    await initAfPayoutRatiosFromInviter(ledgerId, userId);
  } catch (e) {
    console.error('[joinLedgerBySecretKey] 初始化默认拨比失败:', e);
  }

  console.log('[joinLedgerBySecretKey] 用户通过密鑰加入账本:', { userId, ledgerId });
  return { ledgerId, ledgerName: ledgerRow.name };
}

/**
 * 检查用户是否有备份账本的权限
 */
export async function checkBackupPermission(
  ledgerId: number,
  userId: number
): Promise<boolean> {
  const db = await getLedgerDb();
  if (!db) return false;
  
  // 查询用户的备份权限
  const membership = await db
    .select({
      permissionBackup: ledgerMembers.permissionBackup,
      role: ledgerMembers.role,
    })
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);
  
  if (membership.length === 0) {
    return false; // 不是账本成员
  }
  
  // owner 始终有备份权限
  if (membership[0].role === 'owner') {
    return true;
  }
  
  // 检查备份权限字段
  return membership[0].permissionBackup === 'allow';
}


/**
 * 更新账本功能设置
 */
export async function updateLedgerFeatures(
  ledgerId: number,
  userId: number,
  features: {
    enableReimbursement?: boolean;
    enablePending?: boolean;
    pendingDefaultIncludeStats?: number;
    requireImage?: boolean;
  }
): Promise<void> {
  await assertLedger37Owner({ user: { id: userId } }, ledgerId);
  const db = await getLedgerDb();
  if (!db) throw new Error("数据库连接失败");

  // 检查用户是否是账本的owner或admin
  const membership = await db
    .select({
      role: ledgerMembers.role,
    })
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);

  if (membership.length === 0) {
    throw new Error("您不是该账本的成员");
  }

  if (membership[0].role !== 'owner' && membership[0].role !== 'admin') {
    throw new Error("只有账本创建人或管理员才能修改功能设置");
  }

  // 构建更新对象
  const updateData: any = {};
  if (features.enableReimbursement !== undefined) {
    // 如果要关闭报销功能，检查是否还有待报销的账目
    if (features.enableReimbursement === false) {
      const reimbursementRecords = await db
        .select({ id: ledgerRecords.id })
        .from(ledgerRecords)
        .where(
          and(
            eq(ledgerRecords.ledgerId, ledgerId),
            eq(ledgerRecords.reimbursementStatus, 'pending'),
            isNull(ledgerRecords.deletedAt)
          )
        )
        .limit(1);
      
      if (reimbursementRecords.length > 0) {
        const countResult = await db
          .select({ count: sql<number>`COUNT(*)` })
          .from(ledgerRecords)
          .where(
            and(
              eq(ledgerRecords.ledgerId, ledgerId),
              eq(ledgerRecords.reimbursementStatus, 'pending'),
              isNull(ledgerRecords.deletedAt)
            )
          );
        const count = countResult[0]?.count || 0;
        throw new Error(`当前账本中还有 ${count} 笔待报销账目，请先处理完毕后再关闭报销功能`);
      }
    }
    updateData.enableReimbursement = features.enableReimbursement ? 1 : 0;
  }
  if (features.enablePending !== undefined) {
    // 如果要关闭待结功能，检查是否还有未结算的账目
    if (features.enablePending === false) {
      const pendingRecords = await db
        .select({ id: ledgerRecords.id })
        .from(ledgerRecords)
        .where(
          and(
            eq(ledgerRecords.ledgerId, ledgerId),
            isNotNull(ledgerRecords.pendingType),
            isNull(ledgerRecords.deletedAt)
          )
        )
        .limit(1);
      
      if (pendingRecords.length > 0) {
        // 查询具体数量
        const countResult = await db
          .select({ count: sql<number>`COUNT(*)` })
          .from(ledgerRecords)
          .where(
            and(
              eq(ledgerRecords.ledgerId, ledgerId),
              isNotNull(ledgerRecords.pendingType),
              isNull(ledgerRecords.deletedAt)
            )
          );
        const count = countResult[0]?.count || 0;
        throw new Error(`当前账本中还有 ${count} 笔待结账目，请先处理完毕后再关闭待结功能`);
      }
    }
    updateData.enablePending = features.enablePending ? 1 : 0;
  }
  if (features.pendingDefaultIncludeStats !== undefined) {
    updateData.pendingDefaultIncludeStats = features.pendingDefaultIncludeStats;
  }
  if (features.requireImage !== undefined) {
    updateData.requireImage = features.requireImage ? 1 : 0;
  }

  // 更新账本功能设置
  await db
    .update(ledgers)
    .set(updateData)
    .where(eq(ledgers.id, ledgerId));

  console.log('[updateLedgerFeatures] 账本功能设置已更新:', { ledgerId, features });
}


/**
 * 获取用户所有账本中的待结账目（按账本分组）
 */
export async function getAllPendingTransactions(userId: number) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  // 1. 获取用户加入的所有未封存账本
  const userLedgers = await db
    .select({
      ledgerId: ledgerMembers.ledgerId,
      ledgerName: ledgers.name,
    })
    .from(ledgerMembers)
    .innerJoin(ledgers, eq(ledgerMembers.ledgerId, ledgers.id))
    .where(
      and(
        eq(ledgerMembers.userId, userId),
        eq(ledgers.isArchived, 0)
      )
    );

  if (userLedgers.length === 0) {
    return [];
  }

  // 2. 逐个账本查询待结账目
  const result = [];

  for (const ledger of userLedgers) {
    const rows = await db
      .select({
        id: ledgerRecords.id,
        description: ledgerRecords.description,
        amount: ledgerRecords.amount,
        type: ledgerRecords.type,
        pendingType: ledgerRecords.pendingType,
        pendingIncludeStats: ledgerRecords.pendingIncludeStats,
        recordDate: ledgerRecords.recordDate,
        categoryId: ledgerRecords.categoryId,
        categoryName: ledgerCategories.name,
        categoryIcon: ledgerCategories.icon,
        createdBy: ledgerRecords.createdBy,
        creatorName: users.username,
        creatorAvatar: users.avatar,
      })
      .from(ledgerRecords)
      .leftJoin(ledgerCategories, eq(ledgerRecords.categoryId, ledgerCategories.id))
      .leftJoin(users, eq(ledgerRecords.createdBy, users.id))
      .where(
        and(
          eq(ledgerRecords.ledgerId, ledger.ledgerId),
          isNotNull(ledgerRecords.pendingType),
          isNull(ledgerRecords.deletedAt)
        )
      )
      .orderBy(desc(ledgerRecords.recordDate));

    if (rows.length > 0) {
      result.push({
        ledgerId: ledger.ledgerId,
        ledgerName: ledger.ledgerName,
        transactions: rows.map(r => ({
          id: r.id,
          description: r.description || "",
          amount: Number(r.amount),
          type: r.type as string,
          pendingType: r.pendingType as string,
          pendingIncludeStats: r.pendingIncludeStats ?? 1,
          recordDate: r.recordDate,
          categoryId: r.categoryId,
          categoryName: r.categoryName ?? null,
          categoryIcon: r.categoryIcon ?? null,
          createdBy: r.createdBy,
          creatorName: r.creatorName ?? null,
          creatorAvatar: r.creatorAvatar ?? null,
        })),
      });
    }
  }

  return result;
}

// ==================== 账目修改记录日志 ====================

async function assertAJRecordLogAccess(
  conn: NonNullable<Awaited<ReturnType<typeof getDbConnection>>>,
  recordId: number, ledgerId: number, userId: number, role: string
) {
  const [rows] = await conn.execute(
    `SELECT r.createdBy, r.aj_company_id AS companyId, l.type
     FROM ledger_records r INNER JOIN ledgers l ON l.id=r.ledgerId
     WHERE r.id=? AND r.ledgerId=? LIMIT 1`, [recordId, ledgerId]
  );
  const record = (rows as any[])[0];
  if (!record) throw new TRPCError({ code: 'NOT_FOUND', message: '账目不存在或不属于该账本' });
  if (record.type !== 'custom_aj') return;
  const isOwn = Number(record.createdBy) === userId;
  if (!isOwn && !['owner', 'admin', 'funder'].includes(role)) {
    throw new TRPCError({ code: 'FORBIDDEN', message: '只能查看自己的 AJ 申请历史' });
  }
  // 本人/管理员也验证企业确属本账本；资方始终要求显式资方授权。
  await assertAJCompanyAccess(conn, ledgerId, record.companyId, userId, role, role === 'funder');
}

/**
 * 写入账目修改日志（单条字段变更）
 */
export async function insertRecordLog(params: {
  recordId: number;
  ledgerId: number;
  operatorId: number;
  action: string;
  fieldName?: string;
  oldValue?: string | null;
  newValue?: string | null;
  note?: string;
}) {
  try {
    console.log('[insertRecordLog] 开始写入日志:', JSON.stringify(params));
    const conn = await getDbConnection();
    if (!conn) {
      console.error('[insertRecordLog] 数据库连接失败');
      return;
    }
    await conn.execute(
      `INSERT INTO ledger_record_logs (record_id, ledger_id, operator_id, action, field_name, old_value, new_value, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, CONVERT_TZ(NOW(), '+00:00', '+08:00'))`,
      [
        params.recordId,
        params.ledgerId,
        params.operatorId,
        params.action,
        params.fieldName ?? null,
        params.oldValue ?? null,
        params.newValue ?? null,
        params.note ?? null,
      ]
    );
  } catch (e: any) {
    console.error('[insertRecordLog] 写入日志失败:', e.message);
  }
}

/**
 * 查询账目的修改记录日志
 */
export async function getRecordLogs(
  recordId: number,
  ledgerId: number,
  userId: number
) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  const member = await db
    .select()
    .from(ledgerMembers)
    .where(and(eq(ledgerMembers.ledgerId, ledgerId), eq(ledgerMembers.userId, userId)))
    .limit(1);
  if (member.length === 0) throw new Error("您不是该账本的成员");

  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接失败");

  await assertAJRecordLogAccess(conn, recordId, ledgerId, userId, member[0].role);

  const [rows] = await conn.execute(
    `SELECT l.id, l.record_id, l.ledger_id, l.operator_id, l.action, l.field_name, l.old_value, l.new_value, l.note, l.created_at,
            u.username as operator_name, u.avatar as operator_avatar
     FROM ledger_record_logs l
     LEFT JOIN users u ON l.operator_id = u.id
     WHERE l.record_id = ? AND l.ledger_id = ?
     ORDER BY l.created_at DESC`,
    [recordId, ledgerId]
  ) as any[];

  return (rows as any[]).map((r: any) => {
    // created_at 已经是北京时间，直接格式化为字符串，不要用 toISOString()（会转换为UTC）
    let createdAtStr = '';
    if (r.created_at instanceof Date) {
      const d = r.created_at;
      // 数据库返回的Date对象可能被mysql2解析为本地时间，直接取各分量
      createdAtStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}`;
    } else {
      createdAtStr = String(r.created_at);
    }
    return {
      id: r.id,
      recordId: r.record_id,
      ledgerId: r.ledger_id,
      operatorId: r.operator_id,
      operatorName: r.operator_name || '未知用户',
      operatorAvatar: r.operator_avatar || null,
      action: r.action,
      fieldName: r.field_name,
      oldValue: r.old_value,
      newValue: r.new_value,
      note: r.note,
      createdAt: createdAtStr,
    };
  });
}

/**
 * 获取账目的修改记录条数
 */
export async function getRecordLogCount(
  recordId: number,
  ledgerId: number,
  userId: number
): Promise<number> {
  try {
    const db = await getLedgerDb();
    if (!db) return 0;

    const member = await db
      .select()
      .from(ledgerMembers)
      .where(and(eq(ledgerMembers.ledgerId, ledgerId), eq(ledgerMembers.userId, userId)))
      .limit(1);
    if (member.length === 0) return 0;

    const conn = await getDbConnection();
    if (!conn) return 0;

    await assertAJRecordLogAccess(conn, recordId, ledgerId, userId, member[0].role);

    const [rows] = await conn.execute(
      `SELECT COUNT(*) as cnt FROM ledger_record_logs WHERE record_id = ? AND ledger_id = ?`,
      [recordId, ledgerId]
    ) as any[];

    return Number((rows as any[])[0]?.cnt ?? 0);
  } catch (e: any) {
    console.error('[getRecordLogCount] 错误:', e.message);
    return 0;
  }
}

// ========== 账本分组功能 ==========

// QAS-01: requests only check readiness. Offline DDL belongs to an explicitly
// approved maintenance process; import/listen/request must never create schema.
async function assertLedgerGroupsReady(conn: { execute: (...args: any[]) => Promise<any> }) {
  try {
    await conn.execute('SELECT id, user_id, name, sort_order, created_at FROM ledger_groups LIMIT 0');
    await conn.execute('SELECT id, group_id FROM ledgers LIMIT 0');
  } catch (cause) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: '账本分组结构未就绪，请由获授权的维护人员离线审查；请求不会自动迁移',
      cause,
    });
  }
}

/**
 * 获取用户的所有账本分组
 */
export async function getLedgerGroups(userId: number) {
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  await assertLedgerGroupsReady(conn);
  const [rows] = await conn.execute(
    `SELECT id, user_id as userId, name, sort_order as sortOrder, created_at as createdAt
     FROM ledger_groups WHERE user_id = ? ORDER BY sort_order ASC, id ASC`,
    [userId]
  ) as any[];
  return (rows as any[]) || [];
}

/**
 * 创建账本分组
 */
export async function createLedgerGroup(userId: number, name: string) {
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  await assertLedgerGroupsReady(conn);
  // 获取当前最大 sort_order
  const [maxRows] = await conn.execute(
    `SELECT COALESCE(MAX(sort_order), -1) as maxOrder FROM ledger_groups WHERE user_id = ?`,
    [userId]
  ) as any[];
  const maxOrder = Number((maxRows as any[])[0]?.maxOrder ?? -1);
  const [result] = await conn.execute(
    `INSERT INTO ledger_groups (user_id, name, sort_order) VALUES (?, ?, ?)`,
    [userId, name, maxOrder + 1]
  ) as any[];
  return { id: (result as any).insertId, name, sortOrder: maxOrder + 1 };
}

/**
 * 更新账本分组名称
 */
export async function updateLedgerGroup(userId: number, groupId: number, name: string) {
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  await assertLedgerGroupsReady(conn);
  await conn.execute(
    `UPDATE ledger_groups SET name = ? WHERE id = ? AND user_id = ?`,
    [name, groupId, userId]
  );
  return { success: true };
}

/**
 * 删除账本分组（账本移出分组，不删除账本）
 */
export async function deleteLedgerGroup(userId: number, groupId: number) {
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  await assertLedgerGroupsReady(conn);
  // 先将该分组下的所有账本的 group_id 置为 NULL
  await conn.execute(
    `UPDATE ledgers SET group_id = NULL WHERE group_id = ?`,
    [groupId]
  );
  // 删除分组
  await conn.execute(
    `DELETE FROM ledger_groups WHERE id = ? AND user_id = ?`,
    [groupId, userId]
  );
  return { success: true };
}

/**
 * 将账本归入/移出分组
 * groupId 为 null 时表示移出分组
 */
export async function assignLedgerToGroup(userId: number, ledgerId: number, groupId: number | null) {
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  await assertLedgerGroupsReady(conn);
  // 验证分组属于该用户
  if (groupId !== null) {
    const [groupRows] = await conn.execute(
      `SELECT id FROM ledger_groups WHERE id = ? AND user_id = ?`,
      [groupId, userId]
    ) as any[];
    if (!(groupRows as any[]).length) throw new Error('分组不存在或无权限');
  }
  // 验证账本属于该用户（是成员）
  const db = await getLedgerDb();
  if (!db) throw new Error('数据库连接失败');
  const member = await db
    .select()
    .from(ledgerMembers)
    .where(and(eq(ledgerMembers.ledgerId, ledgerId), eq(ledgerMembers.userId, userId)))
    .limit(1);
  if (!member.length) throw new Error('账本不存在或无权限');
  // 更新 group_id
  await conn.execute(
    `UPDATE ledgers SET group_id = ? WHERE id = ?`,
    [groupId, ledgerId]
  );
  return { success: true };
}

/**
 * 获取用户账本列表（含分组信息）
 */
export async function getLedgerGroupsWithLedgers(userId: number) {
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  await assertLedgerGroupsReady(conn);
  // 获取所有分组
  const [groupRows] = await conn.execute(
    `SELECT id, name, sort_order as sortOrder FROM ledger_groups WHERE user_id = ? ORDER BY sort_order ASC, id ASC`,
    [userId]
  ) as any[];
  const groups = (groupRows as any[]) || [];
  // 获取每个账本的 group_id（只获取该用户参与的账本）
  const [ledgerGroupRows] = await conn.execute(
    `SELECT l.id as ledgerId, l.group_id as groupId
     FROM ledgers l
     INNER JOIN ledger_members lm ON l.id = lm.ledgerId AND lm.userId = ?
     WHERE l.is_archived = 0`,
    [userId]
  ) as any[];
  const ledgerGroupMap: Record<number, number | null> = {};
  for (const row of (ledgerGroupRows as any[])) {
    ledgerGroupMap[row.ledgerId] = row.groupId ?? null;
  }
  return { groups, ledgerGroupMap };
}

// ========== 初始金额相关 ==========

/**
 * 获取当前用户在某账本的初始金额配置
 */
export async function getMyInitialBalances(ledgerId: number, userId: number): Promise<Record<string, number> | null> {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  const rows = await db
    .select({ initialBalances: ledgerMembers.initialBalances })
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);

  if (rows.length === 0) return null;
  const raw = rows[0].initialBalances;
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, number>;
  } catch {
    return {};
  }
}

/**
 * 更新当前用户在某账本的初始金额配置
 */
export async function updateMyInitialBalances(
  ledgerId: number,
  userId: number,
  balances: Record<string, number | string>
): Promise<void> {
  if (ledgerId === 37) {
    const { getDbTransactionConnection } = await import('./db');
    const { updateLedger37InitialBalances } = await import('./ledger37-initial-balances');
    const connection = await getDbTransactionConnection();
    if (!connection) throw new Error("Ledger database connection failed");
    try {
      return await updateLedger37InitialBalances(connection, userId, balances);
    } finally {
      (connection as any).release?.();
    }
  }
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  // 先读取现有数据，再增量合并，防止并发写入时互相覆盖（如保证金管理和 alias 同时写入）
  const rows = await db
    .select({ id: ledgerMembers.id, initialBalances: ledgerMembers.initialBalances })
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);

  if (rows.length === 0) throw new Error("您不是此账本的成员");

  // 增量合并：以数据库最新值为基础，用传入的 balances 覆盖对应字段，保留其余字段
  let existingBalances: Record<string, number | string> = {};
  if (rows[0].initialBalances) {
    try {
      existingBalances = JSON.parse(rows[0].initialBalances) as Record<string, number | string>;
    } catch {
      existingBalances = {};
    }
  }
  const mergedBalances = { ...existingBalances, ...balances };

  // 37号股票持仓标签的收益由“全局股票批次 × 成员参与股数”计算，
  // 不能使用原手工余额标签的初始金额、标签比例或实际权益字段。
  // 清理历史误填值，但保留可见性、开始/暂停日期及押金等原页面配置。
  if (ledgerId === 37) {
    const stockTags = await db
      .select({ name: ledgerCategories.name })
      .from(ledgerCategories)
      .where(and(
        eq(ledgerCategories.ledgerId, ledgerId),
        isNull(ledgerCategories.parentId),
        eq(ledgerCategories.accountingMode, 'stock_portfolio'),
      ));
    for (const tag of stockTags) {
      const name = String(tag.name);
      delete mergedBalances[name];
      delete mergedBalances[`${name}__ratio`];
      delete mergedBalances[`${name}__targetAmount`];
    }
  }

  await db
    .update(ledgerMembers)
    .set({ initialBalances: JSON.stringify(mergedBalances) })
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    );
}

/**
 * 获取账本所有成员的初始金额配置（管理员用）
 * 返回 { userId: balances } 的映射
 */
export async function getAllMembersInitialBalances(ledgerId: number): Promise<Record<number, Record<string, number>>> {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  const rows = await db
    .select({
      userId: ledgerMembers.userId,
      initialBalances: ledgerMembers.initialBalances,
    })
    .from(ledgerMembers)
    .where(eq(ledgerMembers.ledgerId, ledgerId));

  const result: Record<number, Record<string, number>> = {};
  for (const row of rows) {
    if (!row.initialBalances) {
      result[row.userId] = {};
    } else {
      try {
        result[row.userId] = JSON.parse(row.initialBalances) as Record<string, number>;
      } catch {
        result[row.userId] = {};
      }
    }
  }
  return result;
}

/**
 * 获取指定用户在账本中的成员记录
 */
export async function getUserMembership(ledgerId: number, userId: number) {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");

  const rows = await db
    .select({
      id: ledgerMembers.id,
      role: ledgerMembers.role,
      memberType: ledgerMembers.memberType,
      updatedAt: ledgerMembers.updatedAt,
    })
    .from(ledgerMembers)
    .where(
      and(
        eq(ledgerMembers.ledgerId, ledgerId),
        eq(ledgerMembers.userId, userId)
      )
    )
    .limit(1);

  return rows[0] ?? null;
}

// QAS-01: historical import-time maintenance is quarantined as non-executable
// review material in scripts/legacy-ledger-maintenance-review.ts. It is not
// called by module import, server listen, requests or background scheduling.

// ========== AF 波比自动继承：新人加入时继承直接邀请人的完整波比配置 ==========
/**
 * 为新加入的用户自动初始化波比配置：
 * 1. 查询直接邀请人的完整波比配置（除了邀请人自己的自留比例以外的所有上级）
 * 2. 将这些配置复制给新用户
 * 3. 加上邀请人的自留比例作为新用户的直接上级比例
 * 4. 新用户自己默认0%
 * 确保新用户下单时赠单能100%分配
 */
export async function initAfPayoutRatiosFromInviter(
  ledgerId: number,
  newUserId: number,
  conn?: any
): Promise<void> {
  const YJH_USER_ID = 4957151;
  const dbConn = conn || await getDbConnection();
  if (!dbConn) return;

  try {
    // 查询新用户的直接邀请人
    const [inviterRows] = await (dbConn as any).execute(
      `SELECT invited_by_user_id FROM users WHERE id = ? LIMIT 1`,
      [newUserId]
    ) as any[];
    const inviterRow = (inviterRows as any[])[0];
    const inviterId = inviterRow?.invited_by_user_id;

    if (!inviterId) {
      // 没有邀请人，使用默认值：YJH 33.4%，自己 0%
      await (dbConn as any).execute(
        `INSERT IGNORE INTO af_payout_ratios (ledger_id, source_user_id, beneficiary_user_id, ratio)
         VALUES (?, ?, ?, 33.40), (?, ?, ?, 0.00)`,
        [ledgerId, newUserId, YJH_USER_ID, ledgerId, newUserId, newUserId]
      );
      return;
    }

    // 查询邀请人的完整波比配置
    const [inviterRatios] = await (dbConn as any).execute(
      `SELECT beneficiary_user_id, ratio FROM af_payout_ratios WHERE ledger_id = ? AND source_user_id = ?`,
      [ledgerId, inviterId]
    ) as any[];
    const inviterConfig = inviterRatios as any[];

    if (!inviterConfig || inviterConfig.length === 0) {
      // 邀请人也没有配置，使用默认值
      await (dbConn as any).execute(
        `INSERT IGNORE INTO af_payout_ratios (ledger_id, source_user_id, beneficiary_user_id, ratio)
         VALUES (?, ?, ?, 33.40), (?, ?, ?, 0.00)`,
        [ledgerId, newUserId, YJH_USER_ID, ledgerId, newUserId, newUserId]
      );
      return;
    }

    // 构建新用户的波比配置：
    // 复制邀请人的所有上级配置（排除邀请人自己的自留行）
    // 然后加上邀请人的自留比例作为新用户对邀请人的比例
    // 最后加上新用户自己的0%
    const values: any[] = [];
    const placeholders: string[] = [];
    let hasYJH = false;
    let hasInviter = false;
    let hasSelf = false;

    for (const row of inviterConfig) {
      const beneficiaryId = row.beneficiary_user_id;
      const ratio = parseFloat(row.ratio);

      if (beneficiaryId === inviterId) {
        // 邀请人的自留比例 -> 变成新用户给邀请人的比例
        placeholders.push('(?, ?, ?, ?)');
        values.push(ledgerId, newUserId, inviterId, ratio);
        hasInviter = true;
      } else if (beneficiaryId === newUserId) {
        // 如果邀请人配置中恰好有新用户（不太可能），跳过
        continue;
      } else {
        // 其他上级的比例直接复制
        placeholders.push('(?, ?, ?, ?)');
        values.push(ledgerId, newUserId, beneficiaryId, ratio);
        if (beneficiaryId === YJH_USER_ID) hasYJH = true;
      }
    }

    // 确保YJH有记录（如果邀请人配置中没有YJH）
    if (!hasYJH) {
      placeholders.push('(?, ?, ?, ?)');
      values.push(ledgerId, newUserId, YJH_USER_ID, 33.40);
    }

    // 确保邀请人有记录（如果邀请人自留是0%但配置中没有自己的行）
    if (!hasInviter) {
      placeholders.push('(?, ?, ?, ?)');
      values.push(ledgerId, newUserId, inviterId, 0.00);
    }

    // 新用户自己默认0%
    if (!hasSelf) {
      placeholders.push('(?, ?, ?, ?)');
      values.push(ledgerId, newUserId, newUserId, 0.00);
    }

    // 逐条 upsert，避免批量 INSERT IGNORE 在遇到第一条唯一键冲突时跳过后续所有行
    for (let i = 0; i < placeholders.length; i++) {
      const base = i * 4;
      await (dbConn as any).execute(
        `INSERT INTO af_payout_ratios (ledger_id, source_user_id, beneficiary_user_id, ratio)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           ratio = IF(VALUES(ratio) > 0 AND ratio = 0, VALUES(ratio), ratio),
           updated_at = NOW()`,
        [values[base], values[base + 1], values[base + 2], values[base + 3]]
      );
    }

    console.log(`[initAfPayoutRatios] 用户${newUserId}已继承邀请人${inviterId}的完整波比配置(${placeholders.length}条)`);
  } catch (e) {
    console.error('[initAfPayoutRatios] 初始化波比失败:', e);
    // 降级：至少写入YJH和自己
    try {
      await (dbConn as any).execute(
        `INSERT IGNORE INTO af_payout_ratios (ledger_id, source_user_id, beneficiary_user_id, ratio)
         VALUES (?, ?, ?, 33.40), (?, ?, ?, 0.00)`,
        [ledgerId, newUserId, YJH_USER_ID, ledgerId, newUserId, newUserId]
      );
    } catch (e2) {
      console.error('[initAfPayoutRatios] 降级写入也失败:', e2);
    }
  }
}

/**
 * 删除分类前的“影响统计”：列出该分类及其所有子分类中仍有账目的标签及条数。
 * 返回 [] 表示没有账目，可直接删除。
 */
export async function getCategoryDeleteImpact(categoryId: number): Promise<{
  categoryId: number;
  ledgerId: number;
  sources: { id: number; name: string; path: string; count: number }[];
  total: number;
}> {
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  const category = await db.select().from(ledgerCategories).where(eq(ledgerCategories.id, categoryId)).then((r: any[]) => r[0]);
  if (!category) throw new Error("分类不存在");
  const ledgerId = Number(category.ledgerId);
  if (!ledgerId || ledgerId <= 0) throw new Error("分类数据异常：无法确定所属账本");
  const childIds = await getAllChildCategoryIds(db, categoryId, ledgerId);
  const ids = [categoryId, ...childIds];
  const rows = await db
    .select({ id: ledgerCategories.id, name: ledgerCategories.name, parentId: ledgerCategories.parentId, c: sql<number>`count(${ledgerRecords.id})` })
    .from(ledgerCategories)
    .leftJoin(ledgerRecords, and(
      eq(ledgerRecords.categoryId, ledgerCategories.id),
      eq(ledgerRecords.ledgerId, ledgerId),
      isNull(ledgerRecords.deletedAt)
    ))
    .where(inArray(ledgerCategories.id, ids))
    .groupBy(ledgerCategories.id, ledgerCategories.name, ledgerCategories.parentId);
  const nameById = new Map<number, { name: string; parentId: number | null }>();
  const all = await db.select({ id: ledgerCategories.id, name: ledgerCategories.name, parentId: ledgerCategories.parentId })
    .from(ledgerCategories).where(eq(ledgerCategories.ledgerId, ledgerId));
  all.forEach((c: any) => nameById.set(Number(c.id), { name: c.name, parentId: c.parentId === null ? null : Number(c.parentId) }));
  const pathOf = (id: number): string => {
    const parts: string[] = []; let cur = nameById.get(id); const seen = new Set<number>();
    while (cur && !seen.has(Number(cur.id))) { seen.add(Number(cur.id)); parts.unshift(cur.name); cur = cur.parentId !== null ? nameById.get(cur.parentId) : undefined; }
    return parts.join(' / ');
  };
  const sources = (rows as any[])
    .map(r => ({ id: Number(r.id), name: String(r.name), path: pathOf(Number(r.id)), count: Number(r.c) || 0 }))
    .filter(r => r.count > 0)
    .sort((a, b) => (a.id === categoryId ? -1 : b.id === categoryId ? 1 : 0));
  return { categoryId, ledgerId, sources, total: sources.reduce((s, r) => s + r.count, 0) };
}

/**
 * 先迁移账目、再删除分类：每个有账目的来源标签必须指定同一账本、同类型的其他分类作为迁移目标。
 */
export async function migrateAndDeleteLedgerCategory(
  categoryId: number,
  userId: number,
  moves: { fromCategoryId: number; toCategoryId: number }[]
): Promise<{ movedRecords: number; deletedCount: number }> {
  const impact = await getCategoryDeleteImpact(categoryId);
  const db = await getLedgerDb();
  if (!db) throw new Error("Ledger database connection failed");
  const category = await db.select().from(ledgerCategories).where(eq(ledgerCategories.id, categoryId)).then((r: any[]) => r[0]);
  const childIds = await getAllChildCategoryIds(db, categoryId, impact.ledgerId);
  const deleting = new Set<number>([categoryId, ...childIds]);
  const moveMap = new Map(moves.map(m => [Number(m.fromCategoryId), Number(m.toCategoryId)]));
  for (const s of impact.sources) {
    const to = moveMap.get(s.id);
    if (!to) throw new Error(`「${s.name}」还有 ${s.count} 条账目，请先选择迁到哪里`);
    if (deleting.has(to)) throw new Error(`「${s.name}」不能迁到即将删除的标签里`);
  }
  const toIds = Array.from(new Set(impact.sources.map(s => moveMap.get(s.id)!)));
  const targets = await db.select().from(ledgerCategories).where(inArray(ledgerCategories.id, toIds));
  for (const id of toIds) {
    const t = targets.find((x: any) => Number(x.id) === id) as any;
    if (!t || Number(t.ledgerId) !== impact.ledgerId) throw new Error("目标分类不存在");
    if (t.type !== category.type) throw new Error("收入分类与支出分类之间不能互相迁移");
  }
  let moved = 0;
  for (const s of impact.sources) {
    await db.update(ledgerRecords)
      .set({ categoryId: moveMap.get(s.id)! } as any)
      .where(and(
        eq(ledgerRecords.categoryId, s.id),
        eq(ledgerRecords.ledgerId, impact.ledgerId),
        isNull(ledgerRecords.deletedAt)
      ));
    moved += s.count;
  }
  const res = await deleteLedgerCategory(categoryId, userId, true, false);
  return { movedRecords: moved, deletedCount: res.deletedCount };
}
