import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { ChevronRight, MapPin, Minus, Plus, ReceiptText, Trash2, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { BottomNav, Button, EmptyState, Field, Loading, PageShell, TopBar, inputStyle } from "./WangkaUi";
import { useWangkaCart } from "./WangkaCart";
import { money, WK, wkPath } from "./wangka-theme";
import AddressBook from "../miban/AddressBook";
import { MibanWalletAvailableSummary, useMibanMixedPayment } from "../miban/MibanMixedPayment";

type CartLine = {
  productKey: string;
  skuId: string;
  qty: number;
  title: string;
  skuName: string;
  image: string;
  priceCny: number;
  unitLabel: string;
  stockQty: number;
  isActive: boolean;
  maxPurchaseQty: number;
};

function useCartLines() {
  const cart = useWangkaCart();
  const products = trpc.wangka.products.list.useQuery(undefined, { retry: 1 });
  const lines = useMemo<CartLine[]>(() => {
    if (!products.data) return [];
    return cart.items.flatMap((item) => {
      const product = products.data.find((entry) => entry.key === item.productKey);
      const sku = product?.skus.find((entry) => entry.id === item.skuId);
      if (!product || !sku) return [];
      return [{
        productKey: product.key,
        skuId: sku.id,
        qty: item.qty,
        title: product.title,
        skuName: sku.name,
        image: sku.image || product.image,
        priceCny: sku.priceCny,
        unitLabel: sku.unitLabel,
        stockQty: sku.stockQty,
        isActive: sku.isActive && product.status === "on_sale",
        maxPurchaseQty: sku.maxPurchaseQty,
      }];
    });
  }, [cart.items, products.data]);
  const total = lines.reduce((sum, line) => sum + (line.isActive ? line.priceCny * line.qty : 0), 0);
  return { cart, products, lines, total };
}

export function WangkaCartPage() {
  const [, navigate] = useLocation();
  const { cart, products, lines, total } = useCartLines();

  return (
    <PageShell className="pb-[150px]">
      <TopBar title="购物车" />
      <main className="px-4 pt-3">
        {products.isLoading ? (
          <Loading text="正在读取购物车…" />
        ) : lines.length === 0 ? (
          <EmptyState
            title="购物车还是空的"
            description="去挑一罐旺咔主食罐，给毛孩子认真准备一餐。"
            action={<Button onClick={() => navigate(wkPath())}>去逛逛</Button>}
          />
        ) : (
          <div className="space-y-2.5">
            {lines.map((line) => (
              <div key={`${line.productKey}-${line.skuId}`} className="rounded-[22px] p-3" style={{ background: WK.paper }}>
                <div className="flex gap-3">
                  <img src={line.image} alt={line.title} className="h-[84px] w-[84px] shrink-0 rounded-2xl object-cover" style={{ background: WK.primarySoft }} />
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <h3 className="truncate text-[13px] font-bold" style={{ color: WK.ink }}>{line.title}</h3>
                      <p className="mt-0.5 text-[10px]" style={{ color: WK.muted }}>{line.skuName}</p>
                      {!line.isActive ? <p className="mt-1 text-[10px]" style={{ color: WK.danger }}>商品已下架</p> : null}
                    </div>
                    <div className="flex items-end justify-between">
                      <span className="text-[16px] font-black" style={{ color: WK.primary }}>{money(line.priceCny)}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => cart.update(line.productKey, line.skuId, line.qty - 1)}
                          className="grid h-7 w-7 place-items-center rounded-full"
                          style={{ background: "#F6EFF2", color: WK.text }}
                          aria-label="减少数量"
                        >
                          <Minus size={12} />
                        </button>
                        <span className="w-6 text-center text-[13px] font-bold" style={{ color: WK.ink }}>{line.qty}</span>
                        <button
                          type="button"
                          onClick={() => cart.update(line.productKey, line.skuId, Math.min(line.qty + 1, line.maxPurchaseQty, Math.max(1, line.stockQty)))}
                          className="grid h-7 w-7 place-items-center rounded-full"
                          style={{ background: WK.primarySoft, color: WK.primary }}
                          aria-label="增加数量"
                        >
                          <Plus size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => cart.remove(line.productKey, line.skuId)}
                          className="ml-1 grid h-7 w-7 place-items-center rounded-full"
                          style={{ background: WK.dangerSoft, color: WK.danger }}
                          aria-label="移除"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {lines.length > 0 ? (
        <div className="fixed inset-x-0 bottom-[64px] z-30 border-t px-4 py-3" style={{ background: "rgba(255,249,243,0.97)", borderColor: WK.line, backdropFilter: "blur(14px)" }}>
          <div className="mx-auto flex max-w-md items-center justify-between gap-3">
            <div>
              <div className="text-[10px]" style={{ color: WK.muted }}>合计</div>
              <div className="text-[20px] font-black" style={{ color: WK.primary }}>{money(total)}</div>
            </div>
            <Button
              onClick={() => {
                if (!lines.some((line) => line.isActive)) {
                  toast.error("购物车里的商品暂不可购买");
                  return;
                }
                navigate(wkPath("/checkout"));
              }}
              className="min-w-32"
            >
              去结算
            </Button>
          </div>
        </div>
      ) : null}
      <BottomNav active="home" />
    </PageShell>
  );
}

type WangkaAddress = {
  id: string | number;
  name: string;
  phone: string;
  province?: string;
  city?: string;
  district?: string;
  detail?: string;
  label?: string;
  is_default?: number | boolean;
};

function formatWangkaAddress(address: WangkaAddress | null) {
  if (!address) return "";
  return `${address.province || ""}${address.city && address.city !== address.province ? address.city : ""}${address.district || ""}${address.detail || ""}`;
}

export function WangkaCheckoutPage() {
  const [, navigate] = useLocation();
  const { cart, lines, total, products } = useCartLines();
  const context = trpc.wangka.myContext.useQuery(undefined, { retry: 1 });
  const addresses = trpc.address.list.useQuery(undefined, { retry: 1 });
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [showAddressBook, setShowAddressBook] = useState(false);
  const [buyerNote, setBuyerNote] = useState("");
  const [needInvoice, setNeedInvoice] = useState(false);
  const [invoiceType, setInvoiceType] = useState<"personal" | "company">("personal");
  const [invoiceTitle, setInvoiceTitle] = useState("");
  const [invoiceTaxNo, setInvoiceTaxNo] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"wallet" | "offline">("wallet");
  const walletPayment = useMibanMixedPayment(total, total > 0);
  const favorites = trpc.limitedProduct.invoiceFavorites.useQuery(undefined, { enabled: needInvoice, retry: 1 });
  const rememberInvoice = trpc.limitedProduct.rememberInvoice.useMutation();

  const addressList = (addresses.data || []) as WangkaAddress[];
  const selectedAddress =
    addressList.find((address) => String(address.id) === selectedAddressId) ||
    addressList.find((address) => Number(address.is_default) === 1) ||
    addressList[0] ||
    null;
  const receiverAddress = formatWangkaAddress(selectedAddress);
  const activeLines = lines.filter((line) => line.isActive);

  const createOrder = trpc.wangka.orders.create.useMutation({
    onSuccess: (data) => {
      if (needInvoice && invoiceTitle.trim()) {
        const request = invoiceType === "company"
          ? { type: "company" as const, title: invoiceTitle.trim(), taxNo: invoiceTaxNo.trim() }
          : { type: "personal" as const, title: invoiceTitle.trim() };
        rememberInvoice.mutate(request);
      }
      cart.clear();
      navigate(wkPath(`/orders/${data.id}?submitted=1`));
    },
    onError: (error) => toast.error(error.message || "下单失败"),
  });

  const submit = async () => {
    if (!selectedAddress) return toast.error("请选择收货地址");
    if (!selectedAddress.name?.trim()) return toast.error("收货人姓名缺失，请重新选择地址");
    if (!/^[0-9+\-\s]{5,20}$/.test(String(selectedAddress.phone || "").trim())) return toast.error("联系电话格式不正确，请检查地址簿");
    if (receiverAddress.trim().length < 5) return toast.error("详细收货地址不完整，请检查地址簿");
    let invoiceRequest: { type: "personal"; title: string } | { type: "company"; title: string; taxNo: string } | undefined;
    if (needInvoice) {
      if (!invoiceTitle.trim()) return toast.error("请填写发票抬头");
      if (invoiceType === "company" && !invoiceTaxNo.trim()) return toast.error("请填写公司税号");
      invoiceRequest = invoiceType === "company"
        ? { type: "company", title: invoiceTitle.trim(), taxNo: invoiceTaxNo.trim() }
        : { type: "personal", title: invoiceTitle.trim() };
    }
    if (!activeLines.length) return toast.error("没有可结算的商品");
    let walletPayload: { paymentAssets: { assetCode: string; amount: string }[]; paymentQuoteToken: string } | undefined;
    if (paymentMethod === "wallet") {
      if (!walletPayment.canPay) return toast.error("旺咔钱包可用余额不足，请充值或改用客服转账");
      const prepared = await walletPayment.preparePayment();
      if (!prepared) return toast.message("支付报价已更新，请再确认一次");
      walletPayload = {
        paymentAssets: prepared.paymentAssets,
        paymentQuoteToken: prepared.paymentQuoteToken,
      };
    }
    createOrder.mutate({
      items: activeLines.map((line) => ({ productKey: line.productKey, skuId: line.skuId, qty: line.qty })),
      receiverName: selectedAddress.name.trim(),
      receiverPhone: String(selectedAddress.phone).trim(),
      receiverAddress: receiverAddress.trim(),
      addressId: Number(selectedAddress.id) || undefined,
      invoiceRequest,
      buyerNote: buyerNote.trim(),
      ...walletPayload,
    });
  };

  return (
    <PageShell className="pb-10">
      <TopBar title="确认订单" />
      <main className="space-y-3 px-4 pt-3">
        {products.isLoading ? <Loading /> : null}

        {activeLines.length > 0 ? (
          <div className="rounded-[22px] p-4" style={{ background: WK.paper }}>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[13px] font-bold" style={{ color: WK.ink }}>商品清单</span>
              <span className="text-[10px]" style={{ color: WK.subtle }}>
                共 {activeLines.reduce((sum, line) => sum + line.qty, 0)} 件
              </span>
            </div>
            <div className="divide-y" style={{ borderColor: WK.line }}>
              {activeLines.map((line) => (
                <div key={`${line.productKey}-${line.skuId}`} className="flex items-center gap-3 py-2.5">
                  <img src={line.image} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" style={{ background: WK.primarySoft }} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-semibold" style={{ color: WK.ink }}>{line.title}</div>
                    <div className="mt-0.5 text-[10px]" style={{ color: WK.muted }}>{line.skuName}</div>
                    <div className="mt-1 text-[13px] font-bold" style={{ color: WK.text }}>{money(line.priceCny)}</div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => cart.update(line.productKey, line.skuId, line.qty - 1)}
                        className="grid h-7 w-7 place-items-center rounded-full"
                        style={{ background: "#F6EFF2", color: WK.text }}
                        aria-label="减少数量"
                      >
                        <Minus size={12} />
                      </button>
                      <span className="w-5 text-center text-[12px] font-bold" style={{ color: WK.ink }}>{line.qty}</span>
                      <button
                        type="button"
                        onClick={() => cart.update(line.productKey, line.skuId, Math.min(line.qty + 1, line.maxPurchaseQty, Math.max(1, line.stockQty)))}
                        className="grid h-7 w-7 place-items-center rounded-full"
                        style={{ background: WK.primarySoft, color: WK.primary }}
                        aria-label="增加数量"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => cart.remove(line.productKey, line.skuId)}
                      className="inline-flex items-center gap-0.5 text-[10px]"
                      style={{ color: WK.muted }}
                    >
                      <Trash2 size={10} /> 移除
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between border-t pt-3" style={{ borderColor: WK.line }}>
              <span className="text-[12px]" style={{ color: WK.muted }}>应付合计</span>
              <span className="text-[22px] font-black" style={{ color: WK.primary }}>{money(total)}</span>
            </div>
          </div>
        ) : null}

        <div className="rounded-[22px] p-4" style={{ background: WK.paper }}>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[13px] font-bold" style={{ color: WK.ink }}>收货地址</span>
            <button
              type="button"
              onClick={() => {
                if (addresses.isError) {
                  void addresses.refetch();
                  return;
                }
                setShowAddressBook(true);
              }}
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold"
              style={{ color: WK.primary }}
              aria-label="更换收货地址"
            >
              {addresses.isLoading
                ? "读取地址…"
                : addresses.isError
                  ? "重新读取"
                  : addressList.length > 0
                    ? `更换地址 · ${addressList.length} 个`
                    : "添加地址"}
              <ChevronRight size={13} />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowAddressBook(true)}
            className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left"
            style={{ background: WK.canvas }}
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ background: WK.primarySoft, color: WK.primary }}>
              <MapPin size={17} />
            </span>
            {addresses.isLoading ? (
              <span className="flex-1 text-[12px]" style={{ color: WK.muted }}>正在读取地址簿…</span>
            ) : selectedAddress ? (
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="text-[13px] font-bold" style={{ color: WK.ink }}>{selectedAddress.name}</span>
                  <span className="text-[11px]" style={{ color: WK.muted }}>{selectedAddress.phone}</span>
                  {selectedAddress.label ? (
                    <span className="rounded px-1 py-0.5 text-[9px]" style={{ background: WK.primarySoft, color: WK.primary }}>{selectedAddress.label}</span>
                  ) : null}
                </span>
                <span className="mt-1 block text-[11px] leading-5" style={{ color: WK.text }}>{receiverAddress}</span>
              </span>
            ) : (
              <span className="flex-1 text-[12px]" style={{ color: WK.muted }}>还没有收货地址，点击添加</span>
            )}
            <span className="flex shrink-0 items-center gap-0.5 text-[10px] font-semibold" style={{ color: WK.primary }}>
              {selectedAddress ? "更换" : "选择"}
              <ChevronRight size={14} style={{ color: WK.subtle }} />
            </span>
          </button>
          <div className="mt-3">
            <Field label="订单备注" hint="选填，例如希望的发货时间">
              <input style={inputStyle} value={buyerNote} onChange={(event) => setBuyerNote(event.target.value)} placeholder="选填" maxLength={200} />
            </Field>
          </div>
        </div>

        <div className="rounded-[22px] p-4" style={{ background: WK.paper }}>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[13px] font-bold" style={{ color: WK.ink }}>支付方式</span>
            <span className="text-[10px]" style={{ color: WK.subtle }}>旺咔钱包余额支付</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[
              { key: "wallet" as const, label: "旺咔钱包", hint: "余额支付" },
              { key: "offline" as const, label: "客服转账", hint: "转账后上传凭证" },
            ].map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setPaymentMethod(option.key)}
                className="rounded-2xl px-3 py-2.5 text-left"
                style={{
                  background: paymentMethod === option.key ? WK.primarySoft : WK.canvas,
                  border: `1px solid ${paymentMethod === option.key ? WK.primary : WK.line}`,
                }}
              >
                <span className="flex items-center gap-1.5 text-[12px] font-bold" style={{ color: paymentMethod === option.key ? WK.primary : WK.ink }}>
                  {option.key === "wallet" ? <Wallet size={14} /> : <ReceiptText size={14} />}
                  {option.label}
                </span>
                <span className="mt-0.5 block text-[9px]" style={{ color: WK.muted }}>{option.hint}</span>
              </button>
            ))}
          </div>
          {paymentMethod === "wallet" ? (
            <div className="mt-3 rounded-2xl px-3 py-3" style={{ background: "#FFFFFF", border: `1px solid ${WK.line}` }}>
              <MibanWalletAvailableSummary payment={walletPayment} accent={WK.primary} />
              <p className="mt-2 text-[10px] leading-5" style={{ color: WK.subtle }}>
                余额不足时可在「我的 - 旺咔钱包」充值后再支付；确认付款时会核验最新余额。
              </p>
            </div>
          ) : (
            <p className="mt-3 text-[11px] leading-5" style={{ color: WK.muted }}>
              提交订单后按订单详情里的说明转账并上传凭证，管理员确认收款后发货。
            </p>
          )}
        </div>

        <div className="rounded-[22px] p-4" style={{ background: WK.paper }}>
          <button type="button" onClick={() => setNeedInvoice(!needInvoice)} className="flex w-full items-center justify-between">
            <span className="flex items-center gap-2">
              <ReceiptText size={16} style={{ color: needInvoice ? WK.primary : WK.muted }} />
              <span className="text-[13px] font-bold" style={{ color: WK.ink }}>开具发票</span>
              <span className="text-[10px]" style={{ color: WK.subtle }}>选填，与米伴共用常用发票</span>
            </span>
            <span
              className="relative h-6 w-11 rounded-full transition-colors"
              style={{ background: needInvoice ? WK.primary : "#E8DDE1" }}
            >
              <span
                className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all"
                style={{ left: needInvoice ? 22 : 2 }}
              />
            </span>
          </button>
          {needInvoice ? (
            <div className="mt-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                {[
                  { key: "personal" as const, label: "个人 / 普票" },
                  { key: "company" as const, label: "公司 / 专票" },
                ].map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setInvoiceType(option.key)}
                    className="h-10 rounded-xl text-[12px] font-semibold"
                    style={{
                      background: invoiceType === option.key ? WK.primarySoft : "#FFFFFF",
                      color: invoiceType === option.key ? WK.primary : WK.muted,
                      border: `1px solid ${invoiceType === option.key ? WK.primary : WK.line}`,
                    }}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              {(favorites.data || []).length ? (
                <div className="flex flex-wrap gap-1.5">
                  {(favorites.data || []).slice(0, 4).map((favorite: any, index: number) => (
                    <button
                      key={`${favorite.title}-${index}`}
                      type="button"
                      onClick={() => {
                        setInvoiceType(favorite.type);
                        setInvoiceTitle(favorite.title);
                        setInvoiceTaxNo(favorite.type === "company" ? favorite.taxNo || "" : "");
                      }}
                      className="max-w-full truncate rounded-full px-2.5 py-1 text-[10px]"
                      style={{ background: WK.canvas, color: WK.text, border: `1px solid ${WK.line}` }}
                    >
                      {favorite.type === "company" ? "公司" : "个人"} · {favorite.title}
                    </button>
                  ))}
                </div>
              ) : null}
              <Field label="发票抬头">
                <input style={inputStyle} value={invoiceTitle} onChange={(event) => setInvoiceTitle(event.target.value)} placeholder={invoiceType === "company" ? "公司名称" : "个人姓名"} maxLength={200} />
              </Field>
              {invoiceType === "company" ? (
                <Field label="公司税号">
                  <input style={inputStyle} value={invoiceTaxNo} onChange={(event) => setInvoiceTaxNo(event.target.value)} placeholder="请填写纳税人识别号" maxLength={100} />
                </Field>
              ) : null}
              <p className="text-[10px]" style={{ color: WK.subtle }}>发票随货开具；如需电子发票，客服会在发货后联系您。</p>
            </div>
          ) : null}
        </div>

        <div className="rounded-[22px] px-4 py-3 text-[11px] leading-5" style={{ background: WK.warningSoft, color: WK.warning }}>
          {paymentMethod === "wallet"
            ? "余额支付成功后立即扣减共享库存；待发货前可在「我的订单」申请退款，款项原路退回旺咔钱包。"
            : "提交订单后，请按订单详情里的说明完成付款并上传凭证。管理员确认收款后安排发货。"}
        </div>

        <Button
          onClick={() => { void submit(); }}
          loading={createOrder.isPending || walletPayment.refreshing}
          disabled={activeLines.length === 0 || (paymentMethod === "wallet" && !walletPayment.canPay)}
          className="w-full"
        >
          {paymentMethod === "wallet" ? `余额支付 ${money(total)}` : "提交订单"}
        </Button>
        {context.data ? <div className="pb-4 text-center text-[10px]" style={{ color: WK.subtle }}>下单账号：{context.data.user.name}</div> : null}
      </main>

      {showAddressBook ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45" onClick={() => setShowAddressBook(false)}>
          <div className="max-h-[86vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-4 pb-6" onClick={(event) => event.stopPropagation()}>
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[15px] font-bold" style={{ color: WK.ink }}>选择收货地址</span>
                <p className="mt-0.5 text-[11px]" style={{ color: WK.muted }}>
                  {addresses.isLoading
                    ? "正在读取已保存地址…"
                    : addresses.isError
                      ? "地址读取失败，请点击下方重新加载"
                      : addressList.length > 0
                        ? `已保存 ${addressList.length} 个地址，点击即可用于本单`
                        : "还没有保存的地址，请先新增"}
                </p>
              </div>
              <button type="button" onClick={() => setShowAddressBook(false)} className="grid h-8 w-8 place-items-center rounded-full" style={{ background: WK.canvas }} aria-label="关闭">
                <X size={16} style={{ color: WK.muted }} />
              </button>
            </div>
            <AddressBook
              mode="select"
              selectedId={selectedAddress?.id}
              showSelectHeading={false}
              showSelectHint={false}
              onSelect={(address: any) => {
                setSelectedAddressId(String(address.id));
                setShowAddressBook(false);
              }}
            />
          </div>
        </div>
      ) : null}
    </PageShell>
  );
}
