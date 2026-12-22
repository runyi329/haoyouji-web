/**
 * 奢贝美容院 - 购物车与确认订单
 * 路径: /beauty/cart
 * 收货地址复用米伴地址簿，付款使用全局智能钱包（USDT 多链 + 人民币余额），
 * 下单后订单写入统一订单中心。
 */
import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { useLocation } from "wouter";
import { Check, MapPin, Minus, Plus, ShoppingBag, Trash2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { useMibanMixedPayment, MibanWalletAvailableSummary } from "../miban/MibanMixedPayment";
import { BEAUTY_UI, BeautyPrimaryButton, BeautySection, BeautyShopTopBar, beautyCny } from "./beauty-shop-ui";

type Address = {
  id: number | string;
  name?: string | null;
  phone?: string | null;
  province?: string | null;
  city?: string | null;
  district?: string | null;
  detail?: string | null;
};

function formatAddress(address: Address | null) {
  if (!address) return "";
  const city = address.city && address.city !== address.province ? address.city : "";
  return `${address.province || ""}${city}${address.district || ""}${address.detail || ""}`;
}

export default function BeautyCart() {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery(undefined, { retry: 1 });
  const cartQuery = trpc.beauty.shop.getCart.useQuery();
  const addresses = trpc.address.list.useQuery(undefined, { enabled: Boolean(me.data), retry: 1 });
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [buyerNote, setBuyerNote] = useState("");
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [draft, setDraft] = useState({ name: "", phone: "", province: "", city: "", district: "", detail: "" });

  const cartItems = cartQuery.data ?? [];
  const availableItems = cartItems.filter((item) => item.available);
  const total = availableItems.reduce((sum, item) => sum + Number(item.productPrice || 0) * Number(item.quantity || 0), 0);
  const itemCount = availableItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0);

  const walletPayment = useMibanMixedPayment(total, total > 0 && Boolean(me.data));
  const payableUsdt = total > 0 && Number.isFinite(walletPayment.usdtCnyRate) && walletPayment.usdtCnyRate > 0
    ? (total / walletPayment.usdtCnyRate).toFixed(2)
    : "--";

  const addressList = (addresses.data || []) as Address[];
  const selectedAddress = addressList.find((row) => String(row.id) === selectedAddressId) || addressList[0] || null;

  const updateCart = trpc.beauty.shop.updateCartItem.useMutation({
    onSuccess: () => utils.beauty.shop.getCart.invalidate(),
    onError: (err) => toast.error(err.message || "更新失败"),
  });
  const removeCart = trpc.beauty.shop.removeCartItem.useMutation({
    onSuccess: () => utils.beauty.shop.getCart.invalidate(),
    onError: (err) => toast.error(err.message || "删除失败"),
  });
  const addAddress = trpc.address.add.useMutation({
    onSuccess: async () => {
      toast.success("地址已保存");
      setShowAddressForm(false);
      setDraft({ name: "", phone: "", province: "", city: "", district: "", detail: "" });
      await utils.address.list.invalidate();
    },
    onError: (err) => toast.error(err.message || "地址保存失败"),
  });
  const createOrder = trpc.beauty.shop.order.create.useMutation({
    onSuccess: (data) => {
      utils.beauty.shop.getCart.invalidate();
      toast.success(`支付成功，订单号 ${data.orderNo}`);
      navigate(`/beauty/orders?submitted=${encodeURIComponent(data.orderNo)}`);
    },
    onError: (err) => toast.error(err.message || "下单失败"),
  });

  const summaryLines = useMemo(
    () => availableItems.map((item) => ({ label: item.productName, value: `${item.quantity} × ${beautyCny(item.productPrice)}` })),
    [availableItems]
  );

  const saveAddress = () => {
    if (!draft.name.trim()) return toast.error("请填写收货人");
    if (!/^[0-9+\-\s]{5,30}$/.test(draft.phone.trim())) return toast.error("请填写正确的联系电话");
    if (!draft.province.trim() || !draft.city.trim()) return toast.error("请填写省份与城市");
    if (draft.detail.trim().length < 5) return toast.error("详细地址不完整");
    addAddress.mutate({ ...draft, label: "家" });
  };

  const submit = async () => {
    if (!me.data) {
      toast.error("请先登录");
      navigate("/login");
      return;
    }
    if (!availableItems.length) return toast.error("购物车为空，请先选择商品");
    if (!selectedAddress) return toast.error("请先添加收货地址");
    const receiverName = String(selectedAddress.name || "").trim();
    const receiverPhone = String(selectedAddress.phone || "").trim();
    const receiverAddress = formatAddress(selectedAddress).trim();
    if (!receiverName) return toast.error("收货人姓名缺失，请重新选择地址");
    if (!/^[0-9+\-\s]{5,30}$/.test(receiverPhone)) return toast.error("联系电话格式不正确");
    if (receiverAddress.length < 5) return toast.error("详细收货地址不完整");
    if (!walletPayment.canPay) return toast.error("钱包可用余额不足，请先充值");
    const prepared = await walletPayment.preparePayment();
    if (!prepared) return toast.message("支付报价已更新，请再确认一次");
    createOrder.mutate({
      items: availableItems.map((item) => ({ productKey: item.productKey, skuId: item.skuId, qty: Number(item.quantity) })),
      receiverName,
      receiverPhone,
      receiverAddress,
      buyerNote: buyerNote.trim(),
      paymentAssets: prepared.paymentAssets,
      paymentQuoteToken: prepared.paymentQuoteToken,
    });
  };

  const busy = createOrder.isPending || walletPayment.refreshing;
  const inputStyle = { borderColor: BEAUTY_UI.line, background: "#FFFFFF", color: BEAUTY_UI.ink } as const;
  const field = "h-10 w-full rounded-lg border px-3 text-[13px] outline-none placeholder:text-[#A39B92] focus:border-[#17130F]";

  return (
    <div className="min-h-screen pb-32" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
      <BeautyShopTopBar title="确认订单" subtitle="CHECKOUT" onBack={() => navigate("/beauty/shop")} />

      <div className="mx-auto max-w-lg">
        {cartQuery.isLoading ? (
          <div className="py-16 text-center text-[13px]" style={{ color: BEAUTY_UI.faint }}>加载中...</div>
        ) : cartItems.length === 0 ? (
          <div className="flex flex-col items-center py-20">
            <ShoppingBag className="h-12 w-12" strokeWidth={1} style={{ color: "#D6CFC6" }} />
            <p className="mt-3 text-[13px]" style={{ color: BEAUTY_UI.faint }}>购物车是空的</p>
            <div className="mt-5 w-40">
              <BeautyPrimaryButton onClick={() => navigate("/beauty/shop")}>去挑选商品</BeautyPrimaryButton>
            </div>
          </div>
        ) : (
          <>
            <BeautySection title="商品清单" extra={<span className="text-[11px]" style={{ color: BEAUTY_UI.faint }}>共 {itemCount} 件</span>}>
              <div className="divide-y" style={{ borderColor: BEAUTY_UI.line }}>
                {cartItems.map((item) => (
                  <div key={item.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md" style={{ background: "#F1EEE9" }}>
                      {item.productImageUrl ? (
                        <img src={item.productImageUrl} alt={item.productName || ""} className="h-full w-full object-cover" />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-[13px] font-medium leading-[17px]" style={{ color: BEAUTY_UI.ink }}>{item.productName}</p>
                      {item.productSpec ? <p className="mt-0.5 text-[11px]" style={{ color: BEAUTY_UI.faint }}>{item.productSpec}</p> : null}
                      {!item.available ? <p className="mt-0.5 text-[11px]" style={{ color: BEAUTY_UI.accent }}>已下架，请移除</p> : null}
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-[14px] font-semibold" style={{ color: BEAUTY_UI.accent }}>{beautyCny(item.productPrice)}</span>
                        <div className="flex items-center gap-1.5">
                          {item.available ? (
                            <>
                              <button
                                type="button"
                                aria-label="减少数量"
                                onClick={() => (item.quantity > 1
                                  ? updateCart.mutate({ id: item.id, quantity: item.quantity - 1 })
                                  : removeCart.mutate({ id: item.id }))}
                                className="flex h-6 w-6 items-center justify-center rounded-full border"
                                style={{ borderColor: BEAUTY_UI.line }}
                              >
                                <Minus className="h-3 w-3" strokeWidth={1.6} />
                              </button>
                              <span className="w-5 text-center text-[13px] font-medium">{item.quantity}</span>
                              <button
                                type="button"
                                aria-label="增加数量"
                                disabled={item.quantity >= item.maxPurchaseQty}
                                onClick={() => updateCart.mutate({ id: item.id, quantity: item.quantity + 1 })}
                                className="flex h-6 w-6 items-center justify-center rounded-full disabled:opacity-40"
                                style={{ background: BEAUTY_UI.ink }}
                              >
                                <Plus className="h-3 w-3 text-white" strokeWidth={1.6} />
                              </button>
                            </>
                          ) : null}
                          <button
                            type="button"
                            aria-label="移除"
                            onClick={() => removeCart.mutate({ id: item.id })}
                            className="ml-1 flex h-6 w-6 items-center justify-center"
                            style={{ color: BEAUTY_UI.faint }}
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.4} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </BeautySection>

            <BeautySection
              title="收货地址"
              extra={
                <button type="button" className="text-[12px] font-medium" style={{ color: BEAUTY_UI.accent }} onClick={() => setShowAddressForm((v) => !v)}>
                  {showAddressForm ? "收起" : "新增地址"}
                </button>
              }
            >
              {showAddressForm ? (
                <div className="mb-3 grid gap-2 rounded-lg p-3" style={{ background: "#FAF8F5", border: `1px solid ${BEAUTY_UI.line}` }}>
                  <div className="grid grid-cols-2 gap-2">
                    <input className={field} style={inputStyle} placeholder="收货人" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                    <input className={field} style={inputStyle} placeholder="联系电话" inputMode="tel" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input className={field} style={inputStyle} placeholder="省份" value={draft.province} onChange={(e) => setDraft({ ...draft, province: e.target.value })} />
                    <input className={field} style={inputStyle} placeholder="城市" value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} />
                    <input className={field} style={inputStyle} placeholder="区县" value={draft.district} onChange={(e) => setDraft({ ...draft, district: e.target.value })} />
                  </div>
                  <input className={field} style={inputStyle} placeholder="街道、楼栋、门牌号" value={draft.detail} onChange={(e) => setDraft({ ...draft, detail: e.target.value })} />
                  <div className="pt-1">
                    <BeautyPrimaryButton onClick={saveAddress} disabled={addAddress.isPending}>{addAddress.isPending ? "保存中..." : "保存地址"}</BeautyPrimaryButton>
                  </div>
                </div>
              ) : null}

              {addresses.isLoading ? <p className="text-[12px]" style={{ color: BEAUTY_UI.faint }}>正在读取地址...</p> : null}
              {!addresses.isLoading && !addressList.length ? (
                <button
                  type="button"
                  onClick={() => setShowAddressForm(true)}
                  className="flex w-full items-center gap-2 rounded-lg border border-dashed px-3 py-3 text-[13px]"
                  style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
                >
                  <MapPin className="h-4 w-4" strokeWidth={1.4} /> 添加收货地址
                </button>
              ) : null}
              <div className="grid gap-2">
                {addressList.map((address) => {
                  const active = selectedAddress?.id === address.id;
                  return (
                    <button
                      key={String(address.id)}
                      type="button"
                      onClick={() => setSelectedAddressId(String(address.id))}
                      className="flex items-start gap-3 rounded-lg border px-3 py-2.5 text-left"
                      style={{
                        borderColor: active ? BEAUTY_UI.ink : BEAUTY_UI.line,
                        boxShadow: active ? `inset 0 0 0 1px ${BEAUTY_UI.ink}` : undefined,
                      }}
                    >
                      <span
                        className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border"
                        style={{ borderColor: active ? BEAUTY_UI.ink : BEAUTY_UI.line, background: active ? BEAUTY_UI.ink : "#FFFFFF" }}
                      >
                        {active ? <Check className="h-3 w-3 text-white" strokeWidth={2} /> : null}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[13px] font-medium" style={{ color: BEAUTY_UI.ink }}>
                          {address.name} <span className="ml-1 text-[12px] font-normal" style={{ color: BEAUTY_UI.sub }}>{address.phone}</span>
                        </span>
                        <span className="mt-0.5 block text-[12px] leading-snug" style={{ color: BEAUTY_UI.sub }}>{formatAddress(address)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </BeautySection>

            <BeautySection title="钱包付款" extra={<span className="text-[11px]" style={{ color: BEAUTY_UI.faint }}>同账户实时扣款</span>}>
              <MibanWalletAvailableSummary payment={walletPayment} accent={BEAUTY_UI.accent} compact />
              {!walletPayment.ready || !walletPayment.canPay ? (
                <p className="mt-2 text-[12px]" style={{ color: BEAUTY_UI.accent }}>{walletPayment.statusMessage}</p>
              ) : null}
            </BeautySection>

            <BeautySection title="订单备注" extra={<span className="text-[11px]" style={{ color: BEAUTY_UI.faint }}>选填</span>}>
              <textarea
                value={buyerNote}
                onChange={(event) => setBuyerNote(event.target.value)}
                placeholder="到店使用时间、护理偏好等，可在这里留言"
                maxLength={500}
                rows={2}
                className="w-full resize-none rounded-lg border px-3 py-2 text-[13px] outline-none placeholder:text-[#A39B92] focus:border-[#17130F]"
                style={inputStyle}
              />
            </BeautySection>

            {summaryLines.length > 0 ? (
              <div className="mt-3 border-t bg-white px-4 py-3" style={{ borderColor: BEAUTY_UI.line }}>
                {summaryLines.map((line) => (
                  <div key={line.label} className="flex justify-between py-0.5 text-[12px]" style={{ color: BEAUTY_UI.sub }}>
                    <span className="truncate pr-3">{line.label}</span>
                    <span className="shrink-0">{line.value}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>

      {cartItems.length > 0 && availableItems.length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t" style={{ background: "rgba(255,255,255,0.96)", borderColor: BEAUTY_UI.line, backdropFilter: "blur(12px)" }}>
          <div className="mx-auto flex max-w-lg items-center gap-3 px-4 pb-[max(env(safe-area-inset-bottom),10px)] pt-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px]" style={{ color: BEAUTY_UI.sub }}>应付</span>
                <span className="text-[20px] font-semibold" style={{ color: BEAUTY_UI.accent }}>{beautyCny(total)}</span>
              </div>
              <div className="text-[10px]" style={{ color: BEAUTY_UI.faint }}>约 {payableUsdt} USDT</div>
            </div>
            <div className="w-40">
              <BeautyPrimaryButton onClick={() => void submit()} disabled={busy || !walletPayment.canPay}>
                <Wallet className="h-4 w-4" strokeWidth={1.6} />
                {createOrder.isPending ? "支付中..." : "钱包支付"}
              </BeautyPrimaryButton>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
