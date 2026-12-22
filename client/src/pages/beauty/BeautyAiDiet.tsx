/**
 * 奢贝美容院 - AI 减肥
 * 路径: /beauty/ai-diet
 * 接入天API BFR体脂率接口：https://apis.tianapi.com/bfrsum/index
 */
import { useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Activity,
  Brain,
  Check,
  Dumbbell,
  HeartPulse,
  Loader2,
  Percent,
  Ruler,
  Salad,
  Scale,
  Target,
} from "lucide-react";
import {
  BEAUTY_UI,
  BeautyPrimaryButton,
  BeautySection,
  BeautyShopTopBar,
} from "./beauty-shop-ui";

const TIANAPI_KEY = "3878a89bed4728b65cc7d8dc0a644c07";

interface FormData {
  gender: "female" | "male";
  age: string;
  height: string;
  weight: string;
  targetWeight: string;
  activityLevel: "sedentary" | "light" | "moderate" | "active";
  goal: "lose" | "maintain" | "tone";
}

interface BfrResult {
  bfr: string; // 体脂率，如 "17%"
  normbfr: string; // 正常体脂率范围，如 "14%-20%"
  idealweight: number; // 理想体重 kg
  normweight: string; // 正常体重范围，如 "54~66"
  healthy?: string; // 健康等级，如 "风险较低"
  tip?: string; // 建议文字
}

interface DietPlan {
  bmi: number;
  bmiStatus: string;
  bmr: number;
  tdee: number;
  targetCalories: number;
  weightDiff: number;
  weeklyPlan: string[];
  dietTips: string[];
  exerciseTips: string[];
  beautyTips: string[];
  bfrResult: BfrResult | null;
  bfrError: string | null;
}

function calcLocalPlan(
  form: FormData,
  bfrResult: BfrResult | null,
  bfrError: string | null
): DietPlan {
  const h = parseFloat(form.height) / 100;
  const w = parseFloat(form.weight);
  const tw = parseFloat(form.targetWeight);
  const age = parseInt(form.age);
  const bmi = w / (h * h);

  let bmiStatus = "正常";
  if (bmi < 18.5) bmiStatus = "偏瘦";
  else if (bmi < 24) bmiStatus = "正常";
  else if (bmi < 28) bmiStatus = "偏重";
  else bmiStatus = "肥胖";

  // Harris-Benedict 公式
  const bmr =
    form.gender === "female"
      ? 655 + 9.6 * w + 1.8 * parseFloat(form.height) - 4.7 * age
      : 66 + 13.7 * w + 5 * parseFloat(form.height) - 6.8 * age;

  const activityMap = {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    active: 1.725,
  };
  const tdee = bmr * activityMap[form.activityLevel];

  let targetCalories = tdee;
  if (form.goal === "lose") targetCalories = tdee - 500;
  else if (form.goal === "tone") targetCalories = tdee - 200;

  const weightDiff = tw - w;

  const weeklyPlan = [
    `每日摄入热量目标：${Math.round(targetCalories)} 千卡`,
    `蛋白质：${Math.round(w * 1.6)}g（占总热量约 ${Math.round(((w * 1.6 * 4) / targetCalories) * 100)}%）`,
    `碳水化合物：${Math.round((targetCalories * 0.4) / 4)}g（占总热量约 40%）`,
    `健康脂肪：${Math.round((targetCalories * 0.25) / 9)}g（占总热量约 25%）`,
    `每日饮水量：${Math.round(w * 35)}ml（约 ${Math.round((w * 35) / 250)} 杯水）`,
  ];

  const dietTips =
    form.goal === "lose"
      ? [
          "早餐吃好：燕麦 + 鸡蛋 + 低脂牛奶，提供持久饱腹感",
          "午餐吃饱：优质蛋白（鸡胸肉/鱼）+ 大量蔬菜 + 适量主食",
          "晚餐吃少：以蔬菜和蛋白质为主，减少碳水摄入",
          "避免精制糖、油炸食品、含糖饮料",
          "两餐之间可以吃少量坚果或水果作为加餐",
        ]
      : [
          "均衡饮食：每餐保证蛋白质、蔬菜、优质碳水的搭配",
          "多吃深色蔬菜：富含抗氧化物，有助于皮肤健康",
          "选择优质蛋白：鱼、虾、鸡胸肉、豆腐、鸡蛋",
          "适量摄入健康脂肪：橄榄油、牛油果、坚果",
          "规律进餐，避免暴饮暴食",
        ];

  const exerciseTips =
    form.activityLevel === "sedentary"
      ? [
          "从每天 20 分钟快走开始，逐步增加运动量",
          "每周至少 3 次有氧运动（快走、游泳、骑车）",
          "加入简单的居家力量训练：深蹲、平板支撑",
          "减少久坐，每小时起身活动 5 分钟",
        ]
      : [
          "每周 4-5 次有氧运动，每次 45-60 分钟",
          "结合力量训练：增加肌肉量，提高基础代谢",
          "尝试 HIIT 间歇训练，燃脂效果更佳",
          "运动后注意拉伸，预防肌肉酸痛",
        ];

  const beautyTips = [
    "配合奢贝美容院的塑形护理，内外兼修效果更佳",
    "充足睡眠（7-8小时）有助于减少压力激素，促进脂肪分解",
    "定期做淋巴排毒按摩，改善水肿问题",
    "保持好心情，压力过大会导致皮质醇升高，阻碍减重",
  ];

  return {
    bmi,
    bmiStatus,
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    targetCalories: Math.round(targetCalories),
    weightDiff,
    weeklyPlan,
    dietTips,
    exerciseTips,
    beautyTips,
    bfrResult,
    bfrError,
  };
}

