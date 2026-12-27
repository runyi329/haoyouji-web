/**
 * 减肥账本首页（AC 型）
 * - 红色区域：本期减重计划汇总 + “添加减重计划”入口
 * - 下方：历史各期计划列表
 * - 教练（owner）：学员管理入口
 */
import { useParams, useLocation } from "wouter";
import {
  ChevronLeft, ChevronRight, Settings, Users, User,
  Plus, Target, CalendarDays, Loader2, CheckCircle2,
  Trophy, Lock, EyeOff, Star, Flame, CheckCircle2 as DoneIcon, Circle,
  Sprout, Shield, Medal, CalendarCheck, Crown, Scale,
} from "lucide-react";
import { trpc as _trpc } from "@/lib/trpc";
import { trpc } from "@/lib/trpc";

const ACH_ICON: Record<string, any> = {
  sprout: Sprout, flame: Flame, shield: Shield, trophy: Trophy, medal: Medal,
  "calendar-check": CalendarCheck, scale: Scale, crown: Crown,
};

export default function DietLedger() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const ledgerId = Number(id);

  const { data: ledgerData } = trpc.ledger.getById.useQuery({ ledgerId });
  const { data: plans = [], isLoading } = trpc.diet.listPlans.useQuery({ ledgerId });
  const isOwner = (ledgerData as any)?.userRole === "owner";
  const { data: allConfigs = [] } = trpc.diet.getAllMemberConfigs.useQuery(
    { ledgerId },
    { enabled: isOwner }
  );

  const { data: board = [] } = trpc.diet.getLeaderboard.useQuery({ ledgerId });

  const { data: pkSettings } = trpc.diet.getPkSettings.useQuery({ ledgerId });
  const { data: me } = trpc.auth.me.useQuery();
  const list = (plans as any[]) || [];
  const activePlan = list.find((p) => p.status === "active") || null;
  const history = list.filter((p) => p.status !== "active");
  const { data: daily } = trpc.diet.getDailyState.useQuery({ ledgerId, planId: activePlan?.id });

  const prog = (p: any) => {
    const start = Number(p.startWeight);
    const target = Number(p.targetWeight);
    const cur = p.latestWeight != null ? Number(p.latestWeight) : start;
    const need = Math.max(0, start - target);
    const lost = Math.max(0, start - cur);
    return { start, target, cur, lost, need, pct: need > 0 ? Math.min(100, Math.round((lost / need) * 100)) : 0 };
  };

  return (
    <div className="min-h-screen bg-[#F7FBF2] pb-20">
      {/* 红色顶部区域 */}
      <div className="bg-gradient-to-r from-[#6BAE2E] to-[#8CC63F] text-white px-4 pt-3 pb-6 rounded-b-3xl">
        <div className="flex items-center">
          <button onClick={() => setLocation("/ledger")} className="p-1 -ml-1">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="flex-1 text-center text-base font-semibold truncate px-2">
            {(ledgerData as any)?.name || "减肥账本"}
          </h1>
          <div className="flex items-center gap-1">
            {isOwner && (
              <button
                onClick={() => setLocation(`/ledger/${ledgerId}/diet-members`)}
                className="p-1.5"
                title="学员管理"
              >
                <Users className="w-5 h-5" />
              </button>
            )}
            <button onClick={() => setLocation(`/ledger/${ledgerId}/settings`)} className="p-1.5">
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="h-28 flex items-center justify-center opacity-80">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        ) : activePlan ? (
          <button
            onClick={() => setLocation(`/ledger/${ledgerId}/diet-plan/${activePlan.id}`)}
            className="mt-4 w-full text-left"
          >
            <div className="flex items-end justify-between">
              <div>
                <div className="text-xs opacity-80 flex items-center gap-1">
                  <Target className="w-3 h-3" />
                  {activePlan.title || `第 ${activePlan.planNo} 期减重计划`} · 进行中
                </div>
                <div className="mt-1">
                  <span className="text-3xl font-bold">{prog(activePlan).cur}</span>
                  <span className="text-xs ml-1 opacity-90">斤（当前）</span>
                </div>
              </div>
              <div className="text-right text-xs opacity-90 leading-5">
                <div>起始 {prog(activePlan).start} 斤</div>
                <div>目标 {prog(activePlan).target} 斤</div>
              </div>
            </div>
            <div className="mt-3 h-2 rounded-full bg-white/30 overflow-hidden">
              <div className="h-full bg-white rounded-full" style={{ width: `${prog(activePlan).pct}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-xs opacity-90">
              <span>已减 {prog(activePlan).lost.toFixed(1)} 斤 · {prog(activePlan).pct}%</span>
              <span className="flex items-center">查看本期专区<ChevronRight className="w-3.5 h-3.5" /></span>
            </div>
          </button>
        ) : (
          <div className="mt-5 mb-1 text-center">
            <CalendarDays className="w-8 h-8 mx-auto opacity-70" />
            <div className="mt-2 text-sm font-medium">还没有减重计划</div>
            <div className="text-xs opacity-80 mt-1">先建一份档案：体重、想减几斤、身高、年龄</div>
          </div>
        )}

        {/* 添加减重计划（红色区域主入口） */}
        <button
          onClick={() => setLocation(`/ledger/${ledgerId}/diet-plan-new`)}
          className="mt-4 w-full h-12 rounded-2xl bg-white text-[#5E9E25] font-semibold text-base shadow-sm flex items-center justify-center gap-2 active:scale-[0.99]"
        >
          <span className="w-6 h-6 rounded-full bg-[#5E9E25] text-white flex items-center justify-center">
            <Plus className="w-4 h-4" />
          </span>
          {activePlan ? "添加新的减重计划" : "添加减重计划"}
        </button>
      </div>

      <div className="px-4 mt-4 space-y-3">
        {/* 积分 & 今日任务 */}
        {daily && (
          <div className="bg-white rounded-2xl shadow-sm p-4">
            <div className="flex items-end justify-between">
              <div>
                <div className="text-xs text-gray-500">我的积分</div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-bold text-[#5E9E25]">{Number(daily.total).toLocaleString()}</span>
                  {Number(daily.todayPts) > 0 && (
                    <span className="text-xs text-[#5E9E25]">今日 +{daily.todayPts}</span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F1F8E8] text-[#5E9E25] text-xs">
                <Flame className="w-3.5 h-3.5" />
                连续 {daily.streak} 天
              </div>
            </div>
            <div className="mt-3 space-y-1.5">
              {(daily.tasks as any[]).map((t) => (
                <button
                  key={t.key}
                  onClick={() => setLocation(
                    t.key === "meal" ? `/ledger/${ledgerId}/diet-meal`
                      : t.key === "calorie" ? `/ledger/${ledgerId}/diet-add?type=calorie`
                      : `/ledger/${ledgerId}/diet-checkin`
                  )}
                  className="w-full flex items-center gap-2 py-1.5 text-left"
                >
                  {t.done ? (
                    <DoneIcon className="w-5 h-5 text-[#6BAE2E]" />
                  ) : (
                    <Circle className="w-5 h-5 text-gray-300" />
                  )}
                  <span className={`flex-1 text-sm ${t.done ? "text-gray-400 line-through" : "text-gray-700"}`}>{t.label}</span>
                  <span className={`text-xs ${t.done ? "text-gray-300" : "text-[#5E9E25]"}`}>
                    {t.done ? "已完成" : `+${t.points} 分`}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 成就 */}
        {daily && (
          <div className="bg-white rounded-2xl shadow-sm p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-gray-800">
                <Star className="w-4 h-4 text-[#6BAE2E]" />成就
              </span>
              <button onClick={() => setLocation(`/ledger/${ledgerId}/diet-achievements`)} className="text-xs text-[#5E9E25]">
                全部成就
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {(daily.achievements as any[]).slice(0, 4).map((a) => {
                const Icon = ACH_ICON[a.icon] || Trophy;
                return (
                  <div key={a.key} className="flex flex-col items-center gap-1">
                    <span className={`w-11 h-11 rounded-full flex items-center justify-center ${a.unlocked ? "bg-[#6BAE2E] text-white" : "bg-gray-100 text-gray-300"}`}>
                      {a.unlocked ? <Icon className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
                    </span>
                    <span className={`text-[11px] text-center ${a.unlocked ? "text-gray-700" : "text-gray-400"}`}>{a.name}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 教练：学员进度 */}
        {isOwner && (allConfigs as any[]).length > 0 && (
          <div className="bg-white rounded-2xl shadow-sm p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold text-gray-800">学员进度</span>
              <button onClick={() => setLocation(`/ledger/${ledgerId}/diet-members`)} className="text-xs text-[#5E9E25]">
                学员管理
              </button>
            </div>
            <div className="space-y-3">
              {(allConfigs as any[]).slice(0, 3).map((c: any) => {
                const ini = Number(c.initialWeight);
                const tgt = Number(c.targetWeight);
                const cur = Number(c.latestWeight || c.initialWeight);
                const total = ini - tgt;
                const lost = Math.max(0, ini - cur);
                const pct = total > 0 ? Math.min(100, Math.round((lost / total) * 100)) : 0;
                return (
                  <div key={c.userId}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="flex items-center gap-2 text-xs font-medium text-gray-700">
                        <span className="w-6 h-6 rounded-full bg-[#F1F8E8] flex items-center justify-center">
                          <User className="w-3 h-3 text-[#7AB843]" />
                        </span>
                        {c.nickname || `学员${c.userId}`}
                      </span>
                      <span className="text-xs text-[#5E9E25]">已减 {lost.toFixed(1)} 斤 ({pct}%)</span>
                    </div>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-[#7AB843] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* PK 排行榜 */}
        <div className="bg-white rounded-2xl shadow-sm">
          <div className="px-4 pt-4 pb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-sm font-semibold text-gray-800">
              <Trophy className="w-4 h-4 text-[#5E9E25]" />PK 排行榜
            </span>
            <button
              onClick={() => setLocation(`/ledger/${ledgerId}/diet-pk-settings`)}
              className="text-xs text-[#5E9E25] flex items-center gap-1"
            >
              隐私设置
            </button>
          </div>
          {pkSettings && !pkSettings.enabled && (
            <div className="mx-4 mb-3 rounded-xl bg-gray-50 px-3 py-2 flex items-center gap-2 text-xs text-gray-500">
              <EyeOff className="w-3.5 h-3.5 text-gray-400" />
              你目前不公开参与 PK，排行榜中看不到你
            </div>
          )}
          {(board as any[]).length === 0 ? (
            <div className="px-4 pb-4 text-xs text-gray-400">还没有人开始本期减重计划</div>
          ) : (
            <div className="px-4 pb-3 space-y-2">
              {(board as any[]).slice(0, 5).map((b: any) => {
                const mine = Number(b.userId) === Number((me as any)?.id);
                return (
                  <div
                    key={b.userId}
                    className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 ${mine ? "bg-[#F1F8E8]" : ""}`}
                  >
                    <span className={`w-6 text-center text-sm font-bold ${b.rank === 1 ? "text-[#5E9E25]" : "text-gray-400"}`}>{b.rank}</span>
                    <span className="w-8 h-8 rounded-full bg-[#E6F2D8] overflow-hidden flex items-center justify-center flex-shrink-0">
                      {b.avatar ? (
                        <img src={b.avatar} alt="" loading="lazy" className="w-full h-full object-cover" />
                      ) : b.avatar === null ? (
                        <EyeOff className="w-3.5 h-3.5 text-[#A5D07A]" />
                      ) : (
                        <User className="w-3.5 h-3.5 text-[#7AB843]" />
                      )}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className={`text-sm truncate ${mine ? "text-[#5E9E25] font-medium" : "text-gray-800"}`}>
                        {b.name}
                        {mine && <span className="text-[10px] ml-1 text-gray-400">（你）</span>}
                      </div>
                      <div className="mt-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full bg-[#7AB843] rounded-full" style={{ width: `${b.pct}%` }} />
                      </div>
                    </div>
                    <span className="text-sm font-semibold text-gray-800 flex-shrink-0">
                      {b.lost != null ? `已减 ${b.lost} 斤` : `${b.pct}%`}
                    </span>
                  </div>
                );
              })}
              <p className="text-[11px] text-gray-400 pt-0.5">按各自目标完成度排名，不显示真实体重</p>
            </div>
          )}
        </div>

        {/* 历史计划 */}
        <div className="bg-white rounded-2xl shadow-sm">
          <div className="px-4 pt-4 pb-2 text-sm font-semibold text-gray-800">我的减重历程</div>
          {list.length === 0 ? (
            <div className="px-4 pb-5 text-xs text-gray-400">每一期计划都会记录在这里</div>
          ) : (
            <div className="divide-y divide-gray-100">
              {[...(activePlan ? [activePlan] : []), ...history].map((p: any) => {
                const g = prog(p);
                const done = p.status === "completed";
                const achieved = done && g.cur <= g.target;
                return (
                  <button
                    key={p.id}
                    onClick={() => setLocation(`/ledger/${ledgerId}/diet-plan/${p.id}`)}
                    className="w-full px-4 py-3 flex items-center gap-3 text-left active:bg-gray-50"
                  >
                    <span className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${done ? "bg-gray-100" : "bg-[#F1F8E8]"}`}>
                      {done ? (
                        <CheckCircle2 className={`w-4 h-4 ${achieved ? "text-[#5E9E25]" : "text-gray-400"}`} />
                      ) : (
                        <Target className="w-4 h-4 text-[#5E9E25]" />
                      )}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-gray-800 truncate">
                          {p.title || `第 ${p.planNo} 期减重计划`}
                        </span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full flex-shrink-0 ${
                          done ? (achieved ? "bg-[#F1F8E8] text-[#5E9E25]" : "bg-gray-100 text-gray-500") : "bg-[#5E9E25] text-white"
                        }`}>
                          {done ? (achieved ? "已达成" : "已结期") : "进行中"}
                        </span>
                      </div>
                      <div className="text-xs text-gray-400 mt-0.5">
                        {g.start} → {g.target} 斤 · 已减 {g.lost.toFixed(1)} 斤 · 打卡 {p.checkInDays || 0} 天
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-300 flex-shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
