/**
 * 减肥账本 - 积分 / 每日任务 / 连续打卡成就 / PK 周奖励
 * 所有奖励写入 diet_points_log，refKey 唯一，重复调用不会重复发分。
 */
import { getLedgerDb } from "./db";
import { sql } from "drizzle-orm";

export const DIET_POINTS = {
  weight: 10,
  meal: 10,
  maxMealsPerDay: 3,
  calorie: 10,
  fullDay: 30,
  streak: { 3: 0, 7: 50, 14: 100, 21: 200, 28: 500 } as Record<number, number>,
  milestonePerJin: 50,
  pkWeekly: [300, 100, 100],
};

export type Earned = { source: string; points: number; label: string };

async function getDb() {
  const db = await getLedgerDb();
  if (!db) throw new Error("DB connection failed");
  return db;
}

function todayStr(d = new Date()) {
  // 北京时间
  const bj = new Date(d.getTime() + 8 * 3600 * 1000);
  return bj.toISOString().slice(0, 10);
}

async function award(
  db: any,
  a: { ledgerId: number; userId: number; planId: number | null; source: string; refKey: string; points: number; label: string; recordDate: string }
) {
  if (a.points <= 0) return;
  await db.execute(sql`
    INSERT IGNORE INTO diet_points_log (ledgerId, userId, planId, source, refKey, points, label, recordDate)
    VALUES (${a.ledgerId}, ${a.userId}, ${a.planId}, ${a.source}, ${a.refKey}, ${a.points}, ${a.label}, ${a.recordDate})
  `);
}

/** 连续打卡天数（有体重记录的连续天数，以 date 为终点；今天没打则从昨天算） */
async function calcStreak(db: any, ledgerId: number, userId: number, endDate: string) {
  const rows = await db.execute(sql`
    SELECT DISTINCT recordDate FROM diet_weight_records
    WHERE ledgerId = ${ledgerId} AND userId = ${userId} AND recordDate <= ${endDate}
    ORDER BY recordDate DESC LIMIT 400
  `);
  const days = new Set(((rows as any)[0] as any[]).map((r) => String(r.recordDate).slice(0, 10)));
  const one = 86400000;
  let cursor = new Date(endDate + "T00:00:00Z");
  if (!days.has(endDate)) cursor = new Date(cursor.getTime() - one);
  let streak = 0;
  while (days.has(cursor.toISOString().slice(0, 10))) {
    streak++;
    cursor = new Date(cursor.getTime() - one);
  }
  return streak;
}

function mondayOf(dateStr: string) {
  const d = new Date(dateStr + "T00:00:00Z");
  const dow = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - dow * 86400000).toISOString().slice(0, 10);
}

/**
 * 记录动作后调用：发当日分、满卡、连续打卡、里程碑、PK 周奖励，并写入今日 PK 快照。
 * 返回本次新获得的积分明细。
 */