export default function BeautyAiDiet() {
  const [, navigate] = useLocation();
  const [form, setForm] = useState<FormData>({
    gender: "female",
    age: "",
    height: "",
    weight: "",
    targetWeight: "",
    activityLevel: "light",
    goal: "lose",
  });
  const [plan, setPlan] = useState<DietPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Partial<FormData>>({});

  const validate = () => {
    const e: Partial<FormData> = {};
    if (!form.age || parseInt(form.age) < 10 || parseInt(form.age) > 100)
      e.age = "请输入有效年龄（10-100）";
    if (
      !form.height ||
      parseFloat(form.height) < 100 ||
      parseFloat(form.height) > 250
    )
      e.height = "请输入有效身高（100-250cm）";
    if (
      !form.weight ||
      parseFloat(form.weight) < 30 ||
      parseFloat(form.weight) > 300
    )
      e.weight = "请输入有效体重（30-300kg）";
    if (
      !form.targetWeight ||
      parseFloat(form.targetWeight) < 30 ||
      parseFloat(form.targetWeight) > 300
    )
      e.targetWeight = "请输入有效目标体重";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setLoading(true);

    // 调用天API BFR体脂率接口
    // sex: 1=男, 2=女
    const sex = form.gender === "male" ? 1 : 2;
    let bfrResult: BfrResult | null = null;
    let bfrError: string | null = null;

    try {
      const url = `https://apis.tianapi.com/bfrsum/index?key=${TIANAPI_KEY}&age=${form.age}&height=${form.height}&weight=${form.weight}&sex=${sex}`;
      const resp = await fetch(url);
      const data = await resp.json();
      if (data.code === 200 && data.result) {
        bfrResult = data.result as BfrResult;
      } else {
        bfrError = data.msg || "接口返回异常";
      }
    } catch (err) {
      bfrError = "网络请求失败，已使用本地计算";
    }

    setPlan(calcLocalPlan(form, bfrResult, bfrError));
    setLoading(false);
  };

  return (
    <div
      className="min-h-screen pb-10"
      style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}
    >
      <BeautyShopTopBar
        title="数字分身"
        subtitle="AI BEAUTY"
        onBack={() => navigate("/beauty")}
        right={<Brain className="mr-2 h-4 w-4" strokeWidth={1.4} />}
      />

      <div className="mx-auto max-w-lg space-y-3 px-3 pt-3">
        <section
          className="space-y-4 border p-4"
          style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}
        >
          <h2 className="flex items-center gap-2 text-[13px] font-semibold">
            <Scale className="h-4 w-4" strokeWidth={1.4} /> 填写你的基本信息
          </h2>

          <div>
            <label
              className="mb-1.5 block text-[11px]"
              style={{ color: BEAUTY_UI.sub }}
            >
              性别
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["female", "male"] as const).map(g => {
                const selected = form.gender === g;
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setForm(f => ({ ...f, gender: g }))}
                    className="h-10 border text-[13px] font-medium"
                    style={{
                      background: selected ? BEAUTY_UI.ink : BEAUTY_UI.surface,
                      color: selected ? BEAUTY_UI.surface : BEAUTY_UI.sub,
                      borderColor: selected ? BEAUTY_UI.ink : BEAUTY_UI.line,
                    }}
                  >
                    {g === "female" ? "女" : "男"}
                  </button>
                );
              })}
            </div>
          </div>

          {[
            {
              key: "age",
              label: "年龄",
              unit: "岁",
              icon: <Activity className="h-3.5 w-3.5" strokeWidth={1.4} />,
            },
            {
              key: "height",
              label: "身高",
              unit: "cm",
              icon: <Ruler className="h-3.5 w-3.5" strokeWidth={1.4} />,
            },
            {
              key: "weight",
              label: "当前体重",
              unit: "kg",
              icon: <Scale className="h-3.5 w-3.5" strokeWidth={1.4} />,
            },
            {
              key: "targetWeight",
              label: "目标体重",
              unit: "kg",
              icon: <Target className="h-3.5 w-3.5" strokeWidth={1.4} />,
            },
          ].map(({ key, label, unit, icon }) => (
            <div key={key}>
              <label
                htmlFor={`beauty-diet-${key}`}
                className="mb-1.5 flex items-center gap-1 text-[11px]"
                style={{ color: BEAUTY_UI.sub }}
              >
                {icon} {label}
              </label>
              <div className="relative">
                <input
                  id={`beauty-diet-${key}`}
                  type="number"
                  value={form[key as keyof FormData]}
                  onChange={e =>
                    setForm(f => ({ ...f, [key]: e.target.value }))
                  }
                  placeholder={`请输入${label}`}
                  className="h-10 w-full border px-3 pr-10 text-[13px] outline-none"
                  style={{
                    borderColor: BEAUTY_UI.line,
                    background: BEAUTY_UI.surface,
                    color: BEAUTY_UI.ink,
                  }}
                  onFocus={e => {
                    e.currentTarget.style.borderColor = BEAUTY_UI.ink;
                  }}
                  onBlur={e => {
                    e.currentTarget.style.borderColor = BEAUTY_UI.line;
                  }}
                />
                <span
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px]"
                  style={{ color: BEAUTY_UI.faint }}
                >
                  {unit}
                </span>
              </div>
              {errors[key as keyof FormData] && (
                <p
                  className="mt-1 text-[11px]"
                  style={{ color: BEAUTY_UI.accent }}
                >
                  {errors[key as keyof FormData]}
                </p>
              )}
            </div>
          ))}

          <div>
            <label
              className="mb-1.5 block text-[11px]"
              style={{ color: BEAUTY_UI.sub }}
            >
              日常活动水平
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: "sedentary", label: "久坐少动" },
                { value: "light", label: "轻度活动" },
                { value: "moderate", label: "中度活动" },
                { value: "active", label: "高度活跃" },
              ].map(opt => {
                const selected = form.activityLevel === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setForm(f => ({
                        ...f,
                        activityLevel: opt.value as FormData["activityLevel"],
                      }))
                    }
                    className="h-10 border text-[12px] font-medium"
                    style={{
                      background: selected ? BEAUTY_UI.ink : BEAUTY_UI.surface,
                      color: selected ? BEAUTY_UI.surface : BEAUTY_UI.sub,
                      borderColor: selected ? BEAUTY_UI.ink : BEAUTY_UI.line,
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              className="mb-1.5 block text-[11px]"
              style={{ color: BEAUTY_UI.sub }}
            >
              减肥目标
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { value: "lose", label: "快速减重" },
                { value: "tone", label: "塑形紧致" },
                { value: "maintain", label: "维持体重" },
              ].map(opt => {
                const selected = form.goal === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setForm(f => ({
                        ...f,
                        goal: opt.value as FormData["goal"],
                      }))
                    }
                    className="h-10 border text-[12px] font-medium"
                    style={{
                      background: selected ? BEAUTY_UI.ink : BEAUTY_UI.surface,
                      color: selected ? BEAUTY_UI.surface : BEAUTY_UI.sub,
                      borderColor: selected ? BEAUTY_UI.ink : BEAUTY_UI.line,
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <BeautyPrimaryButton onClick={handleSubmit} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.4} />{" "}
                AI 分析中...
              </>
            ) : (
              <>
                <Brain className="h-4 w-4" strokeWidth={1.4} /> 生成我的专属方案
              </>
            )}
          </BeautyPrimaryButton>
        </section>

        {plan && (
          <>
            {plan.bfrResult ? (
              <section
                className="border p-4"
                style={{
                  background: BEAUTY_UI.surface,
                  borderColor: BEAUTY_UI.line,
                }}
              >
                <h3 className="mb-3 flex flex-wrap items-center gap-2 text-[13px] font-semibold">
                  <Percent className="h-4 w-4" strokeWidth={1.4} />{" "}
                  体脂率检测结果
                  <span
                    className="ml-auto text-[10px] font-normal"
                    style={{ color: BEAUTY_UI.faint }}
                  >
                    由天API提供
                  </span>
                </h3>
                <div
                  className="grid grid-cols-2 border"
                  style={{ borderColor: BEAUTY_UI.line }}
                >
                  <div className="p-3 text-center">
                    <p
                      className="mb-1 text-[11px]"
                      style={{ color: BEAUTY_UI.faint }}
                    >
                      当前体脂率
                    </p>
                    <p className="text-[22px] font-semibold">
                      {plan.bfrResult.bfr}
                    </p>
                    <p
                      className="mt-1 text-[11px]"
                      style={{ color: BEAUTY_UI.sub }}
                    >
                      正常：{plan.bfrResult.normbfr}
                    </p>
                  </div>
                  <div
                    className="border-l p-3 text-center"
                    style={{ borderColor: BEAUTY_UI.line }}
                  >
                    <p
                      className="mb-1 text-[11px]"
                      style={{ color: BEAUTY_UI.faint }}
                    >
                      理想体重
                    </p>
                    <p className="text-[22px] font-semibold">
                      {plan.bfrResult.idealweight}
                      <span
                        className="text-[12px] font-normal"
                        style={{ color: BEAUTY_UI.faint }}
                      >
                        kg
                      </span>
                    </p>
                    <p
                      className="mt-1 text-[11px]"
                      style={{ color: BEAUTY_UI.sub }}
                    >
                      正常范围：{plan.bfrResult.normweight}kg
                    </p>
                  </div>
                </div>
                {plan.bfrResult.healthy && (
                  <div
                    className="mt-3 flex items-start gap-2 border-t pt-3"
                    style={{ borderColor: BEAUTY_UI.line }}
                  >
                    <HeartPulse
                      className="mt-0.5 h-4 w-4 shrink-0"
                      strokeWidth={1.4}
                      style={{ color: BEAUTY_UI.ink }}
                    />
                    <div>
                      <span className="text-[12px] font-semibold">
                        健康等级：{plan.bfrResult.healthy}
                      </span>
                      {plan.bfrResult.tip && (
                        <p
                          className="mt-1 text-[12px] leading-relaxed"
                          style={{ color: BEAUTY_UI.sub }}
                        >
                          {plan.bfrResult.tip}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </section>
            ) : plan.bfrError ? (
              <div
                className="border px-4 py-3 text-[12px]"
                style={{
                  background: BEAUTY_UI.surface,
                  borderColor: BEAUTY_UI.line,
                  color: BEAUTY_UI.sub,
                }}
              >
                体脂率接口：{plan.bfrError}
              </div>
            ) : null}

            <section
              className="border p-4"
              style={{
                background: BEAUTY_UI.surface,
                borderColor: BEAUTY_UI.line,
              }}
            >
              <h3 className="mb-3 text-[13px] font-semibold">身体数据分析</h3>
              <div
                className="grid grid-cols-3 border text-center"
                style={{ borderColor: BEAUTY_UI.line }}
              >
                <div className="p-3">
                  <p className="text-[11px]" style={{ color: BEAUTY_UI.faint }}>
                    BMI
                  </p>
                  <p className="mt-1 text-[18px] font-semibold">
                    {plan.bmi.toFixed(1)}
                  </p>
                  <p
                    className="mt-0.5 text-[11px]"
                    style={{ color: BEAUTY_UI.sub }}
                  >
                    {plan.bmiStatus}
                  </p>
                </div>
                <div
                  className="border-l p-3"
                  style={{ borderColor: BEAUTY_UI.line }}
                >
                  <p className="text-[11px]" style={{ color: BEAUTY_UI.faint }}>
                    基础代谢
                  </p>
                  <p className="mt-1 text-[18px] font-semibold">{plan.bmr}</p>
                  <p
                    className="mt-0.5 text-[11px]"
                    style={{ color: BEAUTY_UI.faint }}
                  >
                    千卡/天
                  </p>
                </div>
                <div
                  className="border-l p-3"
                  style={{ borderColor: BEAUTY_UI.line }}
                >
                  <p className="text-[11px]" style={{ color: BEAUTY_UI.faint }}>
                    目标差值
                  </p>
                  <p className="mt-1 text-[18px] font-semibold">
                    {plan.weightDiff > 0 ? "+" : ""}
                    {plan.weightDiff.toFixed(1)}
                  </p>
                  <p
                    className="mt-0.5 text-[11px]"
                    style={{ color: BEAUTY_UI.faint }}
                  >
                    kg
                  </p>
                </div>
              </div>
            </section>

            <BeautySection
              title="每日营养目标"
              extra={<Target className="h-4 w-4" strokeWidth={1.4} />}
            >
              <div className="divide-y" style={{ borderColor: BEAUTY_UI.line }}>
                {plan.weeklyPlan.map((tip, i) => (
                  <div key={i} className="flex items-start gap-3 py-2.5">
                    <span
                      className="shrink-0 text-[11px] font-semibold"
                      style={{ color: BEAUTY_UI.accent }}
                    >
                      {i + 1}
                    </span>
                    <p
                      className="text-[12px] leading-relaxed"
                      style={{ color: BEAUTY_UI.sub }}
                    >
                      {tip}
                    </p>
                  </div>
                ))}
              </div>
            </BeautySection>

            <BeautySection
              title="饮食建议"
              extra={<Salad className="h-4 w-4" strokeWidth={1.4} />}
            >
              <div className="divide-y" style={{ borderColor: BEAUTY_UI.line }}>
                {plan.dietTips.map((tip, i) => (
                  <div key={i} className="flex items-start gap-2.5 py-2.5">
                    <Check
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      strokeWidth={1.4}
                      style={{ color: BEAUTY_UI.ink }}
                    />
                    <p
                      className="text-[12px] leading-relaxed"
                      style={{ color: BEAUTY_UI.sub }}
                    >
                      {tip}
                    </p>
                  </div>
                ))}
              </div>
            </BeautySection>

            <BeautySection
              title="运动建议"
              extra={<Dumbbell className="h-4 w-4" strokeWidth={1.4} />}
            >
              <div className="divide-y" style={{ borderColor: BEAUTY_UI.line }}>
                {plan.exerciseTips.map((tip, i) => (
                  <div key={i} className="flex items-start gap-2.5 py-2.5">
                    <span
                      className="mt-2 h-px w-2.5 shrink-0"
                      style={{ background: BEAUTY_UI.ink }}
                    />
                    <p
                      className="text-[12px] leading-relaxed"
                      style={{ color: BEAUTY_UI.sub }}
                    >
                      {tip}
                    </p>
                  </div>
                ))}
              </div>
            </BeautySection>

            <section
              className="mt-3 border-t px-4 py-4"
              style={{
                background: BEAUTY_UI.surface,
                borderColor: BEAUTY_UI.line,
              }}
            >
              <div className="mb-3 flex items-center gap-2">
                <span
                  className="h-3.5 w-[2px]"
                  style={{ background: BEAUTY_UI.rose }}
                />
                <h3 className="text-[13px] font-semibold">奢贝专属美容建议</h3>
              </div>
              <div className="divide-y" style={{ borderColor: BEAUTY_UI.line }}>
                {plan.beautyTips.map((tip, i) => (
                  <div key={i} className="flex items-start gap-2.5 py-2.5">
                    <span
                      className="mt-2 h-px w-2.5 shrink-0"
                      style={{ background: BEAUTY_UI.ink }}
                    />
                    <p
                      className="text-[12px] leading-relaxed"
                      style={{ color: BEAUTY_UI.sub }}
                    >
                      {tip}
                    </p>
                  </div>
                ))}
              </div>
              <Link href="/beauty/booking" className="mt-4 block">
                <BeautyPrimaryButton>立即预约塑形护理</BeautyPrimaryButton>
              </Link>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
