import type { LimitedProduct } from "@shared/miban-limited-products";
import { MibanProductBasicsInfo, MibanProductShippingConfirmation } from "@/pages/miban/MibanProductBasicsInfo";
import { useEffect, useState, type ReactNode } from 'react';
import './MoutaiDetail.css';
import { ArrowLeft, Check, ChevronRight, ExternalLink, Info, RotateCw } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import MibanShareButton from '@/pages/miban/MibanShare';
import { BOTTLE_QUANTITIES, money, MOUTAI_HERO, MOUTAI_STORY, MOUTAI_THUMB, MOUTAI_YEARS, OFFICIAL_SOURCE, PRICE_CHECKED_AT } from '@/lib/moutai';

export type MoutaiIdentity = { verified: boolean; name: string; role: string; mibanRole?: string; mode?: string; username?: string | null; avatar?: string | null };
type Props = { product?: LimitedProduct; catalogReady?: boolean; catalogRevision?: string; identity: MoutaiIdentity | null; identityLoading?: boolean; preview?: boolean; onRetryIdentity?: () => void; onBack: () => void; usdtCnyRate?: number | null; fxAsOf?: string | null; renderPayment?: (totalCny: number) => ReactNode; onCheckout?: (skuId: string, quantity: number) => void; heroBadge?: ReactNode };
const uAmount = (cny: number | null, rate?: number | null) => cny !== null && typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? (cny / rate).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : null;
const fxTime = (asOf?: string | null) => asOf && Number.isFinite(Date.parse(asOf)) ? new Date(asOf).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : null;

function resolvedMoutaiYears(product?: LimitedProduct) {
  if (!product) return MOUTAI_YEARS;
  return MOUTAI_YEARS.map(reference => {
    const sku = product.skus.find(candidate => candidate.id === String(reference.year) || candidate.name === String(reference.year) || candidate.name === `${reference.year}年` || candidate.name === `${reference.year} 年`);
    return { ...reference, priceCny: sku?.active ? sku.priceCny : null };
  });
}
function resolvedMoutaiQuote(year: number, quantity: number, product?: LimitedProduct) {
  const sku = resolvedMoutaiYears(product).find(item => item.year === year) ?? { year, priceCny: null };
  return { sku, totalCny: sku.priceCny === null ? null : Math.round(sku.priceCny * 100) * quantity / 100 };
}
function YearAndQuantity({ year, quantity, selected, setYear, setQuantity, onSource, rate, product }: { product?: LimitedProduct; year: number; quantity: number; selected: boolean; setYear: (value: number) => void; setQuantity: (value: number) => void; onSource: () => void; rate?: number | null }) {
  const { sku, totalCny } = resolvedMoutaiQuote(year, quantity, product);
  return <div className="space-y-5">
    <fieldset><legend className="mb-3 text-[14px] font-semibold">生产年份</legend><div className="grid grid-cols-3 gap-2" data-testid="sheet-years">{resolvedMoutaiYears(product).map(item => <button key={item.year} type="button" aria-pressed={selected && year === item.year} aria-label={`${item.year}年份`} onClick={() => setYear(item.year)} className={`mt-year relative rounded-[9px] border px-1 py-3 text-center ${selected && year === item.year ? 'border-[var(--mt-red)] bg-[var(--mt-red-soft)] text-[var(--mt-red)]' : 'border-[var(--mt-line)] bg-white/50 text-[var(--mt-ink)]'}`}><span className="block text-[16px] font-semibold tabular-nums">{item.year}<span className="ml-0.5 text-[11px] font-normal">年</span></span><span className="mt-1 block text-[11px]">{item.priceCny === null ? '咨询客服' : `${uAmount(item.priceCny, rate) ?? '待折算'} U / 瓶`}</span>{item.priceCny !== null && <span className="mt-0.5 block text-[10px] opacity-70">≈ ¥{money(item.priceCny)}</span>}{selected && year === item.year && <Check className="absolute right-1.5 top-1.5 h-3 w-3" />}</button>)}</div><p role="status" className="mt-2.5 text-[11px] text-[var(--mt-muted)]">{selected ? "年份指瓶身标注的生产年份，不代表陈酿年限。" : "请先选择生产年份，再确认购买数量。"}</p></fieldset>
    <fieldset><div className="mb-3 flex items-center justify-between"><legend className="text-[14px] font-semibold">数量</legend><span className="text-[11px] text-[var(--mt-muted)]">500mL / 瓶</span></div><div className="grid grid-cols-6 gap-1.5" data-testid="sheet-quantities">{BOTTLE_QUANTITIES.map(value => <button key={value} type="button" aria-pressed={quantity === value} aria-label={`${value}瓶`} onClick={() => setQuantity(value)} className={`rounded-[7px] border py-2.5 text-[13px] ${quantity === value ? 'border-[var(--mt-red)] bg-[var(--mt-red-soft)] text-[var(--mt-red)]' : 'border-[var(--mt-line)] bg-white/50'}`}>{value} 瓶</button>)}</div><p className="mt-3 text-[11px] text-[var(--mt-muted)]">每单最多 6 瓶，超过 6 瓶请分两单。</p></fieldset>
    <div className="border-t border-[var(--mt-line)] pt-4"><div className="flex items-baseline justify-between"><span className="text-[12px] text-[var(--mt-muted)]">参考合计</span><strong className="text-[23px] tabular-nums text-[var(--mt-red)]" data-testid="sheet-total">{!selected ? '请选择年份' : totalCny === null ? '咨询客服' : uAmount(totalCny, rate) ? `${uAmount(totalCny, rate)} U` : '汇率待查询'}</strong></div><div className="mt-1 flex justify-between gap-3 text-[11px] text-[var(--mt-muted)]"><span>{!selected ? '选择后显示对应规格合计' : totalCny === null ? '不套用其他年份价' : `≈ ¥${money(totalCny)} · ¥${money(sku.priceCny!)} × ${quantity} 瓶`}</span><button type="button" onClick={onSource} className="inline-flex shrink-0 items-center gap-1 border-b border-dashed border-current">价格出处<Info className="h-3 w-3" /></button></div></div>
  </div>;
}

