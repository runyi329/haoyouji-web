/**
 * PK 隐私设置
 * - 选择是否公开参与 PK
 * - 公开时：名字显示方式（全名 / 隐去一部分 / 匿名）、数据显示（完成度 / 实际斤数）、头像是否显示
 * - 右侧/下方实时预览：别人在排行榜里看到我的样子
 */
import { useEffect, useState } from "react";
import { useParams } from "wouter";
import { ChevronLeft, Eye, EyeOff, Loader2, Check } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

type NameMode = "full" | "partial" | "anonymous";
type DataMode = "percent" | "actual";

function maskName(name: string, mode: NameMode) {
  const n = (name || "").trim();
  if (mode === "full") return n;
  if (mode === "anonymous" || !n) return "匿名选手";
  if (/^[\u4e00-\u9fa5]+$/.test(n)) {
    if (n.length === 1) return n;
    if (n.length === 2) return n[0] + "*";
    return n[0] + "*".repeat(n.length - 2) + n[n.length - 1];
  }
  if (n.length <= 2) return n[0] + "*";
  return n.slice(0, 2) + "***";
}

function Segmented<T extends string>({ value, onChange, options, disabled }: {
  value: T; onChange: (v: T) => void; options: { v: T; label: string }[]; disabled?: boolean;
}) {
  return (
    <div className={`mt-2 h-10 rounded-xl bg-gray-100 p-1 grid ${disabled ? "opacity-40" : ""}`} style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          disabled={disabled}
          onClick={() => onChange(o.v)}
          className={`rounded-lg text-[13px] transition-colors ${value === o.v ? "bg-white text-[#5E9E25] font-medium shadow-sm" : "text-gray-500"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Switch({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`w-12 h-7 rounded-full p-0.5 transition-colors flex-shrink-0 ${on ? "bg-[#5E9E25]" : "bg-gray-200"}`}
    >
      <span className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} />
    </button>
  );
}

export default function DietPkSettings() {
  const { id } = useParams<{ id: string }>();
  const ledgerId = Number(id);
  const utils = trpc.useUtils();
  const { data: me } = trpc.auth.me.useQuery();
  const { data: settings, isLoading } = trpc.diet.getPkSettings.useQuery({ ledgerId });
  const { data: board = [] } = trpc.diet.getLeaderboard.useQuery({ ledgerId });

  const [enabled, setEnabled] = useState(true);
  const [nameMode, setNameMode] = useState<NameMode>("partial");
  const [dataMode, setDataMode] = useState<DataMode>("percent");
  const [avatarVisible, setAvatarVisible] = useState(true);

  useEffect(() => {
    if (settings) {
      setEnabled(settings.enabled);
      setNameMode(settings.nameMode);
      setDataMode(settings.dataMode);
      setAvatarVisible(settings.avatarVisible);
    }
  }, [settings]);

  const saveMutation = trpc.diet.savePkSettings.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.diet.getPkSettings.invalidate({ ledgerId }),
        utils.diet.getLeaderboard.invalidate({ ledgerId }),
      ]);
      toast.success("PK 设置已保存");
    },
    onError: (e) => toast.error(e.message || "保存失败"),
  });

  const myName = (me as any)?.name || (me as any)?.username || "我";
  const mine = (board as any[]).find((b) => Number(b.userId) === Number((me as any)?.id));
  const myPct = mine?.pct ?? 28;
  const myLost = mine?.lost ?? 3.4;

  const previewName = enabled ? maskName(myName, nameMode) : maskName(myName, nameMode);
  const previewData = dataMode === "percent" ? `${myPct}%` : `已减 ${myLost} 斤`;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F7FBF2] flex items-center justify-center text-gray-400">
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7FBF2] pb-28">
      <div className="bg-gradient-to-r from-[#6BAE2E] to-[#8CC63F] text-white px-3 py-3 flex items-center sticky top-0 z-10">
        <button onClick={() => history.back()} className="p-1 -ml-1">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="flex-1 text-center text-base font-semibold pr-6">PK 隐私设置</h1>
      </div>

      <div className="px-4 pt-4 space-y-3">
        {/* 实时预览 */}
        <section className="bg-white rounded-2xl shadow-sm p-4">
          <div className="flex items-center gap-2 mb-3">
            <Eye className="w-4 h-4 text-[#5E9E25]" />
            <span className="text-sm font-semibold text-gray-800">别人看到你的样子</span>
          </div>

          <div className="rounded-2xl bg-[#F7FBF2] border border-[#E6F2D8] overflow-hidden">
            <div className="flex items-center justify-between px-3 py-2 text-[11px] text-gray-400 border-b border-[#E6F2D8]">
              <span>PK 排行榜预览</span>
              <span>{enabled ? "公开参与" : "不公开参与"}</span>
            </div>
            {enabled ? (
              <div className="px-3 py-2.5 space-y-2">
                {/* 我的位置：用示例名单，突出自己 */}
                {[
                  { rank: 1, name: "王**芳", pct: 64, lost: 8.2 },
                  { rank: 2, name: previewName, pct: myPct, lost: myLost, me: true },
                  { rank: 3, name: "李*", pct: 15, lost: 2.0 },
                ]
                  .sort((a, b) => b.pct - a.pct)
                  .map((r, i) => (
                    <div
                      key={r.name + i}
                      className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 ${r.me ? "bg-white shadow-sm ring-1 ring-[#CDE6B0]" : ""}`}
                    >
                      <span className={`w-6 text-center text-xs font-bold ${i === 1 ? "text-[#5E9E25]" : "text-gray-400"}`}>{i + 1}</span>
                      <span className="w-8 h-8 rounded-full bg-[#E6F2D8] flex items-center justify-center overflow-hidden flex-shrink-0">
                        {avatarVisible || !r.me ? (
                          r.me && (me as any)?.avatar ? (
                            <img src={(me as any).avatar} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-xs text-[#7AB843]">{r.name.slice(0, 1)}</span>
                          )
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 text-[#A5D07A]" />
                        )}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className={`text-sm truncate ${r.me ? "text-[#5E9E25] font-medium" : "text-gray-800"}`}>
                          {r.name}
                          {r.me && <span className="text-[10px] ml-1 text-gray-400">（你）</span>}
                        </div>
                        <div className="mt-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div className="h-full bg-[#7AB843] rounded-full" style={{ width: `${r.pct}%` }} />
                        </div>
                      </div>
                      <span className="text-sm font-semibold text-gray-800 flex-shrink-0">
                        {dataMode === "percent" ? `${r.pct}%` : r.me ? `已减 ${myLost} 斤` : `已减 ${r.lost} 斤`}
                      </span>
                    </div>
                  ))}
              </div>
            ) : (
              <div className="px-3 py-5 text-center">
                <EyeOff className="w-6 h-6 text-[#CDE6B0] mx-auto" />
                <p className="text-xs text-gray-500 mt-1.5">你不会出现在排行榜里，别人看不到你的任何数据</p>
              </div>
            )}
          </div>
          <p className="text-[11px] text-gray-400 mt-2">
            {enabled
              ? dataMode === "percent"
                ? "只显示完成度百分比，别人不知道你减了几斤、现在多重"
                : "显示已减的斤数，但不显示当前体重和起始体重"
              : "随时可以重新打开公开参与"}
          </p>
        </section>

        {/* 公开参与开关 */}
        <section className="bg-white rounded-2xl shadow-sm p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-gray-800">公开参与 PK</div>
              <div className="text-xs text-gray-400 mt-0.5">{enabled ? "已出现在排行榜" : "不在排行榜中显示"}</div>
            </div>
            <Switch on={enabled} onChange={setEnabled} />
          </div>
        </section>

        {/* 细则 */}
        <section className="bg-white rounded-2xl shadow-sm p-4 space-y-4">
          <div className="text-sm font-semibold text-gray-800">展示细则</div>
          <div>
            <span className="text-[13px] text-gray-600">名字显示</span>
            <Segmented<NameMode>
              value={nameMode}
              onChange={setNameMode}
              disabled={!enabled}
              options={[
                { v: "full", label: "显示全名" },
                { v: "partial", label: "隐去一部分" },
                { v: "anonymous", label: "完全匿名" },
              ]}
            />
          </div>
          <div>
            <span className="text-[13px] text-gray-600">数据显示</span>
            <Segmented<DataMode>
              value={dataMode}
              onChange={setDataMode}
              disabled={!enabled}
              options={[
                { v: "percent", label: "完成度百分比" },
                { v: "actual", label: "实际减重斤数" },
              ]}
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[13px] text-gray-600">显示我的头像</span>
            <Switch on={avatarVisible} onChange={setAvatarVisible} disabled={!enabled} />
          </div>
        </section>
      </div>

      <div className="fixed bottom-0 inset-x-0 p-4 bg-gradient-to-t from-[#F7FBF2] via-[#F7FBF2] to-transparent">
        <button
          onClick={() => saveMutation.mutate({ ledgerId, enabled, nameMode, dataMode, avatarVisible })}
          disabled={saveMutation.isPending}
          className="w-full h-12 rounded-2xl bg-[#5E9E25] text-white font-medium text-base disabled:opacity-60 flex items-center justify-center gap-2"
        >
          {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          保存设置
        </button>
      </div>
    </div>
  );
}
