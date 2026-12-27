/**
 * 减肥账本 - 数据库操作
 * 支持多学员：每个学员有独立的减肥档案（按 ledgerId + userId 区分）
 */
import { getLedgerDb } from "./db";
import { sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";

// SELECT-only readiness; no process-local success flag and no request/startup DDL.
async function assertDietTablesReady(db: NonNullable<Awaited<ReturnType<typeof getLedgerDb>>>) {
  try {
    await db.execute(sql`SELECT id, ledgerId, userId, nickname, initialWeight, targetWeight, currentWeight, height, gender, createdAt, updatedAt FROM diet_member_config LIMIT 0`);
    await db.execute(sql`SELECT id, ledgerId, userId, weight, weightUnit, imageUrl, note, recordDate, createdAt FROM diet_weight_records LIMIT 0`);
    await db.execute(sql`SELECT id, ledgerId, userId, calories, activityType, note, recordDate, createdAt FROM diet_calorie_records LIMIT 0`);
    await db.execute(sql`SELECT id, ledgerId, userId, mealType, imageUrl, aiAnalysis, recordDate, createdAt FROM diet_meal_records LIMIT 0`);
    await db.execute(sql`SELECT id, ledgerId, userId, measureType, chest, waist, hip, height, weight, bmi, imageUrl, note, recordDate, createdAt FROM diet_measurement_records LIMIT 0`);
    await db.execute(sql`SELECT id, ledgerId, userId, planNo, title, startWeight, targetWeight, startDate, gender, height, age, bodyFat, chest, waist, hip, note, status, endDate, endWeight, createdAt, updatedAt FROM diet_plans LIMIT 0`);
  } catch (cause) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: '减肥账本数据结构未就绪，请由获授权维护流程核查；请求不会自动建表或迁移',
      cause,
    });
  }
}

/** Compatibility export: verifies readiness only, never creates or repairs tables. */
export async function ensureDietTables() {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  await assertDietTablesReady(db);
}

// ========== 学员档案（教练可为任意学员设置） ==========

export async function getMemberConfig(ledgerId: number, userId: number) {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  await assertDietTablesReady(db);
  const rows = await db.execute(sql`
    SELECT * FROM diet_member_config WHERE ledgerId = ${ledgerId} AND userId = ${userId} LIMIT 1
  `);
  const data = (rows as any)[0];
  if (!data || !Array.isArray(data) || data.length === 0) return null;
  return data[0];
}

export async function saveMemberConfig(ledgerId: number, userId: number, config: {
  nickname?: string;
  initialWeight?: number;
  targetWeight?: number;
  currentWeight?: number;
  height?: number;
  gender?: 'male' | 'female';
}) {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  await assertDietTablesReady(db);
  await db.execute(sql`
    INSERT INTO diet_member_config (ledgerId, userId, nickname, initialWeight, targetWeight, currentWeight, height, gender)
    VALUES (
      ${ledgerId}, ${userId},
      ${config.nickname ?? null},
      ${config.initialWeight ?? null},
      ${config.targetWeight ?? null},
      ${config.currentWeight ?? config.initialWeight ?? null},
      ${config.height ?? null},
      ${config.gender ?? 'female'}
    )
    ON DUPLICATE KEY UPDATE
      nickname = COALESCE(VALUES(nickname), nickname),
      initialWeight = COALESCE(VALUES(initialWeight), initialWeight),
      targetWeight = COALESCE(VALUES(targetWeight), targetWeight),
      currentWeight = COALESCE(VALUES(currentWeight), currentWeight),
      height = COALESCE(VALUES(height), height),
      gender = VALUES(gender)
  `);
}