export async function evaluateDietRewards(
  ledgerId: number,
  userId: number,
  planId: number | null,
  recordDate: string,
  action: "weight" | "meal" | "calorie" | "measurement" | "plan"
): Promise<Earned[]> {
  const db = await getDb();
  const rows0 = await db.execute(sql`SELECT COALESCE(MAX(id),0) AS maxId FROM diet_points_log WHERE ledgerId = ${ledgerId} AND userId = ${userId}`);
  const fromId = Number(((rows0 as any)[0] as any[])?.[0]?.maxId || 0);
  const today = todayStr();
  const P = DIET_POINTS;

  if (action === "weight") {
    await award(db, { ledgerId, userId, planId, source: "weight", refKey: `weight:${recordDate}`, points: P.weight, label: "体重打卡", recordDate });
  } else if (action === "calorie") {
    await award(db, { ledgerId, userId, planId, source: "calorie", refKey: `calorie:${recordDate}`, points: P.calorie, label: "记录消耗", recordDate });
  } else if (action === "meal") {
    const cnt = await db.execute(sql`SELECT COUNT(*) AS c FROM diet_points_log WHERE ledgerId = ${ledgerId} AND userId = ${userId} AND source = 'meal' AND recordDate = ${recordDate}`);
    const n = Number(((cnt as any)[0] as any[])?.[0]?.c || 0);
    if (n < P.maxMealsPerDay) {
      await award(db, { ledgerId, userId, planId, source: "meal", refKey: `meal:${recordDate}:${n + 1}`, points: P.meal, label: "三餐拍照", recordDate });
    }
  }

  // 每日满卡：体重 + 三餐拍照 ≥3 + 消耗
  if (action === "weight" || action === "meal" || action === "calorie") {
    const t = await db.execute(sql`
      SELECT
        SUM(CASE WHEN source='weight' THEN 1 ELSE 0 END) AS w,
        SUM(CASE WHEN source='meal' THEN 1 ELSE 0 END) AS m,
        SUM(CASE WHEN source='calorie' THEN 1 ELSE 0 END) AS c
      FROM diet_points_log WHERE ledgerId = ${ledgerId} AND userId = ${userId} AND recordDate = ${recordDate}
    `);
    const r: any = ((t as any)[0] as any[])?.[0] || {};
    if (Number(r.w || 0) >= 1 && Number(r.m || 0) >= 3 && Number(r.c || 0) >= 1) {
      await award(db, { ledgerId, userId, planId, source: "full", refKey: `full:${recordDate}`, points: P.fullDay, label: "今日满卡奖励", recordDate });
    }
  }

  // 连续打卡
  if (action === "weight") {
    const streak = await calcStreak(db, ledgerId, userId, recordDate);
    for (const [daysStr, pts] of Object.entries(P.streak)) {
      const days = Number(daysStr);
      if (pts > 0 && streak >= days) {
        await award(db, { ledgerId, userId, planId, source: "streak", refKey: `streak${days}`, points: pts, label: `连续打卡 ${days} 天`, recordDate });
      }
    }
  }

  // 里程碑：本期每减 1 斤 +50
  if (planId && (action === "weight" || action === "plan")) {
    const p = await db.execute(sql`SELECT startWeight FROM diet_plans WHERE id = ${planId}`);
    const start = Number(((p as any)[0] as any[])?.[0]?.startWeight || 0);
    if (start > 0) {
      const w = await db.execute(sql`SELECT weight FROM diet_weight_records WHERE planId = ${planId} ORDER BY recordDate DESC, id DESC LIMIT 1`);
      const cur = Number(((w as any)[0] as any[])?.[0]?.weight || start);
      const lostJin = Math.max(0, Math.floor(start - cur));
      for (let n = 1; n <= lostJin; n++) {
        await award(db, { ledgerId, userId, planId, source: "milestone", refKey: `milestone:${planId}:${n}`, points: P.milestonePerJin, label: `已减 ${n} 斤`, recordDate });
      }
    }
  }

  // PK：写今日快照 + 结算上周
  try {
    await evaluatePkWeekly(db, ledgerId, userId, today);
  } catch (e) {
    console.error("[diet rewards] pk weekly failed", e);
  }

  const newRows = await db.execute(sql`
    SELECT source, points, label, recordDate FROM diet_points_log
    WHERE ledgerId = ${ledgerId} AND userId = ${userId} AND id > ${fromId} ORDER BY id ASC
  `);
  return (((newRows as any)[0] as any[]) || []).map((r) => ({
    source: r.source,
    points: Number(r.points),
    label: r.label,
  }));
}