export default function MoutaiDetailView({ identity, identityLoading, preview = false, onRetryIdentity, onBack, usdtCnyRate, fxAsOf, renderPayment, onCheckout, product, catalogReady = false, catalogRevision, heroBadge }: Props) {
  const [year, setYear] = useState(2025);
  const [quantity, setQuantity] = useState(1);
  const [yearSelected, setYearSelected] = useState(false);
  useEffect(() => { setYearSelected(false); setSelectorOpen(false); setQuoteOpen(false); }, [catalogRevision]);
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [consultOpen, setConsultOpen] = useState(false);
  const checkoutSkuId = product?.skus.find(candidate => candidate.active && (candidate.name === `${year}年` || candidate.name === `${year} 年` || candidate.id === String(year)))?.id;
  const { sku, totalCny } = resolvedMoutaiQuote(year, quantity, product);
  const unitU = uAmount(sku.priceCny, usdtCnyRate);
  const totalU = uAmount(totalCny, usdtCnyRate);
  const isAdmin = !identityLoading && identity?.verified === true;
  const submitCheckout = () => { if (!isAdmin || !checkoutSkuId || !onCheckout) return; setQuoteOpen(false); onCheckout(checkoutSkuId, quantity); };
  // 所有立即购买入口必须先经过明确的规格选择，不使用展示价对应年份直接进入钱包。
  const openSpecification = () => {
    if (!isAdmin || !catalogReady) return;
    setQuoteOpen(false);
    setYearSelected(false);
    setSelectorOpen(true);
  };
  const chooseYear = (value: number) => { setYear(value); setYearSelected(true); };
  const openQuote = () => {
    if (!isAdmin || !catalogReady || !yearSelected) return;
    if (totalCny === null) { setConsultOpen(true); return; }
    setSelectorOpen(false);
    setQuoteOpen(true);
  };
  const editSpecification = () => {
    if (!isAdmin || !catalogReady) return;
    setQuoteOpen(false);
    setSelectorOpen(true);
  };

  return <main className="moutai-page relative mx-auto min-h-screen w-full max-w-[480px] pb-[106px] text-[var(--mt-ink)]">
    <header className="sticky top-0 z-30 flex h-[52px] items-center justify-between border-b border-[var(--mt-line)] bg-[var(--mt-paper)]/95 px-4 backdrop-blur-md"><button type="button" onClick={onBack} aria-label="返回精选商品" className="flex h-9 items-center gap-1.5 text-[12px] text-[var(--mt-muted)]"><ArrowLeft className="h-4 w-4" />精选商品</button><span className="text-[13px] font-medium tracking-[0.18em]">飞天茅台</span><button type="button" onClick={() => setSourceOpen(true)} aria-label="查看产品与价格出处" className="flex h-9 w-9 items-center justify-end text-[var(--mt-muted)]"><Info className="h-4 w-4" /></button></header>
    <MibanShareButton title="贵州茅台酒 · 飞天" accent="#9E2528" />
    {!isAdmin && <div role="status" className="flex min-h-[24px] items-center justify-between gap-2 bg-[var(--mt-red-soft)] px-4 py-1 text-[10px] text-[var(--mt-red)]" data-testid="account-status"><span>{preview ? '预览模式，仅查看商品，暂不可购买。' : identityLoading ? '正在加载账户…' : '登录后即可购买。'}</span>{!preview && !identityLoading && <button type="button" onClick={onRetryIdentity} aria-label="重新加载账户"><RotateCw className="h-3 w-3" /></button>}</div>}
    <div className="flex w-full items-center justify-between border-b border-[var(--mt-line)] px-5 py-2"><span className="inline-flex items-center gap-2.5"><strong className="text-[16px] font-semibold text-[var(--mt-red)]" data-testid="hero-year">飞天茅台</strong><span className="h-3.5 w-px bg-[var(--mt-line)]" /><span className="text-[11px] text-[var(--mt-muted)]">大曲酱香 · 53%vol · 500mL</span></span></div>
    <section aria-label="飞天茅台产品主图" data-testid="product-hero" className="relative"><img src={MOUTAI_HERO} width={1584} height={1600} alt="飞天茅台主视觉，突出生产年份与经典大曲酱香，展示53度500mL瓶身与礼盒。" fetchPriority="high" className="block h-auto w-full" />{heroBadge}</section>
    <section id="selection" className="px-5 pb-5 pt-4" aria-label="商品选购区" data-testid="purchase-section">
      <div className="flex items-baseline justify-between"><h1 className="font-serif text-[21px] tracking-[0.04em]">{product?.detail.title ?? "贵州茅台酒 · 飞天"}</h1><span className="text-[10px] text-[var(--mt-gold)]">53度 500mL</span></div>
      <div className="mt-1 flex items-baseline gap-1.5"><strong className="text-[30px] font-semibold tabular-nums text-[var(--mt-red)]" data-testid="page-unit-u">{sku.priceCny === null ? '待报价' : unitU ?? '汇率待查询'}</strong>{unitU && <span className="text-[13px] text-[var(--mt-red)]">U / 瓶</span>}<span className="ml-auto text-[10px] text-[var(--mt-muted)]">{sku.year} 年参考</span></div>
      <div className="mt-0.5 flex items-center justify-between text-[11px] text-[var(--mt-muted)]"><span>{sku.priceCny === null ? '该年份价格请联系米伴客服咨询' : `≈ ¥${money(sku.priceCny)} / 瓶`}</span><button type="button" onClick={() => setSourceOpen(true)} className="inline-flex items-center gap-1 border-b border-dashed border-current">价格出处<Info className="h-3 w-3" /></button></div>
      <div data-testid="purchase-specification-hint" className="mt-3 flex flex-wrap items-center justify-between gap-2 border-y border-[var(--mt-line)] py-3"><span className="text-[12px] text-[var(--mt-muted)]">规格 · 53度 500mL</span><span className="text-[12px]">购买时选择生产年份与数量</span></div>
      <Button type="button" data-testid="primary-buy" className="mt-3 h-11 w-full rounded-[4px] bg-[var(--mt-red)] text-[13px] text-white hover:bg-[var(--mt-red)]/90 disabled:bg-[var(--mt-muted)]" disabled={!isAdmin || !catalogReady} onClick={openSpecification}>立即购买</Button>
      <p className="mt-1.5 text-center text-[11px] text-[var(--mt-muted)]" data-testid="page-total-cny">下一步选择规格，再选择支付方式</p>
      <p className="mt-2.5 text-center text-[10px] text-[var(--mt-muted)]">钱包全币种 · 单币 / 联合支付 · 每单 1—6 瓶</p><p className="mt-2 text-[10px] leading-relaxed text-[var(--mt-muted)]">U 为 USDT，平台按 1 USDT = 1 USD 折算{fxTime(fxAsOf) ? `；汇率证据 ${fxTime(fxAsOf)}` : '；真实汇率暂不可用时不作虚假折算'}。</p>
    </section>
    <section aria-label="飞天茅台产地、工艺、风味与品饮故事" data-testid="product-story" className="w-full border-t border-[var(--mt-line)]"><div className="px-5 pt-5 text-center font-serif text-[17px] tracking-[0.16em] text-[var(--mt-gold)]">一瓶酱香的来处</div><img src={MOUTAI_STORY} width={1584} height={6656} alt="连续产品详情：茅台镇产地、传统酿造工艺、陶坛陈贮与勾调、风味品饮、礼赠场景和产品规格。产地与场景为设计示意。" loading="lazy" className="block h-auto w-full" /></section>
    <section className="border-t border-[var(--mt-line)] px-5 pb-7 pt-5 text-[11px] leading-relaxed text-[var(--mt-muted)]" aria-label="规格与出处"><h2 className="mb-3 text-[14px] font-semibold text-[var(--mt-ink)]">产品规格与出处</h2><dl className="grid grid-cols-[70px_1fr] gap-y-2"><dt>品名</dt><dd>{product?.detail.title ?? "贵州茅台酒（飞天）"}</dd><dt>香型 / 酒精度</dt><dd>酱香型白酒 / 53%vol</dd><dt>净含量</dt><dd>500mL / 瓶</dd><dt>配料</dt><dd>高粱、小麦、水</dd><dt>储存</dt><dd>{product?.productBasics?.information.storage ?? "阴凉、干燥、密封保存，开启后尽快饮用"}</dd></dl>{product && <MibanProductBasicsInfo product={product} omitKeys={["storage"]} className="mt-4 space-y-2 text-[11px] leading-relaxed text-[var(--mt-muted)]" />}<div className="mt-4 flex items-center justify-between"><a href={OFFICIAL_SOURCE} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 border-b border-dashed border-current">茅台官方产品资料<ExternalLink className="h-3 w-3" /></a><button type="button" onClick={() => setSourceOpen(true)} className="inline-flex items-center gap-1">价格参考说明<ChevronRight className="h-3 w-3" /></button></div><p className="mt-4 text-[10px]">本页为贵州精选商品介绍，不代表品牌官方直营或授权。海报产地与场景为设计示意，包装和批次以实际商品为准。6 瓶不代表保证原箱；市场参考价不是本站正式售价或库存承诺。</p><p className="mt-4 text-center text-[10px] tracking-[0.1em] text-[var(--mt-gold)]">仅限成年人 · 理性饮酒 · 孕期不饮酒 · 饮酒后勿驾车</p></section>
    <footer className="fixed bottom-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 border-t border-[var(--mt-line)] bg-[var(--mt-paper)]/98 px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md"><div className="flex items-center justify-between gap-3"><div className="min-w-0 text-left"><div className="flex items-baseline gap-1.5"><span className="break-all text-[23px] font-semibold leading-tight tabular-nums text-[var(--mt-red)]" data-testid="sticky-price">{sku.priceCny === null ? '咨询客服' : unitU ? `${unitU} U` : '汇率待查询'}</span><span className="shrink-0 text-[10px] text-[var(--mt-muted)]">/ 瓶</span></div><div className="mt-1 text-[10px] text-[var(--mt-muted)]" data-testid="sticky-summary">53度 500mL · 购买时选择规格</div></div><Button type="button" data-testid="sticky-buy" onClick={openSpecification} disabled={!isAdmin || !catalogReady} className="h-11 shrink-0 rounded-[4px] bg-[var(--mt-red)] px-5 text-[13px] text-white hover:bg-[var(--mt-red)]/90">立即购买</Button></div></footer>
    <Sheet open={selectorOpen} onOpenChange={setSelectorOpen}>
      <SheetContent side="bottom" data-testid="specification-sheet" className="moutai-modal mx-auto max-h-[88dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[4px] border-[var(--mt-line)] bg-[var(--mt-paper)] px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-6 text-[var(--mt-ink)]">
        <SheetHeader className="mb-5 p-0 pr-6 text-left"><div className="flex items-center gap-3"><img src={MOUTAI_THUMB} alt="飞天茅台产品主视觉" className="h-[70px] w-[58px] rounded-[4px] object-cover object-center" /><div><SheetTitle className="font-serif text-[20px]">选择规格</SheetTitle><SheetDescription className="mt-1 text-[11px] text-[var(--mt-muted)]">飞天茅台 · 53%vol · 500mL / 瓶</SheetDescription></div></div></SheetHeader>
        <YearAndQuantity year={year} quantity={quantity} selected={yearSelected} setYear={chooseYear} setQuantity={setQuantity} onSource={() => setSourceOpen(true)} rate={usdtCnyRate} product={product} />
        <Button type="button" data-testid="specification-next" className="mt-5 h-11 w-full rounded-[4px] bg-[var(--mt-red)] text-white hover:bg-[var(--mt-red)]/90" onClick={openQuote} disabled={!isAdmin || !catalogReady || !yearSelected}>{!yearSelected ? '请先选择生产年份' : totalCny === null ? '咨询客服' : '下一步：确认订单'}</Button>
      </SheetContent>
    </Sheet>
    <Dialog open={sourceOpen} onOpenChange={setSourceOpen}><DialogContent className="moutai-modal w-[calc(100%-2rem)] max-w-[420px] rounded-[14px] border-[var(--mt-line)] bg-[var(--mt-paper)] text-[var(--mt-ink)]"><DialogHeader><DialogTitle className="font-serif text-[21px]">价格参考与资料出处</DialogTitle><DialogDescription className="text-[11px] text-[var(--mt-muted)]">查询日期：{PRICE_CHECKED_AT} · 人民币 · 单瓶500mL</DialogDescription></DialogHeader><div className="space-y-4 text-[12px] leading-relaxed"><div><h3 className="mb-1 font-semibold">{year} 生产年份</h3>{sku.priceCny !== null ? <><p className="text-[var(--mt-red)]">参考价 ¥{money(sku.priceCny)} / 瓶</p><p className="mt-1 text-[var(--mt-muted)]">{sku.sourceName}。{sku.condition}</p><a className="mt-2 inline-flex items-center gap-1 border-b border-dashed border-current" href={sku.sourceUrl} target="_blank" rel="noopener noreferrer">查看原始报价页<ExternalLink className="h-3 w-3" /></a></> : <p className="text-[var(--mt-muted)]">暂未获得可核实的对应年份报价，不套用其他年份价格。</p>}</div><div className="border-t border-[var(--mt-line)] pt-3"><h3 className="mb-1 font-semibold">折算遵循平台汇率</h3><p className="text-[var(--mt-muted)]">1 USDT = 1 USD，按真实 USD/CNY 计算 U 等值。商品页折算供参考，钱包支付使用单独的真实报价快照；正式提交前平台会重新核验报价及可用余额。无有效汇率不显示零金额或固定汇率。</p></div><div className="border-t border-[var(--mt-line)] pt-3"><h3 className="mb-1 font-semibold">参考价不是本站销售价</h3><p className="text-[var(--mt-muted)]">不未标价年份请联系米伴客服咨询；价格以米伴页面为准。</p></div><a className="inline-flex items-center gap-1 border-b border-dashed border-current" href={OFFICIAL_SOURCE} target="_blank" rel="noopener noreferrer">茅台官方产品规格<ExternalLink className="h-3 w-3" /></a></div></DialogContent></Dialog>
    <Sheet open={quoteOpen} onOpenChange={setQuoteOpen}>
      <SheetContent side="bottom" data-testid="quote-sheet" className="moutai-modal mx-auto block max-h-[92dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[4px] border-[var(--mt-line)] bg-[var(--mt-paper)] px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-6 text-[var(--mt-ink)]">
        <SheetHeader data-testid="quote-header" className="mb-5 p-0 pr-6 text-left">
          <SheetTitle className="font-serif text-[22px] leading-8">确认订单</SheetTitle>
          <SheetDescription data-testid="quote-specification" className="text-[11px] leading-5 text-[var(--mt-muted)]">飞天茅台 · {year} 年 · 53度500mL · {quantity} 瓶</SheetDescription>
        </SheetHeader>
        <div data-testid="quote-summary" className="mb-5 min-w-0 border-b border-[var(--mt-line)] pb-4">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <span data-testid="quote-total-label" className="shrink-0 pt-1 text-[12px] leading-5">参考合计</span>
            <div className="min-w-0 max-w-full text-right">
              <strong className="block break-all text-[25px] leading-9 tabular-nums text-[var(--mt-red)]" data-testid="quote-total">{totalCny === null ? '咨询客服' : totalU ? `${totalU} U` : '汇率待查询'}</strong>
              <p data-testid="quote-total-cny" className="mt-1 break-all text-[11px] leading-5 text-[var(--mt-muted)]">{totalCny !== null ? `≈ ¥${money(totalCny)}` : '价格待核实'}</p>
            </div>
          </div>
        </div>
        {product && <MibanProductShippingConfirmation products={[product]} acknowledged={false} className="mb-4 text-[var(--mt-muted)]" accent="#9E2528" />}
        {quoteOpen && catalogReady && isAdmin && yearSelected && totalCny !== null && (onCheckout ? <Button type="button" data-testid="moutai-checkout" onClick={submitCheckout} className="h-11 w-full rounded-[4px] bg-[var(--mt-red)] text-[13px] text-white hover:bg-[var(--mt-red)]/90">去下单 · 选择收货地址并支付</Button> : renderPayment ? renderPayment(totalCny) : null)}
        <div className="mt-5 grid grid-cols-2 gap-2"><Button type="button" data-testid="edit-specification" onClick={editSpecification} variant="outline" className="h-11 rounded-[4px] border-[var(--mt-line)] bg-transparent text-[var(--mt-ink)]">修改规格</Button><Button type="button" onClick={() => setQuoteOpen(false)} className="h-11 rounded-[4px] bg-[var(--mt-red)] text-white hover:bg-[var(--mt-red)]/90">返回商品页</Button></div>
      </SheetContent>
    </Sheet>
    <Dialog open={consultOpen} onOpenChange={setConsultOpen}><DialogContent className="moutai-modal w-[calc(100%-2rem)] max-w-[420px] rounded-[14px] border-[var(--mt-line)] bg-[var(--mt-paper)] text-[var(--mt-ink)]"><DialogHeader><DialogTitle className="font-serif text-[20px]">{year} 年 · 咨询客服</DialogTitle><DialogDescription className="text-[12px] leading-6 text-[var(--mt-muted)]">该年份暂未标价，请联系米伴客服咨询价格与库存；确认价格后由工作人员协助下单。整箱 6 瓶，每单最多 6 瓶。</DialogDescription></DialogHeader><Button type="button" onClick={() => setConsultOpen(false)} className="h-11 rounded-[4px] bg-[var(--mt-red)] text-white hover:bg-[var(--mt-red)]/90">知道了</Button></DialogContent></Dialog>
  </main>;
}