// 设置成员档案（完整版）
export async function setMemberConfig(ledgerId: number, userId: number, config: any) {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  await assertDietTablesReady(db);
  const existing = await getMemberConfig(ledgerId, userId);
  if (existing) {
    await db.execute(sql`
      UPDATE diet_member_config SET
        nickname = ${config.studentName ?? existing.nickname},
        gender = ${config.gender ?? existing.gender},
        height = ${config.height ?? existing.height},
        initialWeight = ${config.initialWeight},
        targetWeight = ${config.targetWeight},
        currentWeight = ${config.initialWeight}
      WHERE ledgerId = ${ledgerId} AND userId = ${userId}
    `);
  } else {
    await db.execute(sql`
      INSERT INTO diet_member_config (ledgerId, userId, nickname, gender, height, initialWeight, targetWeight, currentWeight)
      VALUES (${ledgerId}, ${userId}, ${config.studentName ?? null}, ${config.gender ?? 'female'}, ${config.height ?? null}, ${config.initialWeight}, ${config.targetWeight}, ${config.initialWeight})
    `);
  }
}

// 获取指定学员的完整档案
export async function getMemberFullConfig(ledgerId: number, userId: number) {
  const config = await getMemberConfig(ledgerId, userId);
  if (!config) return null;
  let bmi = null;
  if (config.height && config.initialWeight) {
    const heightM = Number(config.height) / 100;
    const weightKg = Number(config.initialWeight) * 0.5;
    bmi = Number((weightKg / (heightM * heightM)).toFixed(1));
  }
  return { ...config, bmi };
}

// 获取账本内所有学员的档案（教练用）
export async function getAllMemberConfigs(ledgerId: number) {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  await assertDietTablesReady(db);
  const rows = await db.execute(sql`
    SELECT c.*, 
      (SELECT weight FROM diet_weight_records WHERE ledgerId = c.ledgerId AND userId = c.userId ORDER BY recordDate DESC LIMIT 1) as latestWeight,
      (SELECT recordDate FROM diet_weight_records WHERE ledgerId = c.ledgerId AND userId = c.userId ORDER BY recordDate DESC LIMIT 1) as lastCheckIn
    FROM diet_member_config c
    WHERE c.ledgerId = ${ledgerId}
    ORDER BY c.createdAt ASC
  `);
  return (rows as any)[0] as any[];
}

// ========== 体重记录 ==========

export async function addWeightRecord(data: {
  ledgerId: number;
  userId: number;
  weight: number;
  weightUnit?: 'jin' | 'kg';
  imageUrl?: string;
  note?: string;
  recordDate: string;
  planId?: number | null;
}) {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  await assertDietTablesReady(db);
  const result = await db.execute(sql`
    INSERT INTO diet_weight_records (ledgerId, userId, weight, weightUnit, imageUrl, note, recordDate, planId)
    VALUES (${data.ledgerId}, ${data.userId}, ${data.weight}, ${data.weightUnit ?? 'jin'}, ${data.imageUrl ?? null}, ${data.note ?? null}, ${data.recordDate}, ${data.planId ?? null})
  `);
  // 同步更新该学员的当前体重
  await db.execute(sql`
    UPDATE diet_member_config SET currentWeight = ${data.weight}
    WHERE ledgerId = ${data.ledgerId} AND userId = ${data.userId}
  `);
  return { id: Number((result as any)[0]?.insertId || (result as any).insertId) };
}

// ========== 三围/BMI 记录 ==========

export async function addMeasurementRecord(data: {
  ledgerId: number;
  userId: number;
  measureType: 'measurement' | 'bmi';
  chest?: number;
  waist?: number;
  hip?: number;
  height?: number;
  weight?: number;
  bmi?: number;
  imageUrl?: string;
  note?: string;
  recordDate: string;
  planId?: number | null;
}) {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  await assertDietTablesReady(db);
  const result = await db.execute(sql`
    INSERT INTO diet_measurement_records (ledgerId, userId, measureType, chest, waist, hip, height, weight, bmi, imageUrl, note, recordDate, planId)
    VALUES (
      ${data.ledgerId}, ${data.userId}, ${data.measureType},
      ${data.chest ?? null}, ${data.waist ?? null}, ${data.hip ?? null},
      ${data.height ?? null}, ${data.weight ?? null}, ${data.bmi ?? null},
      ${data.imageUrl ?? null}, ${data.note ?? null}, ${data.recordDate}, ${data.planId ?? null}
    )
  `);
  return { id: Number((result as any)[0]?.insertId || (result as any).insertId) };
}