async function evaluatePkWeekly(db: any, ledgerId: number, userId: number, today: string) {
  // 今日快照
  const lb = await db.execute(sql`
    SELECT p.userId, p.startWeight, p.targetWeight,
      (SELECT w.weight FROM diet_weight_records w WHERE w.planId = p.id ORDER BY w.recordDate DESC, w.id DESC LIMIT 1) AS latestWeight
    FROM diet_plans p
    LEFT JOIN diet_pk_settings s ON s.ledgerId = p.ledgerId AND s.userId = p.userId
    WHERE p.ledgerId = ${ledgerId} AND p.status = 'active' AND (s.enabled IS NULL OR s.enabled = 1)
  `);
  for (const r of ((lb as any)[0] as any[])) {
    const start = Number(r.startWeight), target = Number(r.targetWeight);
    const cur = r.latestWeight != null ? Number(r.latestWeight) : start;
    const need = Math.max(0, start - target);
    const pct = need > 0 ? Math.min(100, Math.round((Math.max(0, start - cur) / need) * 100)) : 0;
    await db.execute(sql`
      INSERT INTO diet_pk_snapshots (ledgerId, userId, date, pct) VALUES (${ledgerId}, ${Number(r.userId)}, ${today}, ${pct})
      ON DUPLICATE KEY UPDATE pct = VALUES(pct)
    `);
  }

  // 上周（已结束的周）排名
  const thisMonday = mondayOf(today);
  const prevMonday = new Date(new Date(thisMonday + "T00:00:00Z").getTime() - 7 * 86400000).toISOString().slice(0, 10);
  const prevSunday = new Date(new Date(thisMonday + "T00:00:00Z").getTime() - 86400000).toISOString().slice(0, 10);
  const snap = await db.execute(sql`
    SELECT s.userId, s.pct FROM diet_pk_snapshots s
    WHERE s.ledgerId = ${ledgerId} AND s.date = (
      SELECT MAX(s2.date) FROM diet_pk_snapshots s2 WHERE s2.ledgerId = s.ledgerId AND s2.userId = s.userId AND s2.date BETWEEN ${prevMonday} AND ${prevSunday}
    ) AND s.date BETWEEN ${prevMonday} AND ${prevSunday}
  `);
  const list = (((snap as any)[0] as any[]) || []).map((r) => ({ userId: Number(r.userId), pct: Number(r.pct) }));
  if (list.length < 2) return;
  list.sort((a, b) => b.pct - a.pct);
  const myRank = list.findIndex((x) => x.userId === userId);
  if (myRank >= 0 && myRank < DIET_POINTS.pkWeekly.length) {
    await award(db, {
      ledgerId, userId, planId: null, source: "pk_weekly", refKey: `pk:${prevMonday}`,
      points: DIET_POINTS.pkWeekly[myRank], label: myRank === 0 ? "PK 周冠军" : `PK 周第 ${myRank + 1} 名`,
      recordDate: today,
    });
  }
}

export type AchievementDef = { key: string; name: string; desc: string; cond: (s: any) => boolean; icon: string };

const STREAK_TIERS = [
  { days: 3, name: "起步自律", desc: "连续打卡 3 天", icon: "sprout" },
  { days: 7, name: "一周达人", desc: "连续打卡 7 天", icon: "flame" },
  { days: 14, name: "两周铁人", desc: "连续打卡 14 天", icon: "shield" },
  { days: 21, name: "习惯养成", desc: "连续打卡 21 天", icon: "trophy" },
  { days: 28, name: "28 天毕业", desc: "连续打卡 28 天", icon: "medal" },
];
const FULL_TIERS = [
  { n: 5, name: "满卡新手", desc: "5 天完成全部打卡" },
  { n: 10, name: "满卡达人", desc: "10 天完成全部打卡" },
  { n: 20, name: "满卡之王", desc: "20 天完成全部打卡" },
];
const LOSE_TIERS = [
  { n: 1, name: "第一斤", desc: "本期累计减重 1 斤" },
  { n: 5, name: "五斤达成", desc: "本期累计减重 5 斤" },
  { n: 10, name: "十斤达成", desc: "本期累计减重 10 斤" },
];

