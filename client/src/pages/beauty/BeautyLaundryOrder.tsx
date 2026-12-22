/**
 * 奢贝美容院 - 尤亮洗衣下单页
 * 路径: /beauty/laundry/order
 */
import { useState, type CSSProperties } from "react";
import { useLocation, useSearch } from "wouter";
import { MapPin, Clock, MessageSquare, Shield, Truck, Package } from "lucide-react";
import { chinaProvinceNames } from "@shared/china-regions";
import { BEAUTY_UI, BeautyPrimaryButton, BeautyShopTopBar, beautyCny } from "./beauty-shop-ui";

const PACKAGES: Record<string, { label: string; price: number }> = {
  "1": { label: "衣鞋任洗1件", price: 29 },
  "2": { label: "衣鞋任洗2件", price: 49 },
  "3": { label: "衣鞋任洗3件", price: 66 },
  "4": { label: "衣鞋任洗4件", price: 85 },
  "5": { label: "衣鞋任洗5件", price: 99 },
  "6": { label: "衣鞋任洗6件", price: 106 },
  "shoe1": { label: "运动鞋清洗1双", price: 25 },
  "shoe2": { label: "运动鞋清洗2双", price: 45 },
  "shoe3": { label: "运动鞋清洗3双", price: 60 },
};

const CARDS: Record<string, string> = {
  "single": "单次卡",
  "3x": "3次卡",
  "6x": "6次卡",
};

const TIME_SLOTS = [
  "08:00 - 10:00",
  "10:00 - 12:00",
  "12:00 - 14:00",
  "14:00 - 16:00",
  "16:00 - 18:00",
  "18:00 - 20:00",
];

// 此表单沿用省级短名值；城市/区县和送回地址仍由用户自由填写。
const PROVINCE_SHORT_NAMES: Record<string, string> = {
  "内蒙古自治区": "内蒙古",
  "广西壮族自治区": "广西",
  "宁夏回族自治区": "宁夏",
  "新疆维吾尔自治区": "新疆",
  "西藏自治区": "西藏",
  "香港特别行政区": "香港",
  "澳门特别行政区": "澳门",
};
const PROVINCES = [
  ...chinaProvinceNames.map(name => PROVINCE_SHORT_NAMES[name] ?? name.replace(/[省市]$/, "")),
  "其他",
];