export async function getMeasurementRecords(ledgerId: number, userId: number, days: number = 30) {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  await assertDietTablesReady(db);
  const rows = await db.execute(sql`
    SELECT * FROM diet_measurement_records
    WHERE ledgerId = ${ledgerId} AND userId = ${userId}
    ORDER BY recordDate DESC
    LIMIT ${days}
  `);
  return (rows as any)[0] as any[];
}

export async function getWeightRecords(ledgerId: number, userId: number, days: number = 30) {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  await assertDietTablesReady(db);
  const rows = await db.execute(sql`
    SELECT id, weight, note, recordDate, createdAt
    FROM diet_weight_records
    WHERE ledgerId = ${ledgerId} AND userId = ${userId}
    ORDER BY recordDate ASC
    LIMIT ${days}
  `);
  return (rows as any)[0] as any[];
}

// ========== 卡路里记录 ==========

export async function addCalorieRecord(data: {
  ledgerId: number;
  userId: number;
  calories: number;
  activityType?: string;
  note?: string;
  recordDate: string;
  planId?: number | null;
}) {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  await assertDietTablesReady(db);
  const result = await db.execute(sql`
    INSERT INTO diet_calorie_records (ledgerId, userId, calories, activityType, note, recordDate, planId)
    VALUES (${data.ledgerId}, ${data.userId}, ${data.calories}, ${data.activityType ?? null}, ${data.note ?? null}, ${data.recordDate}, ${data.planId ?? null})
  `);
  return { id: Number((result as any)[0]?.insertId || (result as any).insertId) };
}

export async function getCalorieSummaryByDate(ledgerId: number, userId: number, days: number = 30) {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  await assertDietTablesReady(db);
  const rows = await db.execute(sql`
    SELECT recordDate, SUM(calories) as totalCalories
    FROM diet_calorie_records
    WHERE ledgerId = ${ledgerId} AND userId = ${userId}
    GROUP BY recordDate
    ORDER BY recordDate ASC
    LIMIT ${days}
  `);
  return (rows as any)[0] as any[];
}

// ========== 三餐记录 ==========

export async function addMealRecord(data: {
  ledgerId: number;
  userId: number;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  imageUrl: string;
  aiAnalysis?: string;
  recordDate: string;
  planId?: number | null;
}) {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  await assertDietTablesReady(db);
  const result = await db.execute(sql`
    INSERT INTO diet_meal_records (ledgerId, userId, mealType, imageUrl, aiAnalysis, recordDate, planId)
    VALUES (${data.ledgerId}, ${data.userId}, ${data.mealType}, ${data.imageUrl}, ${data.aiAnalysis ?? null}, ${data.recordDate}, ${data.planId ?? null})
  `);
  return { id: Number((result as any)[0]?.insertId || (result as any).insertId) };
}

export async function getMealRecords(ledgerId: number, userId: number, date?: string) {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  await assertDietTablesReady(db);
  let rows;
  if (date) {
    rows = await db.execute(sql`
      SELECT id, mealType, imageUrl, aiAnalysis, recordDate, createdAt
      FROM diet_meal_records
      WHERE ledgerId = ${ledgerId} AND userId = ${userId} AND recordDate = ${date}
      ORDER BY createdAt ASC
    `);
  } else {
    rows = await db.execute(sql`
      SELECT id, mealType, imageUrl, aiAnalysis, recordDate, createdAt
      FROM diet_meal_records
      WHERE ledgerId = ${ledgerId} AND userId = ${userId}
      ORDER BY recordDate DESC, createdAt ASC
      LIMIT 50
    `);
  }
  return (rows as any)[0] as any[];
}