/** 首页/成就页数据：积分、今日任务、连续天数、成就 */
export async function getDietDailyState(ledgerId: number, userId: number, planId?: number | null) {
  const db = await getDb();
  const today = todayStr();

  // 顺手写一次今日 PK 快照并结算周奖励（幂等）
  try { await evaluatePkWeekly(db, ledgerId, userId, today); } catch (e) { console.error("[diet rewards] pk weekly failed", e); }

  const totals = await db.execute(sql`
    SELECT COALESCE(SUM(points),0) AS total,
      COALESCE(SUM(CASE WHEN recordDate = ${today} THEN points ELSE 0 END),0) AS todayPts
    FROM diet_points_log WHERE ledgerId = ${ledgerId} AND userId = ${userId}
  `);
  const total = Number(((totals as any)[0] as any[])?.[0]?.total || 0);
  const todayPts = Number(((totals as any)[0] as any[])?.[0]?.todayPts || 0);

  const td = await db.execute(sql`
    SELECT SUM(CASE WHEN source='weight' THEN 1 ELSE 0 END) AS w,
      SUM(CASE WHEN source='meal' THEN 1 ELSE 0 END) AS m,
      SUM(CASE WHEN source='calorie' THEN 1 ELSE 0 END) AS c,
      SUM(CASE WHEN source='full' THEN 1 ELSE 0 END) AS f
    FROM diet_points_log WHERE ledgerId = ${ledgerId} AND userId = ${userId} AND recordDate = ${today}
  `);
  const r: any = ((td as any)[0] as any[])?.[0] || {};
  const tasks = [
    { key: "weight", label: "记录体重", points: DIET_POINTS.weight, done: Number(r.w || 0) > 0 },
    { key: "meal", label: `三餐拍照（${Math.min(3, Number(r.m || 0))}/3）`, points: DIET_POINTS.meal * 3, done: Number(r.m || 0) >= 3 },
    { key: "calorie", label: "记录消耗", points: DIET_POINTS.calorie, done: Number(r.c || 0) > 0 },
    { key: "full", label: "全部完成", points: DIET_POINTS.fullDay, done: Number(r.f || 0) > 0 },
  ];

  const streak = await calcStreak(db, ledgerId, userId, today);

  // 本期已减
  let lostJin = 0;
  const pid = planId || null;
  if (pid) {
    const p = await db.execute(sql`SELECT startWeight FROM diet_plans WHERE id = ${pid} AND ledgerId = ${ledgerId} AND userId = ${userId}`);
    const start = Number(((p as any)[0] as any[])?.[0]?.startWeight || 0);
    if (start > 0) {
      const w = await db.execute(sql`SELECT weight FROM diet_weight_records WHERE planId = ${pid} ORDER BY recordDate DESC, id DESC LIMIT 1`);
      lostJin = Math.max(0, Math.floor(start - Number(((w as any)[0] as any[])?.[0]?.weight || start)));
    }
  }
  const fullDays = await db.execute(sql`SELECT COUNT(*) AS c FROM diet_points_log WHERE ledgerId = ${ledgerId} AND userId = ${userId} AND source = 'full'`);
  const fullCnt = Number(((fullDays as any)[0] as any[])?.[0]?.c || 0);
  const pkWins = await db.execute(sql`SELECT COUNT(*) AS c FROM diet_points_log WHERE ledgerId = ${ledgerId} AND userId = ${userId} AND source = 'pk_weekly' AND label = 'PK 周冠军'`);
  const pkWinCnt = Number(((pkWins as any)[0] as any[])?.[0]?.c || 0);

  const achievements: any[] = [];
  STREAK_TIERS.forEach((t) => achievements.push({ key: `streak${t.days}`, name: t.name, desc: t.desc, icon: t.icon, progress: Math.min(streak, t.days), target: t.days, unlocked: streak >= t.days }));
  FULL_TIERS.forEach((t) => achievements.push({ key: `full${t.n}`, name: t.name, desc: t.desc, icon: "calendar-check", progress: Math.min(fullCnt, t.n), target: t.n, unlocked: fullCnt >= t.n }));
  LOSE_TIERS.forEach((t) => achievements.push({ key: `lose${t.n}`, name: t.name, desc: t.desc, icon: "scale", progress: Math.min(lostJin, t.n), target: t.n, unlocked: lostJin >= t.n }));
  achievements.push({ key: "pk1", name: "PK 周冠军", desc: "拿到一次 PK 周第一", icon: "crown", progress: Math.min(pkWinCnt, 1), target: 1, unlocked: pkWinCnt >= 1 });

  return { total, todayPts, streak, tasks, lostJin, achievements };
}

export async function getDietPointsLog(ledgerId: number, userId: number, limit = 60) {
  const db = await getDb();
  const rows = await db.execute(sql`
    SELECT source, points, label, recordDate, createdAt FROM diet_points_log
    WHERE ledgerId = ${ledgerId} AND userId = ${userId}
    ORDER BY id DESC LIMIT ${limit}
  `);
  return ((rows as any)[0] as any[]) || [];
}
