/**
 * 奢贝美容院 - 尤亮洗衣服务详情页
 * 路径: /beauty/laundry
 */
import { useState } from "react";
import { useLocation } from "wouter";
import { Star, Shield, Truck, Clock, Award, Shirt, Footprints, BedDouble, Sparkles } from "lucide-react";
import { BEAUTY_UI, BeautyPrimaryButton, BeautyShopTopBar, beautyCny } from "./beauty-shop-ui";

const CDN = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/beauty/laundry";

const SERVICES = [
  { icon: Shirt, label: "洗衣" },
  { icon: Footprints, label: "洗鞋" },
  { icon: BedDouble, label: "洗家纺" },
  { icon: Sparkles, label: "高端洗护" },
];

const FLOW = [
  { title: "在线预约", desc: "选择件数下单，预约上门时间" },
  { title: "上门取件", desc: "专人收取衣物，当面清点确认" },
  { title: "专业洗护", desc: "分类分色处理，针对污渍单独护理" },
  { title: "质检整形", desc: "洗后复检、熨烫整形、独立包装" },
  { title: "送货上门", desc: "全程可查，按时送回" },
];

const BANNER_IMAGES = [
  `${CDN}/hero-v1.webp`,
];

const PACKAGES = [
  { id: "3", label: "衣鞋任洗3件", price: 66, hot: true },
];

const CARDS = [
  { id: "single", label: "单次卡" },
];