export async function updateMealAiAnalysis(mealId: number, aiAnalysis: string) {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  await db.execute(sql`
    UPDATE diet_meal_records SET aiAnalysis = ${aiAnalysis} WHERE id = ${mealId}
  `);
}

// ========== 综合统计（按学员） ==========

export async function getDietStats(ledgerId: number, userId: number) {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  await assertDietTablesReady(db);

  const config = await getMemberConfig(ledgerId, userId);
  const weightRows = await db.execute(sql`
    SELECT weight, recordDate FROM diet_weight_records
    WHERE ledgerId = ${ledgerId} AND userId = ${userId}
    ORDER BY recordDate ASC
  `);
  const calorieRows = await db.execute(sql`
    SELECT SUM(calories) as total FROM diet_calorie_records
    WHERE ledgerId = ${ledgerId} AND userId = ${userId}
  `);

  const weights = (weightRows as any)[0] as any[];
  const totalCalories = Number((calorieRows as any)[0]?.[0]?.total || 0);

  return {
    config,
    weightHistory: weights,
    totalCaloriesBurned: totalCalories,
    currentWeight: weights.length > 0 ? Number(weights[weights.length - 1].weight) : (config?.currentWeight ? Number(config.currentWeight) : null),
    startWeight: config?.initialWeight ? Number(config.initialWeight) : (weights.length > 0 ? Number(weights[0].weight) : null),
  };
}

// ========== 减肥分类辅助（确保账本存在对应分类，返回categoryId） ==========
const _dietCategoryCache: Record<string, number> = {};

// 旧分类名称映射表（带 emoji 的旧名 -> 新名）
const DIET_CATEGORY_ALIASES: Record<string, string[]> = {
  '体重/斤': ['体重打卡'],
  '体重/kg': ['体重打卡'],
  'BMI': ['BMI指标'],
  '胸围/cm': ['📏 胸围', '胸围'],
  '腰围/cm': ['📏 腰围', '腰围'],
  '臀围/cm': ['📏 臀围', '臀围'],
  '卡路里/kcal': ['卡路里消耗'],
};

export async function ensureDietCategory(
  ledgerId: number,
  userId: number,
  name: string,
  icon: string,
  color: string
): Promise<number> {
  const cacheKey = `${ledgerId}:${name}`;
  if (_dietCategoryCache[cacheKey]) return _dietCategoryCache[cacheKey];

  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");

  // 查找是否已存在精确同名分类
  const existing = await db.execute(sql`
    SELECT id FROM ledger_categories
    WHERE ledgerId = ${ledgerId} AND name = ${name}
    LIMIT 1
  `);
  const rows = (existing as any)[0] as any[];
  if (rows && rows.length > 0) {
    const id = Number(rows[0].id);
    // 确保 icon 已清除
    await db.execute(sql`UPDATE ledger_categories SET icon = '' WHERE id = ${id} AND icon != ''`);
    _dietCategoryCache[cacheKey] = id;
    return id;
  }

  // 尝试匹配旧的带 emoji 分类名，如果找到则重命名为新名称并清除 icon
  const aliases = DIET_CATEGORY_ALIASES[name] || [];
  for (const oldName of aliases) {
    const oldRows = (await db.execute(sql`
      SELECT id FROM ledger_categories
      WHERE ledgerId = ${ledgerId} AND name = ${oldName}
      LIMIT 1
    `) as any)[0] as any[];
    if (oldRows && oldRows.length > 0) {
      const id = Number(oldRows[0].id);
      await db.execute(sql`UPDATE ledger_categories SET name = ${name}, icon = '' WHERE id = ${id}`);
      _dietCategoryCache[cacheKey] = id;
      return id;
    }
  }

  // 不存在则创建（icon 一律为空）
  const result = await db.execute(sql`
    INSERT INTO ledger_categories (ledgerId, name, type, icon, color, isDefault, createdBy, sortOrder)
    VALUES (${ledgerId}, ${name}, 'expense', '', ${color}, 0, ${userId}, 99)
  `);
  const newId = Number((result as any)[0]?.insertId || 0);
  if (newId > 0) _dietCategoryCache[cacheKey] = newId;
  return newId;
}