export default function BeautyLaundryOrder() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const pkgId = params.get("pkg") || "3";
  const cardId = params.get("card") || "single";

  const pkg = PACKAGES[pkgId] || PACKAGES["3"];
  const cardLabel = CARDS[cardId] || "单次卡";

  // 表单状态
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [province, setProvince] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [sameReturn, setSameReturn] = useState(true);
  const [returnAddress, setReturnAddress] = useState("");
  const [pickupDate, setPickupDate] = useState("");
  const [pickupTime, setPickupTime] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // 获取明天起7天的日期选项
  const getDateOptions = () => {
    const dates = [];
    for (let i = 1; i <= 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      const label = `${d.getMonth() + 1}月${d.getDate()}日（${["日","一","二","三","四","五","六"][d.getDay()]}）`;
      const value = d.toISOString().split("T")[0];
      dates.push({ label, value });
    }
    return dates;
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "请填写姓名";
    if (!phone.trim() || !/^1\d{10}$/.test(phone)) errs.phone = "请填写正确的手机号";
    if (!province) errs.province = "请选择省份";
    if (!city.trim()) errs.city = "请填写城市";
    if (!address.trim()) errs.address = "请填写详细地址";
    if (!sameReturn && !returnAddress.trim()) errs.returnAddress = "请填写送回地址";
    if (!pickupDate) errs.pickupDate = "请选择取件日期";
    if (!pickupTime) errs.pickupTime = "请选择取件时间段";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = () => {
    if (!validate()) return;
    setSubmitting(true);
    const subject = encodeURIComponent(`尤亮洗衣-${pkg.label}-${cardLabel}`);
    const url = `/api/alipay/quick-pay?amount=${pkg.price}&subject=${subject}`;
    window.location.href = url;
  };

  const inputClass = (field: string) =>
    "h-10 w-full border px-3 text-[13px] outline-none transition-colors focus:border-[var(--beauty-ink)]";
  const inputStyle = (field: string) => ({
    background: BEAUTY_UI.surface,
    color: BEAUTY_UI.ink,
    borderColor: errors[field] ? BEAUTY_UI.accent : BEAUTY_UI.line,
  });
  const errorText = (field: string) => errors[field] ? (
    <p className="mt-1 text-[11px]" style={{ color: BEAUTY_UI.accent }}>{errors[field]}</p>
  ) : null;
  const sectionClass = "mt-3 bg-white px-4 py-4";
  const sectionStyle = { border: `1px solid ${BEAUTY_UI.line}` };

  return (
    <div
      className="min-h-screen pb-28"
      style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink, fontFamily: "'PingFang SC', 'Helvetica Neue', sans-serif", ...({ "--beauty-ink": BEAUTY_UI.ink } as CSSProperties) }}
    >
      <BeautyShopTopBar
        title="提交洗衣订单"
        subtitle="LAUNDRY ORDER"
        onBack={() => navigate("/beauty/laundry")}
        right={
          <div className="flex items-center gap-1 px-2 py-1 text-[10px]" style={{ color: BEAUTY_UI.sub }}>
            <Shield className="h-3 w-3" strokeWidth={1.4} />
            <span>安全支付</span>
          </div>
        }
      />

      <main className="mx-auto max-w-lg px-3 pb-3">
        <section className="mt-3 bg-white p-4" style={sectionStyle}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold">尤亮洗衣服务</h2>
            <span className="shrink-0 text-[15px] font-bold" style={{ color: BEAUTY_UI.accent }}>{beautyCny(pkg.price)}</span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px]">
            <span className="px-2 py-1" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.sub, border: `1px solid ${BEAUTY_UI.line}` }}>{pkg.label}</span>
            <span className="px-2 py-1" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.sub, border: `1px solid ${BEAUTY_UI.line}` }}>{cardLabel}</span>
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-[11px]" style={{ color: BEAUTY_UI.faint }}>
            <Truck className="h-3.5 w-3.5" strokeWidth={1.4} />
            <span>免费上门取送 · 洗坏赔 · 超时赔</span>
          </div>
        </section>

        <section className={sectionClass} style={sectionStyle}>
          <h2 className="mb-3 flex items-center gap-2 text-[14px] font-semibold">
            <span className="h-3.5 w-0.5" style={{ background: BEAUTY_UI.rose }} />
            联系信息
          </h2>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-[12px]" style={{ color: BEAUTY_UI.sub }}>姓名 *</label>
              <input
                className={inputClass("name")}
                style={inputStyle("name")}
                placeholder="请填写真实姓名"
                value={name}
                onChange={e => setName(e.target.value)}
              />
              {errorText("name")}
            </div>
            <div>
              <label className="mb-1 block text-[12px]" style={{ color: BEAUTY_UI.sub }}>手机号 *</label>
              <input
                className={inputClass("phone")}
                style={inputStyle("phone")}
                placeholder="请填写手机号"
                type="tel"
                value={phone}
                onChange={e => setPhone(e.target.value)}
              />
              {errorText("phone")}
            </div>
          </div>
        </section>

        <section className={sectionClass} style={sectionStyle}>
          <h2 className="mb-3 flex items-center gap-2 text-[14px] font-semibold">
            <MapPin className="h-4 w-4" strokeWidth={1.4} style={{ color: BEAUTY_UI.sub }} />
            上门取件地址 *
          </h2>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[12px]" style={{ color: BEAUTY_UI.sub }}>省份 *</label>
                <select
                  className={inputClass("province")}
                  style={inputStyle("province")}
                  value={province}
                  onChange={e => setProvince(e.target.value)}
                >
                  <option value="">请选择</option>
                  {PROVINCES.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
                {errorText("province")}
              </div>
              <div>
                <label className="mb-1 block text-[12px]" style={{ color: BEAUTY_UI.sub }}>城市 *</label>
                <input
                  className={inputClass("city")}
                  style={inputStyle("city")}
                  placeholder="城市/区县"
                  value={city}
                  onChange={e => setCity(e.target.value)}
                />
                {errorText("city")}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[12px]" style={{ color: BEAUTY_UI.sub }}>详细地址 *</label>
              <input
                className={inputClass("address")}
                style={inputStyle("address")}
                placeholder="街道、楼栋、门牌号"
                value={address}
                onChange={e => setAddress(e.target.value)}
              />
              {errorText("address")}
            </div>
          </div>
        </section>

        <section className={sectionClass} style={sectionStyle}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[14px] font-semibold">
              <Truck className="h-4 w-4" strokeWidth={1.4} style={{ color: BEAUTY_UI.sub }} />
              洗完送回地址
            </h2>
            <button
              type="button"
              aria-pressed={sameReturn}
              onClick={() => setSameReturn(!sameReturn)}
              className="flex h-8 shrink-0 items-center gap-1.5 border px-2 text-[11px]"
              style={{ background: sameReturn ? BEAUTY_UI.accentSoft : BEAUTY_UI.surface, color: sameReturn ? BEAUTY_UI.accent : BEAUTY_UI.sub, borderColor: sameReturn ? BEAUTY_UI.ink : BEAUTY_UI.line }}
            >
              <span className="grid h-3.5 w-3.5 place-items-center" style={{ border: `1px solid ${sameReturn ? BEAUTY_UI.accent : BEAUTY_UI.faint}` }}>
                {sameReturn && <span className="h-1.5 w-1.5" style={{ background: BEAUTY_UI.accent }} />}
              </span>
              同取件地址
            </button>
          </div>
          {!sameReturn ? (
            <div>
              <input
                className={inputClass("returnAddress")}
                style={inputStyle("returnAddress")}
                placeholder="省市区 + 详细地址（支持异地送回）"
                value={returnAddress}
                onChange={e => setReturnAddress(e.target.value)}
              />
              {errorText("returnAddress")}
            </div>
          ) : (
            <p className="text-[12px]" style={{ color: BEAUTY_UI.faint }}>洗净后送回取件地址</p>
          )}
        </section>

        <section className={sectionClass} style={sectionStyle}>
          <h2 className="mb-3 flex items-center gap-2 text-[14px] font-semibold">
            <Clock className="h-4 w-4" strokeWidth={1.4} style={{ color: BEAUTY_UI.sub }} />
            预约取件时间 *
          </h2>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-[12px]" style={{ color: BEAUTY_UI.sub }}>取件日期</label>
              <select
                className={inputClass("pickupDate")}
                style={inputStyle("pickupDate")}
                value={pickupDate}
                onChange={e => setPickupDate(e.target.value)}
              >
                <option value="">请选择日期</option>
                {getDateOptions().map(d => (
                  <option key={d.value} value={d.value}>{d.label}</option>
                ))}
              </select>
              {errorText("pickupDate")}
            </div>
            <div>
              <label className="mb-2 block text-[12px]" style={{ color: BEAUTY_UI.sub }}>取件时间段</label>
              <div className="grid grid-cols-3 gap-2">
                {TIME_SLOTS.map(slot => {
                  const selected = pickupTime === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setPickupTime(slot)}
                      className="min-h-10 border px-1 py-2 text-[11px]"
                      style={{ background: selected ? BEAUTY_UI.accentSoft : BEAUTY_UI.surface, color: selected ? BEAUTY_UI.ink : BEAUTY_UI.sub, borderColor: selected ? BEAUTY_UI.ink : BEAUTY_UI.line, fontWeight: selected ? 600 : 400 }}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
              {errorText("pickupTime")}
            </div>
          </div>
        </section>

        <section className={sectionClass} style={sectionStyle}>
          <h2 className="mb-3 flex items-center gap-2 text-[14px] font-semibold">
            <MessageSquare className="h-4 w-4" strokeWidth={1.4} style={{ color: BEAUTY_UI.sub }} />
            备注（选填）
          </h2>
          <textarea
            className="w-full resize-none border px-3 py-2.5 text-[13px] outline-none focus:border-[var(--beauty-ink)]"
            style={{ background: BEAUTY_UI.surface, color: BEAUTY_UI.ink, borderColor: BEAUTY_UI.line }}
            placeholder="如有特殊要求请在此说明，例如：衣物材质、特殊污渍位置等"
            rows={3}
            value={notes}
            onChange={e => setNotes(e.target.value)}
          />
        </section>

        <section className="mt-3 bg-white p-4" style={sectionStyle}>
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              { icon: <Shield className="h-4 w-4" strokeWidth={1.4} />, text: "洗坏赔" },
              { icon: <Clock className="h-4 w-4" strokeWidth={1.4} />, text: "超时赔" },
              { icon: <Package className="h-4 w-4" strokeWidth={1.4} />, text: "丢失赔" },
            ].map((item, i) => (
              <div key={i} className="flex flex-col items-center gap-1.5">
                <span style={{ color: BEAUTY_UI.sub }}>{item.icon}</span>
                <span className="text-[12px]" style={{ color: BEAUTY_UI.sub }}>{item.text}</span>
              </div>
            ))}
          </div>
        </section>
      </main>

      <div
        className="fixed bottom-0 left-0 right-0 z-50 bg-white px-4 pt-3"
        style={{ background: BEAUTY_UI.surface, borderTop: `1px solid ${BEAUTY_UI.line}`, paddingBottom: "calc(12px + env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto max-w-lg">
          <div className="flex items-center gap-3">
            <div className="shrink-0">
              <div className="mb-0.5 text-[11px]" style={{ color: BEAUTY_UI.sub }}>实付金额</div>
              <div className="text-[20px] font-bold" style={{ color: BEAUTY_UI.accent }}>{beautyCny(pkg.price)}</div>
            </div>
            <div className="min-w-0 flex-1">
              <BeautyPrimaryButton onClick={handleSubmit} disabled={submitting}>{submitting ? "跳转中..." : "确认支付"}</BeautyPrimaryButton>
            </div>
          </div>
          <p className="mt-2 text-center text-[11px]" style={{ color: BEAUTY_UI.faint }}>点击确认支付将跳转支付宝完成付款</p>
        </div>
      </div>
    </div>
  );
}
