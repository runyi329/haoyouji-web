/**
 * 新建减重计划（建档）
 * 必填：当前体重、想减几斤、身高、年龄
 * 选填：性别、体脂率、三围、计划名称、备注
 */
import { useMemo, useState } from "react";
import { useParams, useLocation } from "wouter";
import { ChevronLeft, Scale, Target, Ruler, CalendarDays, Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function NumField({ label, unit, value, onChange, placeholder, required }: {
  label: string; unit?: string; value: string; onChange: (v: string) => void; placeholder?: string; required?: boolean;
}) {
  return (
    <label className="block">
      <span className="text-sm text-gray-600">
        {label}
        {required && <span className="text-[#5E9E25] ml-0.5">*</span>}
      </span>
      <div className="mt-1.5 flex items-center rounded-xl border border-gray-200 bg-white px-3 h-11 focus-within:border-[#7AB843]">
        <input
          inputMode="decimal"
          className="flex-1 min-w-0 bg-transparent outline-none text-base text-gray-800 placeholder:text-gray-300"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ""))}
        />
        {unit && <span className="text-sm text-gray-400 ml-2">{unit}</span>}
      </div>
    </label>
  );
}

export default function DietPlanNew() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const ledgerId = Number(id);
  const utils = trpc.useUtils();

  const [startWeight, setStartWeight] = useState("");
  const [goalLoss, setGoalLoss] = useState("");
  const [height, setHeight] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState<"female" | "male">("female");
  const [bodyFat, setBodyFat] = useState("");
  const [chest, setChest] = useState("");
  const [waist, setWaist] = useState("");
  const [hip, setHip] = useState("");
  const [startDate, setStartDate] = useState(todayStr());
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");

  const createMutation = trpc.diet.createPlan.useMutation({
    onSuccess: async (res) => {
      await utils.diet.listPlans.invalidate({ ledgerId });
      toast.success(`第 ${res.planNo} 期减重计划已建立`);
      setLocation(`/ledger/${ledgerId}/diet-plan/${res.id}`);
    },
    onError: (e) => toast.error(e.message || "保存失败"),
  });

  const target = useMemo(() => {
    const w = Number(startWeight), g = Number(goalLoss);
    if (w > 0 && g > 0 && g < w) return (w - g).toFixed(1);
    return null;
  }, [startWeight, goalLoss]);

  const bmi = useMemo(() => {
    const w = Number(startWeight), h = Number(height);
    if (w > 0 && h >= 100) {
      const v = (w / 2) / ((h / 100) ** 2);
      return v.toFixed(1);
    }
    return null;
  }, [startWeight, height]);

  const submit = () => {
    const w = Number(startWeight), g = Number(goalLoss), h = Number(height), a = Number(age);
    if (!(w > 0)) return toast.error("请填写当前体重");
    if (!(g > 0)) return toast.error("请填写想减几斤");
    if (g >= w) return toast.error("想减的体重不能大于等于当前体重");
    if (!(h >= 100 && h <= 250)) return toast.error("请填写正确身高（厘米）");
    if (!(a >= 5 && a <= 120)) return toast.error("请填写年龄");
    createMutation.mutate({
      ledgerId,
      startWeight: w,
      goalLoss: g,
      height: h,
      age: Math.round(a),
      startDate,
      title: title.trim() || undefined,
      gender,
      bodyFat: Number(bodyFat) > 0 ? Number(bodyFat) : undefined,
      chest: Number(chest) > 0 ? Number(chest) : undefined,
      waist: Number(waist) > 0 ? Number(waist) : undefined,
      hip: Number(hip) > 0 ? Number(hip) : undefined,
      note: note.trim() || undefined,
    });
  };

  return (
    <div className="min-h-screen bg-[#F7FBF2] pb-28">
      <div className="bg-gradient-to-r from-[#6BAE2E] to-[#8CC63F] text-white px-3 py-3 flex items-center sticky top-0 z-10">
        <button onClick={() => history.back()} className="p-1 -ml-1">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="flex-1 text-center text-base font-semibold pr-6">添加减重计划</h1>
      </div>

      <div className="px-4 pt-4 space-y-3">
        {/* 必填 */}
        <section className="bg-white rounded-2xl p-4 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <Scale className="w-4 h-4 text-[#5E9E25]" />
            <h2 className="text-sm font-semibold text-gray-800">基本信息</h2>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="当前体重" unit="斤" required value={startWeight} onChange={setStartWeight} placeholder="如 130" />
            <NumField label="想减几斤" unit="斤" required value={goalLoss} onChange={setGoalLoss} placeholder="如 20" />
            <NumField label="身高" unit="cm" required value={height} onChange={setHeight} placeholder="如 165" />
            <NumField label="年龄" unit="岁" required value={age} onChange={setAge} placeholder="如 32" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm text-gray-600">性别</span>
              <div className="mt-1.5 h-11 rounded-xl bg-gray-100 p-1 grid grid-cols-2">
                {(["female", "male"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGender(g)}
                    className={`rounded-lg text-sm transition-colors ${gender === g ? "bg-white text-[#5E9E25] font-medium shadow-sm" : "text-gray-500"}`}
                  >
                    {g === "female" ? "女" : "男"}
                  </button>
                ))}
              </div>
            </label>
            <label className="block">
              <span className="text-sm text-gray-600">开始日期</span>
              <div className="mt-1.5 h-11 flex items-center rounded-xl border border-gray-200 px-3">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="flex-1 min-w-0 bg-transparent outline-none text-sm text-gray-800"
                />
              </div>
            </label>
          </div>
          {(target || bmi) && (
            <div className="mt-3 flex gap-2 text-xs">
              {target && (
                <span className="px-2.5 py-1 rounded-full bg-[#F1F8E8] text-[#4C8419]">目标体重 {target} 斤</span>
              )}
              {bmi && (
                <span className="px-2.5 py-1 rounded-full bg-[#F1F8E8] text-[#4C8419]">当前 BMI {bmi}</span>
              )}
            </div>
          )}
        </section>

        {/* 选填 */}
        <section className="bg-white rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Ruler className="w-4 h-4 text-[#5E9E25]" />
              <h2 className="text-sm font-semibold text-gray-800">身体数据</h2>
            </div>
            <span className="text-xs text-gray-400">选填</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="体脂率" unit="%" value={bodyFat} onChange={setBodyFat} placeholder="如 28.5" />
            <NumField label="胸围" unit="cm" value={chest} onChange={setChest} placeholder="" />
            <NumField label="腰围" unit="cm" value={waist} onChange={setWaist} placeholder="" />
            <NumField label="臀围" unit="cm" value={hip} onChange={setHip} placeholder="" />
          </div>
        </section>

        <section className="bg-white rounded-2xl p-4 shadow-sm space-y-3">
          <label className="block">
            <span className="text-sm text-gray-600">计划名称（选填）</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="不填则默认为“第 N 期减重计划”"
              maxLength={60}
              className="mt-1.5 w-full h-11 rounded-xl border border-gray-200 px-3 text-sm outline-none focus:border-[#7AB843]"
            />
          </label>
          <label className="block">
            <span className="text-sm text-gray-600">备注（选填）</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="比如减肥原因、想穿的尺码…"
              maxLength={255}
              rows={2}
              className="mt-1.5 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#7AB843] resize-none"
            />
          </label>
        </section>
      </div>

      <div className="fixed bottom-0 inset-x-0 p-4 bg-gradient-to-t from-[#F7FBF2] via-[#F7FBF2] to-transparent">
        <button
          onClick={submit}
          disabled={createMutation.isPending}
          className="w-full h-12 rounded-2xl bg-[#5E9E25] text-white font-medium text-base active:scale-[0.99] disabled:opacity-60 flex items-center justify-center gap-2"
        >
          {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Target className="w-4 h-4" />}
          开始本期减重
        </button>
      </div>
    </div>
  );
}