// ========== 减重计划（每一期一份） ==========

export type DietPlanInput = {
  startWeight: number;     // 斤
  targetWeight: number;    // 斤
  startDate: string;       // YYYY-MM-DD
  title?: string | null;
  gender?: 'male' | 'female' | null;
  height?: number | null;  // cm
  age?: number | null;
  bodyFat?: number | null; // %
  chest?: number | null;
  waist?: number | null;
  hip?: number | null;
  note?: string | null;
};

async function getDietDb() {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  await assertDietTablesReady(db);
  return db;
}

export async function getActivePlan(ledgerId: number, userId: number) {
  const db = await getDietDb();
  const rows = await db.execute(sql`
    SELECT * FROM diet_plans WHERE ledgerId = ${ledgerId} AND userId = ${userId} AND status = 'active'
    ORDER BY planNo DESC LIMIT 1
  `);
  return ((rows as any)[0] as any[])?.[0] || null;
}

export async function listDietPlans(ledgerId: number, userId: number) {
  const db = await getDietDb();
  const rows = await db.execute(sql`
    SELECT p.*,
      (SELECT w.weight FROM diet_weight_records w WHERE w.planId = p.id ORDER BY w.recordDate DESC, w.id DESC LIMIT 1) AS latestWeight,
      (SELECT w.recordDate FROM diet_weight_records w WHERE w.planId = p.id ORDER BY w.recordDate DESC, w.id DESC LIMIT 1) AS lastCheckIn,
      (SELECT COUNT(DISTINCT w.recordDate) FROM diet_weight_records w WHERE w.planId = p.id) AS checkInDays,
      (SELECT COUNT(*) FROM diet_meal_records m WHERE m.planId = p.id) AS mealCount
    FROM diet_plans p
    WHERE p.ledgerId = ${ledgerId} AND p.userId = ${userId}
    ORDER BY p.planNo DESC
  `);
  return ((rows as any)[0] as any[]) || [];
}

export async function getDietPlan(ledgerId: number, planId: number, userId: number) {
  const db = await getDietDb();
  const rows = await db.execute(sql`
    SELECT * FROM diet_plans WHERE id = ${planId} AND ledgerId = ${ledgerId} AND userId = ${userId} LIMIT 1
  `);
  return ((rows as any)[0] as any[])?.[0] || null;
}

/** 新建一期计划；若已有进行中的计划，自动将其结期 */
export async function createDietPlan(ledgerId: number, userId: number, data: DietPlanInput) {
  const db = await getDietDb();
  const active = await getActivePlan(ledgerId, userId);
  if (active) await endDietPlan(ledgerId, active.id, userId);
  const rows = await db.execute(sql`
    SELECT COALESCE(MAX(planNo), 0) AS maxNo FROM diet_plans WHERE ledgerId = ${ledgerId} AND userId = ${userId}
  `);
  const planNo = Number(((rows as any)[0] as any[])?.[0]?.maxNo || 0) + 1;
  const result = await db.execute(sql`
    INSERT INTO diet_plans (ledgerId, userId, planNo, title, startWeight, targetWeight, startDate, gender, height, age, bodyFat, chest, waist, hip, note, status)
    VALUES (${ledgerId}, ${userId}, ${planNo}, ${data.title ?? null}, ${data.startWeight}, ${data.targetWeight}, ${data.startDate},
      ${data.gender ?? null}, ${data.height ?? null}, ${data.age ?? null}, ${data.bodyFat ?? null},
      ${data.chest ?? null}, ${data.waist ?? null}, ${data.hip ?? null}, ${data.note ?? null}, 'active')
  `);
  const planId = Number((result as any)[0]?.insertId || (result as any).insertId);
  // 建档时把起称体重记入当天
  await db.execute(sql`
    INSERT INTO diet_weight_records (ledgerId, userId, weight, weightUnit, note, recordDate, planId)
    VALUES (${ledgerId}, ${userId}, ${data.startWeight}, 'jin', '本期起始体重', ${data.startDate}, ${planId})
  `);
  return { id: planId, planNo };
}

