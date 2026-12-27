/**
 * 减肥成就墙 + 积分明细
 */
import { useState } from "react";
import { useParams } from "wouter";
import {
  ChevronLeft, Lock, Trophy, Sprout, Flame, Shield, Medal,
  CalendarCheck, Scale, Crown, Star, Loader2,
} from "lucide-react";
import { trpc } from "@/lib/trpc";

const ACH_ICON: Record<string, any> = {
  sprout: Sprout, flame: Flame, shield: Shield, trophy: Trophy, medal: Medal,
  "calendar-check": CalendarCheck, scale: Scale, crown: Crown,
};

const SOURCE_TAG: Record<string, string> = {
  weight: "体重", meal: "三餐", calorie: "消耗", full: "满卡",
  streak: "连续打卡", milestone: "里程碑", pk_weekly: "PK",
};

export default function DietAchievements() {
  const { id } = useParams<{ id: string }>();
  const ledgerId = Number(id);
  const [tab, setTab] = useState<"ach" | "log">("ach");

  const { data: daily, isLoading } = trpc.diet.getDailyState.useQuery({ ledgerId });
  const { data: logs = [] } = trpc.diet.getPointsLog.useQuery({ ledgerId });

  const ach = (daily?.achievements as any[]) || [];
  const unlocked = ach.filter((a) => a.unlocked).length;

  return (
    <div className="min-h-screen bg-[#F7FBF2] pb-16">
      <div className="bg-gradient-to-r from-[#6BAE2E] to-[#8CC63F] text-white px-3 pt-3 pb-8">
        <div className="flex items-center">
          <button onClick={() => history.back()} className="p-1 -ml-1">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="flex-1 text-center text-base font-semibold pr-6">我的成就</h1>
        </div>
        <div className="mt-3 grid grid-cols-3 text-center">
          <div>
            <div className="text-2xl font-bold">{daily?.total ?? "--"}</div>
            <div className="text-xs opacity-80 mt-0.5">总积分</div>
          </div>
          <div>
            <div className="text-2xl font-bold">{unlocked}<span className="text-sm font-normal opacity-80">/{ach.length}</span></div>
            <div className="text-xs opacity-80 mt-0.5">已解锁成就</div>
          </div>
          <div>
            <div className="text-2xl font-bold">{daily?.streak ?? "--"}</div>
            <div className="text-xs opacity-80 mt-0.5">连续打卡（天）</div>
          </div>
        </div>
      </div>

      <div className="px-4 -mt-4">
        <div className="bg-white rounded-2xl shadow-sm p-1 grid grid-cols-2 mb-3">
          {([["ach", "成就墙"], ["log", "积分明细"]] as const).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`h-9 rounded-xl text-sm transition-colors ${tab === k ? "bg-[#F1F8E8] text-[#5E9E25] font-medium" : "text-gray-500"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="py-16 flex justify-center text-gray-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
        ) : tab === "ach" ? (
          <div className="grid grid-cols-2 gap-3">
            {ach.map((a) => {
              const Icon = ACH_ICON[a.icon] || Trophy;
              const pct = a.target > 0 ? Math.min(100, Math.round((a.progress / a.target) * 100)) : 0;
              return (
                <div key={a.key} className={`bg-white rounded-2xl shadow-sm p-3.5 ${a.unlocked ? "" : "opacity-80"}`}>
                  <div className="flex items-center gap-2.5">
                    <span className={`w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 ${a.unlocked ? "bg-[#6BAE2E] text-white" : "bg-gray-100 text-gray-300"}`}>
                      {a.unlocked ? <Icon className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
                    </span>
                    <div className="min-w-0">
                      <div className={`text-sm font-semibold truncate ${a.unlocked ? "text-gray-800" : "text-gray-500"}`}>{a.name}</div>
                      <div className="text-[11px] text-gray-400 truncate">{a.desc}</div>
                    </div>
                  </div>
                  {!a.unlocked && (
                    <div className="mt-2.5">
                      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full bg-[#A5D07A] rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="text-[10px] text-gray-400 mt-1">{a.progress}/{a.target}</div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white rounded-2xl shadow-sm divide-y divide-gray-100">
            {(logs as any[]).length === 0 ? (
              <div className="py-10 text-center text-xs text-gray-400">还没有积分记录，去打卡赚分吧</div>
            ) : (
              (logs as any[]).map((l, i) => (
                <div key={i} className="px-4 py-3 flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-[#F1F8E8] flex items-center justify-center flex-shrink-0">
                    <Star className="w-4 h-4 text-[#6BAE2E]" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-gray-800 truncate">{l.label}</div>
                    <div className="text-[11px] text-gray-400">
                      {String(l.recordDate).slice(0, 10)} · {SOURCE_TAG[l.source] || "奖励"}
                    </div>
                  </div>
                  <span className="text-sm font-semibold text-[#5E9E25]">+{l.points}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
