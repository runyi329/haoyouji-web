/**
 * 减重计划详情（减肥专区）
 * - 顶部：本期汇总（起始 / 当前 / 目标 / 进度）
 * - 体重走势曲线
 * - 日历：每天显示体重和三餐照片，点某一天看当天记录
 */
import { useMemo, useState } from "react";
import { useParams, useLocation } from "wouter";
import {
  ChevronLeft, ChevronRight, Scale, UtensilsCrossed, Flame,
  Loader2, Flag, Plus, CalendarDays, X,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";

const MEAL_LABEL: Record<string, string> = { breakfast: "早餐", lunch: "午餐", dinner: "晚餐", snack: "加餐" };
const MEAL_ORDER = ["breakfast", "lunch", "dinner", "snack"];

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function DietPlanDetail() {
  const { id, planId } = useParams<{ id: string; planId: string }>();
  const [, setLocation] = useLocation();
  const ledgerId = Number(id);
  const pid = Number(planId);
  const utils = trpc.useUtils();
  const today = ymd(new Date());

  const { data, isLoading } = trpc.diet.getPlanDetail.useQuery({ ledgerId, planId: pid });
  const endMutation = trpc.diet.endPlan.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.diet.getPlanDetail.invalidate({ ledgerId, planId: pid }),
        utils.diet.listPlans.invalidate({ ledgerId }),
      ]);
      toast.success("本期已结期");
    },
    onError: (e) => toast.error(e.message),
  });

  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selected, setSelected] = useState<string | null>(today);

  const plan = data?.plan;
  const weights = (data?.weights || []) as any[];
  const meals = (data?.meals || []) as any[];
  const calories = (data?.calories || []) as any[];

  // 按日期聚合
  const byDay = useMemo(() => {
    const map: Record<string, { weights: any[]; meals: any[]; calories: number }> = {};
    const get = (d: string) => (map[d] ||= { weights: [], meals: [], calories: 0 });
    weights.forEach((w) => get(w.recordDate).weights.push(w));
    meals.forEach((m) => get(m.recordDate).meals.push(m));
    calories.forEach((c) => (get(c.recordDate).calories += c.totalCalories));
    return map;
  }, [weights, meals, calories]);

  const startWeight = plan ? Number(plan.startWeight) : 0;
  const targetWeight = plan ? Number(plan.targetWeight) : 0;
  const lastWeightRec = weights.length ? weights[weights.length - 1] : null;
  const currentWeight = plan?.status === "completed" && plan.endWeight != null
    ? Number(plan.endWeight)
    : (lastWeightRec ? Number(lastWeightRec.weight) : startWeight);
  const needLose = Math.max(0, startWeight - targetWeight);
  const lost = Math.max(0, startWeight - currentWeight);
  const progress = needLose > 0 ? Math.min(100, Math.round((lost / needLose) * 100)) : 0;

  // 曲线：每天取最后一条体重
  const chartData = useMemo(() => {
    return Object.entries(byDay)
      .filter(([, v]) => v.weights.length > 0)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([d, v]) => ({ date: d.slice(5), weight: Number(v.weights[v.weights.length - 1].weight) }));
  }, [byDay]);

  // 日历格子
  const calendar = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const lead = first.getDay(); // 0=周日
    const cells: (string | null)[] = Array(lead).fill(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(ymd(new Date(month.getFullYear(), month.getMonth(), d)));
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [month]);

  const sel = selected ? byDay[selected] : undefined;
  const selWeight = sel?.weights[sel.weights.length - 1];

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F7FBF2] flex items-center justify-center text-gray-400">
        <Loader2 className="w-5 h-5 animate-spin mr-2" />加载中
      </div>
    );
  }
  if (!plan) {
    return (
      <div className="min-h-screen bg-[#F7FBF2] flex flex-col items-center justify-center text-gray-400 gap-3">
        <CalendarDays className="w-10 h-10 text-gray-300" />
        <span className="text-sm">没有找到这期减重计划</span>
        <button onClick={() => setLocation(`/ledger/${ledgerId}`)} className="text-[#5E9E25] text-sm">返回账本</button>
      </div>
    );
  }

  const planTitle = plan.title || `第 ${plan.planNo} 期减重计划`;
  const active = plan.status === "active";

  return (
    <div className="min-h-screen bg-[#F7FBF2] pb-24">
      {/* 顶部红色汇总 */}
      <div className="bg-gradient-to-r from-[#6BAE2E] to-[#8CC63F] text-white px-3 pt-3 pb-6">
        <div className="flex items-center">
          <button onClick={() => setLocation(`/ledger/${ledgerId}`)} className="p-1 -ml-1">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 text-center">
            <div className="text-base font-semibold">{planTitle}</div>
            <div className="text-xs opacity-80 mt-0.5">
              {String(plan.startDate).slice(0, 10)} 开始
              {active ? " · 进行中" : ` · ${String(plan.endDate || "").slice(0, 10)} 已结期`}
            </div>
          </div>
          <div className="w-6" />
        </div>

        <div className="mt-4 grid grid-cols-3 text-center">
          <div>
            <div className="text-xs opacity-80">起始体重</div>
            <div className="text-lg font-semibold mt-0.5">{startWeight}<span className="text-xs font-normal ml-0.5">斤</span></div>
          </div>
          <div>
            <div className="text-xs opacity-80">当前体重</div>
            <div className="text-2xl font-bold mt-0.5">{currentWeight}<span className="text-xs font-normal ml-0.5">斤</span></div>
          </div>
          <div>
            <div className="text-xs opacity-80">目标体重</div>
            <div className="text-lg font-semibold mt-0.5">{targetWeight}<span className="text-xs font-normal ml-0.5">斤</span></div>
          </div>
        </div>
        <div className="mt-4 h-2 rounded-full bg-white/30 overflow-hidden">
          <div className="h-full bg-white rounded-full transition-all" style={{ width: `${progress}%` }} />
        </div>
        <div className="flex justify-between text-xs opacity-90 mt-1.5">
          <span>已减 {lost.toFixed(1)} 斤</span>
          <span>{progress}%</span>
          <span>还差 {Math.max(0, needLose - lost).toFixed(1)} 斤</span>
        </div>
      </div>

      <div className="px-4 -mt-3 space-y-3">
        {/* 打卡入口 */}
        <div className="bg-white rounded-2xl shadow-sm p-2 grid grid-cols-3">
          <button
            onClick={() => setLocation(`/ledger/${ledgerId}/diet-checkin`)}
            className="py-2.5 flex flex-col items-center gap-1 active:scale-95 transition-transform"
          >
            <span className="w-10 h-10 rounded-full bg-[#F1F8E8] flex items-center justify-center">
              <Scale className="w-5 h-5 text-[#5E9E25]" />
            </span>
            <span className="text-xs text-gray-700">记录体重</span>
          </button>
          <button
            onClick={() => setLocation(`/ledger/${ledgerId}/diet-meal`)}
            className="py-2.5 flex flex-col items-center gap-1 active:scale-95 transition-transform"
          >
            <span className="w-10 h-10 rounded-full bg-[#F1F8E8] flex items-center justify-center">
              <UtensilsCrossed className="w-5 h-5 text-[#5E9E25]" />
            </span>
            <span className="text-xs text-gray-700">三餐打卡</span>
          </button>
          <button
            onClick={() => setLocation(`/ledger/${ledgerId}/diet-add?type=calorie`)}
            className="py-2.5 flex flex-col items-center gap-1 active:scale-95 transition-transform"
          >
            <span className="w-10 h-10 rounded-full bg-[#F1F8E8] flex items-center justify-center">
              <Flame className="w-5 h-5 text-[#5E9E25]" />
            </span>
            <span className="text-xs text-gray-700">记录消耗</span>
          </button>
        </div>

        {/* 体重曲线 */}
        <div className="bg-white rounded-2xl shadow-sm p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold text-gray-800">体重走势</span>
            <span className="text-xs text-gray-400">共打卡 {Object.keys(byDay).filter((d) => byDay[d].weights.length).length} 天</span>
          </div>
          {chartData.length > 1 ? (
            <ResponsiveContainer width="100%" height={170}>
              <LineChart data={chartData} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#9ca3af" }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 10, fill: "#9ca3af" }} axisLine={false} tickLine={false}
                  domain={[Math.min(targetWeight, ...chartData.map((c) => c.weight)) - 2, Math.max(startWeight, ...chartData.map((c) => c.weight)) + 1]}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{ fontSize: 12, borderRadius: 8 }}
                  formatter={(v: any) => [`${v} 斤`, "体重"]}
                />
                <ReferenceLine y={targetWeight} stroke="#A5D07A" strokeDasharray="4 4" label={{ value: "目标", fontSize: 10, fill: "#5E9E25", position: "insideBottomRight" }} />
                <Line type="monotone" dataKey="weight" stroke="#5E9E25" strokeWidth={2} dot={{ r: 2.5, fill: "#5E9E25" }} activeDot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-28 flex items-center justify-center text-xs text-gray-400">
              坚持记录几天后，这里会显示你的体重曲线
            </div>
          )}
        </div>

        {/* 日历 */}
        <div className="bg-white rounded-2xl shadow-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <button
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
              className="p-1.5 rounded-lg hover:bg-gray-100"
            >
              <ChevronLeft className="w-4 h-4 text-gray-500" />
            </button>
            <span className="text-sm font-semibold text-gray-800">
              {month.getFullYear()} 年 {month.getMonth() + 1} 月
            </span>
            <button
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
              className="p-1.5 rounded-lg hover:bg-gray-100"
            >
              <ChevronRight className="w-4 h-4 text-gray-500" />
            </button>
          </div>
          <div className="grid grid-cols-7 text-center text-[11px] text-gray-400 mb-1">
            {["日", "一", "二", "三", "四", "五", "六"].map((w) => <div key={w}>{w}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {calendar.map((d, i) => {
              if (!d) return <div key={i} />;
              const rec = byDay[d];
              const w = rec?.weights[rec.weights.length - 1];
              const day = Number(d.slice(8));
              const isToday = d === today;
              const isSel = d === selected;
              const mealsOfDay = rec?.meals || [];
              return (
                <button
                  key={d}
                  onClick={() => setSelected(isSel ? null : d)}
                  className={`h-[58px] rounded-xl flex flex-col items-center pt-1 transition-colors ${
                    isSel ? "bg-[#5E9E25] text-white" : isToday ? "bg-[#F1F8E8]" : (rec ? "bg-gray-50" : "")
                  }`}
                >
                  <span className={`text-[11px] leading-none ${isSel ? "text-white" : "text-gray-500"}`}>{day}</span>
                  {w ? (
                    <span className={`text-[11px] font-semibold mt-1 ${isSel ? "text-white" : "text-gray-800"}`}>
                      {Number(w.weight).toFixed(1)}
                    </span>
                  ) : (
                    <span className="text-[10px] text-gray-300 mt-1">-</span>
                  )}
                  <span className="flex gap-0.5 mt-1">
                    {MEAL_ORDER.slice(0, 3).map((t) => (
                      <span
                        key={t}
                        className={`w-1 h-1 rounded-full ${
                          mealsOfDay.some((m: any) => m.mealType === t)
                            ? (isSel ? "bg-white" : "bg-[#7AB843]")
                            : (isSel ? "bg-white/30" : "bg-gray-200")
                        }`}
                      />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-3 mt-2.5 text-[11px] text-gray-400">
            <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-[#7AB843]" />早</span>
            <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-[#7AB843]" />午</span>
            <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-[#7AB843]" />晚</span>
            <span className="ml-auto">格子里的小点表示当天三餐打卡</span>
          </div>
        </div>

        {/* 当天记录 */}
        <div className="bg-white rounded-2xl shadow-sm p-4">
          {!selected ? (
            <div className="text-center text-xs text-gray-400 py-4">点日历上的某一天，查看当天的体重和三餐</div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-semibold text-gray-800">
                  {selected.slice(5).replace("-", " 月 ")} 日{selected === today ? "（今天）" : ""}
                </span>
                <button onClick={() => setSelected(null)} className="p-1 text-gray-400">
                  <X className="w-4 h-4" />
                </button>
              </div>
              {!sel ? (
                <div className="py-4 text-center">
                  <p className="text-xs text-gray-400">这天还没有记录</p>
                  <div className="mt-3 flex justify-center gap-2">
                    <button onClick={() => setLocation(`/ledger/${ledgerId}/diet-checkin`)} className="px-3 h-8 rounded-full bg-[#5E9E25] text-white text-xs">记体重</button>
                    <button onClick={() => setLocation(`/ledger/${ledgerId}/diet-meal`)} className="px-3 h-8 rounded-full border border-[#A5D07A] text-[#5E9E25] text-xs">拍三餐</button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1.5 text-gray-500">
                      <Scale className="w-3.5 h-3.5 text-[#5E9E25]" />体重
                    </span>
                    <span className="font-semibold text-gray-800">
                      {selWeight ? `${Number(selWeight.weight).toFixed(1)} 斤` : "未记录"}
                    </span>
                  </div>
                  {sel.calories > 0 && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-1.5 text-gray-500">
                        <Flame className="w-3.5 h-3.5 text-[#5E9E25]" />消耗
                      </span>
                      <span className="font-semibold text-gray-800">{Math.round(sel.calories)} kcal</span>
                    </div>
                  )}
                  {sel.meals.length > 0 && (
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {MEAL_ORDER.map((t) => {
                        const m = sel.meals.find((x: any) => x.mealType === t);
                        return (
                          <div key={t}>
                            <div className="text-[11px] text-gray-400 mb-1">{MEAL_LABEL[t]}</div>
                            {m ? (
                              <div className="rounded-xl overflow-hidden bg-gray-100 aspect-square">
                                <img src={m.imageUrl} alt={MEAL_LABEL[t]} loading="lazy" className="w-full h-full object-cover" />
                                <div className="hidden">{m.aiAnalysis?.totalCalories ? `${m.aiAnalysis.totalCalories}kcal` : ""}</div>
                              </div>
                            ) : (
                              <div className="rounded-xl bg-gray-50 aspect-square flex items-center justify-center text-gray-300">
                                <Plus className="w-4 h-4" />
                              </div>
                            )}
                            {m?.aiAnalysis?.totalCalories ? (
                              <div className="text-[11px] text-[#5E9E25] mt-1 text-center">约 {m.aiAnalysis.totalCalories} kcal</div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* 结束本期 */}
        {active && (
          <button
            onClick={() => {
              if (confirm("结束本期后，可以开始新一期减重计划。记录不会删除。")) {
                endMutation.mutate({ ledgerId, planId: pid });
              }
            }}
            disabled={endMutation.isPending}
            className="w-full h-11 rounded-2xl bg-white text-gray-500 text-sm shadow-sm flex items-center justify-center gap-2"
          >
            <Flag className="w-4 h-4" />
            {endMutation.isPending ? "处理中…" : "结束本期减重计划"}
          </button>
        )}
      </div>
    </div>
  );
}