export async function endDietPlan(ledgerId: number, planId: number, userId: number) {
  const db = await getDietDb();
  const rows = await db.execute(sql`
    SELECT weight FROM diet_weight_records WHERE planId = ${planId} AND ledgerId = ${ledgerId} AND userId = ${userId}
    ORDER BY recordDate DESC, id DESC LIMIT 1
  `);
  const latest = ((rows as any)[0] as any[])?.[0]?.weight ?? null;
  const p = await getDietPlan(ledgerId, planId, userId);
  await db.execute(sql`
    UPDATE diet_plans SET status = 'completed', endDate = CURDATE(), endWeight = ${latest ?? p?.startWeight ?? null}
    WHERE id = ${planId} AND ledgerId = ${ledgerId} AND userId = ${userId} AND status = 'active'
  `);
  return { success: true };
}

/** 计划详情：体重、三餐、消耗、三围全部按本期筛选 */
export async function getDietPlanDetail(ledgerId: number, planId: number, userId: number) {
  const plan = await getDietPlan(ledgerId, planId, userId);
  if (!plan) return null;
  const db = await getDietDb();
  const weights = ((await db.execute(sql`
    SELECT id, weight, weightUnit, imageUrl, note, recordDate, createdAt FROM diet_weight_records
    WHERE planId = ${planId} AND ledgerId = ${ledgerId} AND userId = ${userId} ORDER BY recordDate ASC, id ASC
  `)) as any)[0] as any[];
  const meals = ((await db.execute(sql`
    SELECT id, mealType, imageUrl, aiAnalysis, recordDate, createdAt FROM diet_meal_records
    WHERE planId = ${planId} AND ledgerId = ${ledgerId} AND userId = ${userId} ORDER BY recordDate ASC, createdAt ASC
  `)) as any)[0] as any[];
  const calories = ((await db.execute(sql`
    SELECT recordDate, SUM(calories) AS totalCalories FROM diet_calorie_records
    WHERE planId = ${planId} AND ledgerId = ${ledgerId} AND userId = ${userId} GROUP BY recordDate
  `)) as any)[0] as any[];
  const measurements = ((await db.execute(sql`
    SELECT * FROM diet_measurement_records WHERE planId = ${planId} AND ledgerId = ${ledgerId} AND userId = ${userId}
    ORDER BY recordDate ASC
  `)) as any)[0] as any[];
  return {
    plan,
    weights: weights.map((w: any) => ({ ...w, weight: Number(w.weight) })),
    meals: meals.map((m: any) => ({ ...m, aiAnalysis: m.aiAnalysis ? (() => { try { return JSON.parse(m.aiAnalysis); } catch { return null; } })() : null })),
    calories: calories.map((c: any) => ({ ...c, totalCalories: Number(c.totalCalories) })),
    measurements,
  };
}

// ========== PK 隐私设置 & 排行榜 ==========

export type PkSettings = {
  enabled: boolean;
  nameMode: 'full' | 'partial' | 'anonymous';
  dataMode: 'percent' | 'actual';
  avatarVisible: boolean;
};

const PK_DEFAULT: PkSettings = { enabled: true, nameMode: 'partial', dataMode: 'percent', avatarVisible: true };

export async function getPkSettings(ledgerId: number, userId: number): Promise<PkSettings> {
  const db = await getDietDb();
  const rows = await db.execute(sql`SELECT enabled, nameMode, dataMode, avatarVisible FROM diet_pk_settings WHERE ledgerId = ${ledgerId} AND userId = ${userId} LIMIT 1`);
  const r = ((rows as any)[0] as any[])?.[0];
  if (!r) return { ...PK_DEFAULT };
  return { enabled: !!r.enabled, nameMode: r.nameMode, dataMode: r.dataMode, avatarVisible: !!r.avatarVisible };
}