export default function BeautyLaundry() {
  const [, navigate] = useLocation();
  const [bannerIndex, setBannerIndex] = useState(0);
  const [selectedPkg, setSelectedPkg] = useState("3");
  const [selectedCard, setSelectedCard] = useState("single");
  const [activeTab, setActiveTab] = useState<"detail" | "scope" | "guarantee">("detail");

  const currentPkg = PACKAGES.find(p => p.id === selectedPkg)!;

  const handleOrder = () => {
    navigate(`/beauty/laundry/order?pkg=${selectedPkg}&card=${selectedCard}`);
  };

  return (
    <div
      className="min-h-screen pb-28"
      style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink, fontFamily: "'PingFang SC', 'Helvetica Neue', sans-serif" }}
    >
      <BeautyShopTopBar
        title="洗衣服务"
        subtitle="LAUNDRY"
        onBack={() => navigate("/beauty")}
        right={
          <div className="flex items-center gap-1 px-2 py-1 text-[10px]" style={{ background: BEAUTY_UI.roseSoft, color: BEAUTY_UI.rose }}>
            <Award className="h-3 w-3" strokeWidth={1.4} />
            <span>热卖榜第1名</span>
          </div>
        }
      />

      <main className="mx-auto max-w-lg">
        <div className="relative aspect-square w-full overflow-hidden" style={{ background: BEAUTY_UI.bg, borderBottom: `1px solid ${BEAUTY_UI.line}` }}>
          <img src={BANNER_IMAGES[bannerIndex]} alt="尤亮洗衣" className="block h-full w-full object-cover" />
          <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5">
            {BANNER_IMAGES.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`查看第 ${i + 1} 张图片`}
                onClick={() => setBannerIndex(i)}
                className="h-1 transition-colors"
                style={{ width: i === bannerIndex ? 16 : 6, background: i === bannerIndex ? BEAUTY_UI.surface : BEAUTY_UI.line }}
              />
            ))}
          </div>
        </div>

        <section className="bg-white px-4 py-4" style={{ borderLeft: `2px solid ${BEAUTY_UI.rose}` }}>
          <div className="mb-2 flex items-baseline gap-2">
            <span className="text-[11px]" style={{ color: BEAUTY_UI.sub }}>到手价</span>
            <span className="text-[24px] font-bold" style={{ color: BEAUTY_UI.accent }}>{beautyCny(currentPkg.price)}</span>
            <span className="text-[12px] line-through" style={{ color: BEAUTY_UI.faint }}>{beautyCny(Math.round(currentPkg.price * 1.5))}</span>
          </div>
          <h2 className="text-[15px] font-semibold leading-6">尤亮洗衣服务 {currentPkg.label} 上门取送 去渍整形</h2>
          <p className="mt-1 text-[12px]" style={{ color: BEAUTY_UI.sub }}>价值2000元内衣服鞋子均可洗</p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
            <div className="flex items-center gap-1 text-[11px]" style={{ color: BEAUTY_UI.sub }}>
              <Star className="h-3 w-3" strokeWidth={1.4} />
              <span>300万+好评</span>
            </div>
            <div className="flex items-center gap-1 text-[11px]" style={{ color: BEAUTY_UI.sub }}>
              <Shield className="h-3 w-3" strokeWidth={1.4} />
              <span>洗坏赔 · 超时赔 · 丢失赔</span>
            </div>
          </div>
        </section>

        <div className="flex items-center justify-around bg-white px-3 py-3" style={{ borderTop: `1px solid ${BEAUTY_UI.line}`, borderBottom: `1px solid ${BEAUTY_UI.line}` }}>
          {[
            { icon: <Truck className="h-4 w-4" strokeWidth={1.4} />, text: "免费取送" },
            { icon: <Shield className="h-4 w-4" strokeWidth={1.4} />, text: "洗坏赔" },
            { icon: <Clock className="h-4 w-4" strokeWidth={1.4} />, text: "全程可视" },
            { icon: <Award className="h-4 w-4" strokeWidth={1.4} />, text: "专业洗护" },
          ].map((item, i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <div style={{ color: BEAUTY_UI.sub }}>{item.icon}</div>
              <span className="text-[11px]" style={{ color: BEAUTY_UI.sub }}>{item.text}</span>
            </div>
          ))}
        </div>

        <section className="mt-2 bg-white px-4 py-4" style={{ borderTop: `1px solid ${BEAUTY_UI.line}`, borderBottom: `1px solid ${BEAUTY_UI.line}` }}>
          <h3 className="mb-3 text-[14px] font-semibold">选择套餐</h3>
          <div className="flex flex-wrap gap-2">
            {PACKAGES.map(pkg => {
              const selected = selectedPkg === pkg.id;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSelectedPkg(pkg.id)}
                  className="relative px-3 py-2 text-left text-[13px]"
                  style={{ background: selected ? BEAUTY_UI.accentSoft : BEAUTY_UI.surface, color: BEAUTY_UI.ink, border: `1px solid ${selected ? BEAUTY_UI.ink : BEAUTY_UI.line}` }}
                >
                  {pkg.hot && (
                    <span className="absolute right-0 top-0 px-1 py-0.5 text-[9px]" style={{ background: BEAUTY_UI.accent, color: BEAUTY_UI.surface }}>热销</span>
                  )}
                  <div className="pr-6 font-medium">{pkg.label}</div>
                  <div className="mt-0.5 text-[12px]" style={{ color: selected ? BEAUTY_UI.accent : BEAUTY_UI.faint }}>{beautyCny(pkg.price)}</div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="mt-2 bg-white px-4 py-4" style={{ borderTop: `1px solid ${BEAUTY_UI.line}`, borderBottom: `1px solid ${BEAUTY_UI.line}` }}>
          <h3 className="mb-3 text-[14px] font-semibold">次数卡</h3>
          <div className="flex gap-2">
            {CARDS.map(card => {
              const selected = selectedCard === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSelectedCard(card.id)}
                  className="px-4 py-2 text-[13px]"
                  style={{ background: selected ? BEAUTY_UI.accentSoft : BEAUTY_UI.surface, color: BEAUTY_UI.ink, border: `1px solid ${selected ? BEAUTY_UI.ink : BEAUTY_UI.line}` }}
                >
                  {card.label}
                </button>
              );
            })}
          </div>
        </section>

        <div className="mt-2 flex items-center gap-2 bg-white px-4 py-3" style={{ borderTop: `1px solid ${BEAUTY_UI.line}`, borderBottom: `1px solid ${BEAUTY_UI.line}` }}>
          <Truck className="h-4 w-4 shrink-0" strokeWidth={1.4} style={{ color: BEAUTY_UI.sub }} />
          <span className="text-[12px] leading-5" style={{ color: BEAUTY_UI.sub }}>免费上门取送 · 支持收寄异地 · 7天无理由退款</span>
        </div>

        <div className="mt-2 bg-white" style={{ borderTop: `1px solid ${BEAUTY_UI.line}`, borderBottom: `1px solid ${BEAUTY_UI.line}` }}>
          <div className="flex" style={{ borderBottom: `1px solid ${BEAUTY_UI.line}` }}>
            {[
              { key: "detail", label: "商品详情" },
              { key: "scope", label: "清洗范围" },
              { key: "guarantee", label: "售后保障" },
            ].map(tab => {
              const selected = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key as typeof activeTab)}
                  className="flex-1 py-3 text-[13px] transition-colors"
                  style={{ color: selected ? BEAUTY_UI.ink : BEAUTY_UI.faint, fontWeight: selected ? 600 : 400, borderBottom: `2px solid ${selected ? BEAUTY_UI.ink : BEAUTY_UI.line}` }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === "detail" && (
            <div className="px-4 py-5">
              <div className="flex items-baseline justify-between">
                <h3 className="text-[14px] font-semibold">服务内容</h3>
                <span className="text-[10px] tracking-[0.2em]" style={{ color: BEAUTY_UI.faint }}>LAUNDRY SERVICES</span>
              </div>
              <p className="mt-1 text-[12px] leading-5" style={{ color: BEAUTY_UI.sub }}>衣鞋家纺一站式上门洗护，洗后用着更安心。</p>
              <div className="mt-4 grid grid-cols-4" style={{ border: `1px solid ${BEAUTY_UI.line}` }}>
                {SERVICES.map((item, i) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.label} className="flex flex-col items-center gap-2 py-4" style={{ borderLeft: i === 0 ? "none" : `1px solid ${BEAUTY_UI.line}` }}>
                      <Icon className="h-5 w-5" strokeWidth={1.3} style={{ color: BEAUTY_UI.ink }} />
                      <span className="text-[12px]">{item.label}</span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 flex items-baseline justify-between">
                <h3 className="text-[14px] font-semibold">服务流程</h3>
                <span className="text-[10px] tracking-[0.2em]" style={{ color: BEAUTY_UI.faint }}>PROCESS</span>
              </div>
              <ol className="mt-3">
                {FLOW.map((step, i) => (
                  <li key={step.title} className="relative flex gap-3 pb-4 last:pb-0">
                    {i < FLOW.length - 1 && (
                      <span className="absolute left-[13px] top-7 bottom-0 w-px" style={{ background: BEAUTY_UI.line }} />
                    )}
                    <span className="grid h-7 w-7 shrink-0 place-items-center text-[11px] font-semibold" style={{ border: `1px solid ${BEAUTY_UI.line}`, background: BEAUTY_UI.surface, color: i === 0 ? BEAUTY_UI.rose : BEAUTY_UI.ink }}>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <div className="pt-0.5">
                      <div className="text-[13px] font-medium">{step.title}</div>
                      <div className="mt-0.5 text-[12px] leading-5" style={{ color: BEAUTY_UI.sub }}>{step.desc}</div>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="mt-5 px-4 py-3 text-[12px] leading-5" style={{ background: BEAUTY_UI.bg, borderLeft: `2px solid ${BEAUTY_UI.rose}`, color: BEAUTY_UI.sub }}>
                尤亮洗衣与京东服务合作，洗护流程标准化，衣物全程可追踪。
              </div>
            </div>
          )}

          {activeTab === "scope" && (
            <div className="px-4 py-4 text-[13px] leading-relaxed" style={{ color: BEAUTY_UI.sub }}>
                <h3 className="mb-2 font-semibold" style={{ color: BEAUTY_UI.ink }}>清洗范围内</h3>
                <p className="mb-3">羽绒/棉服、毛呢大衣、毛衣、休闲外套、西装、衬衫、T恤、裤装；布面、网面、革面等普通材质且价值2000元以内的运动鞋。</p>
                <h3 className="mb-2 font-semibold" style={{ color: BEAUTY_UI.ink }}>清洗范围外</h3>
                <ul className="space-y-1 text-[12px]" style={{ color: BEAUTY_UI.faint }}>
                  <li>· 皮革类、真丝类、绒面类材质或带电子元件的鞋服</li>
                  <li>· 旗袍、婚纱、礼服、演出服等特殊服装</li>
                  <li>· 购买价值超过2000元的鞋服、奢侈品</li>
                  <li>· 宠物衣物、湿的衣物、大面积血迹衣物</li>
                </ul>
            </div>
          )}

          {activeTab === "guarantee" && (
            <div className="space-y-3 px-4 py-4">
              {[
                {
                  num: "01",
                  title: "洗坏赔承诺",
                  desc: "根据实际物损情况判定赔付金额，轻微损坏赔付1-5倍实付单件清洗费，赔付金额根据损伤情况判定。",
                },
                {
                  num: "02",
                  title: "超时赔承诺",
                  desc: "6-11月全程时效7日，其余时间9日。超时24小时未送回，给予10元可叠加优惠券作超时赔。",
                },
                {
                  num: "03",
                  title: "丢失赔承诺",
                  desc: "无购买凭证赔付上限为40倍单件清洗费；有购买凭证按凭证价格赔付，不折旧，赔付上限2000元。",
                },
                {
                  num: "04",
                  title: "未洗净赔付",
                  desc: "订单中未洗净（无法去除的污渍除外）的衣物，予以等额优惠券作为补偿。",
                },
              ].map(item => (
                <div key={item.num} className="p-4" style={{ border: `1px solid ${BEAUTY_UI.line}` }}>
                  <div className="mb-2 flex items-center gap-2">
                    <span className="grid h-7 w-7 place-items-center text-[12px] font-semibold" style={{ background: BEAUTY_UI.accentSoft, color: BEAUTY_UI.accent }}>{item.num}</span>
                    <h3 className="text-[14px] font-semibold">{item.title}</h3>
                  </div>
                  <p className="text-[13px] leading-relaxed" style={{ color: BEAUTY_UI.sub }}>{item.desc}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      <div
        className="fixed bottom-0 left-0 right-0 z-50 bg-white px-4 py-3"
        style={{ background: BEAUTY_UI.surface, borderTop: `1px solid ${BEAUTY_UI.line}`, paddingBottom: "calc(12px + env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[11px]" style={{ color: BEAUTY_UI.sub }}>已选：{currentPkg.label} · {CARDS.find(c => c.id === selectedCard)?.label}</div>
            <div className="mt-0.5 text-[18px] font-bold" style={{ color: BEAUTY_UI.accent }}>{beautyCny(currentPkg.price)}</div>
          </div>
          <div className="w-36 shrink-0">
            <BeautyPrimaryButton onClick={handleOrder}>立即预约</BeautyPrimaryButton>
          </div>
        </div>
      </div>
    </div>
  );
}