export async function savePkSettings(ledgerId: number, userId: number, s: PkSettings) {
  const db = await getDietDb();
  await db.execute(sql`
    INSERT INTO diet_pk_settings (ledgerId, userId, enabled, nameMode, dataMode, avatarVisible)
    VALUES (${ledgerId}, ${userId}, ${s.enabled ? 1 : 0}, ${s.nameMode}, ${s.dataMode}, ${s.avatarVisible ? 1 : 0})
    ON DUPLICATE KEY UPDATE enabled = VALUES(enabled), nameMode = VALUES(nameMode), dataMode = VALUES(dataMode), avatarVisible = VALUES(avatarVisible)
  `);
  return { success: true };
}

/** 按用户设置处理昵称：全名 / 隐去一部分 / 匿名 */
export function maskName(name: string, mode: PkSettings['nameMode']) {
  const n = (name || "").trim();
  if (mode === 'full') return n;
  if (mode === 'anonymous') return "匿名选手";
  if (!n) return "匿名选手";
  if (/^[\u4e00-\u9fa5]+$/.test(n)) {
    if (n.length === 1) return n;
    if (n.length === 2) return n[0] + "*";
    return n[0] + "*".repeat(n.length - 2) + n[n.length - 1];
  }
  if (n.length <= 2) return n[0] + "*";
  return n.slice(0, 2) + "***";
}

/** 账本排行榜：只收录公开参与且本期有计划的成员，字段按各自设置输出 */
export async function getDietLeaderboard(ledgerId: number) {
  const db = await getDietDb();
  const rows = await db.execute(sql`
    SELECT p.userId, p.planNo, p.startWeight, p.targetWeight, p.status,
      (SELECT w.weight FROM diet_weight_records w WHERE w.planId = p.id ORDER BY w.recordDate DESC, w.id DESC LIMIT 1) AS latestWeight,
      (SELECT COUNT(DISTINCT w.recordDate) FROM diet_weight_records w WHERE w.planId = p.id) AS checkInDays,
      s.enabled AS pkEnabled, s.nameMode, s.dataMode, s.avatarVisible,
      u.name AS userNickname, u.username AS username, u.avatar AS avatar
    FROM diet_plans p
    JOIN users u ON u.id = p.userId
    LEFT JOIN diet_pk_settings s ON s.ledgerId = p.ledgerId AND s.userId = p.userId
    WHERE p.ledgerId = ${ledgerId} AND p.status = 'active'
      AND (s.enabled IS NULL OR s.enabled = 1)
  `);
  const list = (((rows as any)[0] as any[]) || []).map((r: any) => {
    const start = Number(r.startWeight), target = Number(r.targetWeight);
    const cur = r.latestWeight != null ? Number(r.latestWeight) : start;
    const need = Math.max(0, start - target);
    const lost = Math.max(0, start - cur);
    const pct = need > 0 ? Math.min(100, Math.round((lost / need) * 100)) : 0;
    const nameMode: PkSettings['nameMode'] = r.nameMode || PK_DEFAULT.nameMode;
    const dataMode: PkSettings['dataMode'] = r.dataMode || PK_DEFAULT.dataMode;
    const showAvatar = r.avatarVisible == null ? true : !!r.avatarVisible;
    return {
      userId: Number(r.userId),
      name: maskName(r.userNickname || r.username || `用户${r.userId}`, nameMode),
      avatar: showAvatar ? (r.avatar || null) : null,
      avatarHidden: !showAvatar,
      pct,
      lost: dataMode === 'actual' ? Number(lost.toFixed(1)) : null,
      checkInDays: Number(r.checkInDays || 0),
    };
  });
  list.sort((a: any, b: any) => b.pct - a.pct || b.checkInDays - a.checkInDays);
  return list.map((r: any, i: number) => ({ ...r, rank: i + 1 }));
}
