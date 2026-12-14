import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, ChevronRight, MapPin, ShieldCheck, Wallet } from "lucide-react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { amwayProducts } from "@shared/amway-products";
import { useMibanMixedPayment, MibanWalletAvailableSummary } from "../miban/MibanMixedPayment";
import { clearAmwayCart, readAmwayCart, updateAmwayCartItem, removeAmwayCartItem, type AmwayCartItem } from "./amway-cart";
import "./amway-account.css";

type Address = {
  id: number;
  name?: string | null;
  phone?: string | null;
  province?: string | null;
  city?: string | null;
  district?: string | null;
  detail?: string | null;
};

function formatAddress(address: Address | null) {
  if (!address) return "";
  return `${address.province || ""}${address.city && address.city !== address.province ? address.city : ""}${address.district || ""}${address.detail || ""}`;
}

function cny(value: number) {
  return `¥${value.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function AmwayCheckout() {
  const [, navigate] = useLocation();
  const [items, setItems] = useState<AmwayCartItem[]>(() => readAmwayCart());
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [buyerNote, setBuyerNote] = useState("");
  const me = trpc.auth.me.useQuery(undefined, { retry: 1 });
  const addresses = trpc.address.list.useQuery(undefined, { enabled: Boolean(me.data), retry: 1 });

  useEffect(() => {
    document.title = "确认订单 · 链上安利";
    const sync = () => setItems(readAmwayCart());
    window.addEventListener("amway-cart-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("amway-cart-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const lines = useMemo(() => {
    return items.flatMap((item) => {
      const product = amwayProducts.find((row) => row.skuCode === item.skuCode);
      const sku = product?.skus.find((row) => row.id === item.skuId && row.active);
      if (!product || !sku) return [];
      return [{
        ...item,
        product,
        sku,
        subtotal: sku.priceCny * item.qty,
      }];
    });
  }, [items]);

  const total = lines.reduce((sum, line) => sum + line.subtotal, 0);
  const walletPayment = useMibanMixedPayment(total, total > 0 && Boolean(me.data));
  const payableUsdt = total > 0 && Number.isFinite(walletPayment.usdtCnyRate) && walletPayment.usdtCnyRate > 0
    ? (total / walletPayment.usdtCnyRate).toFixed(2)
    : "--";

  const addressList = (addresses.data || []) as Address[];
  const selectedAddress = addressList.find((row) => String(row.id) === selectedAddressId) || addressList[0] || null;

  const createOrder = trpc.amway.orders.create.useMutation({
    onSuccess: (data) => {
      clearAmwayCart();
      toast.success(`支付成功，订单号 ${data.orderNo}`);
      navigate(`/p/proj_6nbd4c/orders?submitted=${encodeURIComponent(data.orderNo)}`);
    },
    onError: (error) => toast.error(error.message || "安利订单创建失败"),
  });

  const submit = async () => {
    if (!me.data) {
      toast.error("请先登录安利账户");
      navigate("/login");
      return;
    }
    if (!lines.length) return toast.error("购物车为空，请先选择商品");
    if (!selectedAddress) return toast.error("请先添加收货地址");
    const receiverName = String(selectedAddress.name || "").trim();
    const receiverPhone = String(selectedAddress.phone || "").trim();
    const receiverAddress = formatAddress(selectedAddress).trim();
    if (!receiverName) return toast.error("收货人姓名缺失，请重新选择地址");
    if (!/^[0-9+\-\s]{5,30}$/.test(receiverPhone)) return toast.error("联系电话格式不正确");
    if (receiverAddress.length < 5) return toast.error("详细收货地址不完整");
    if (!walletPayment.canPay) return toast.error("安利钱包可用余额不足，请先充值");
    const prepared = await walletPayment.preparePayment();
    if (!prepared) return toast.message("支付报价已更新，请再确认一次");
    createOrder.mutate({
      items: lines.map((line) => ({ skuCode: line.product.skuCode, skuId: line.sku.id, qty: line.qty })),
      receiverName,
      receiverPhone,
      receiverAddress,
      buyerNote: buyerNote.trim(),
      paymentAssets: prepared.paymentAssets,
      paymentQuoteToken: prepared.paymentQuoteToken,
    });
  };

  return (
    <div className="amway-account-page amway-checkout-page">
      <header className="amway-account-topbar">
        <button type="button" onClick={() => navigate("/p/proj_6nbd4c")} aria-label="返回链上安利首页"><ArrowLeft /></button>
        <span>确认订单</span>
        <span className="amway-topbar-spacer" />
      </header>

      <main className="amway-account-main">
        <section className="amway-card amway-checkout-card">
          <div className="amway-section-head">
            <h2>商品清单</h2>
            <span>共 {lines.reduce((sum, line) => sum + line.qty, 0)} 件</span>
          </div>
          {lines.length ? lines.map((line) => (
            <div className="amway-checkout-line" key={`${line.product.skuCode}-${line.sku.id}`}>
              <img src={line.product.listImage ?? line.product.cardImage} alt={line.product.name} />
              <div className="amway-checkout-line-main">
                <strong>{line.product.name}</strong>
                <span>{line.sku.name}</span>
                <div className="amway-checkout-line-bottom">
                  <b>{cny(line.sku.priceCny)}</b>
                  <div className="amway-qty">
                    <button type="button" onClick={() => setItems(updateAmwayCartItem(line.product.skuCode, line.sku.id, line.qty - 1))} aria-label="减少数量">−</button>
                    <span>{line.qty}</span>
                    <button type="button" onClick={() => setItems(updateAmwayCartItem(line.product.skuCode, line.sku.id, Math.min(line.qty + 1, line.sku.maxPurchaseQty)))} aria-label="增加数量">+</button>
                  </div>
                </div>
              </div>
              <button type="button" className="amway-line-remove" onClick={() => setItems(removeAmwayCartItem(line.product.skuCode, line.sku.id))}>移除</button>
            </div>
          )) : (
            <div className="amway-empty-cart">
              <p>购物车还是空的</p>
              <button type="button" onClick={() => navigate("/p/proj_6nbd4c")}>去链上安利挑一件</button>
            </div>
          )}
        </section>

        <section className="amway-card">
          <div className="amway-section-head">
            <h2>收货地址</h2>
            <button type="button" onClick={() => navigate("/p/proj_6nbd4c/address?from=checkout")}>管理地址 <ChevronRight /></button>
          </div>
          {addresses.isLoading ? <p className="amway-muted">正在读取地址…</p> : null}
          {!addresses.isLoading && !addressList.length ? (
            <button type="button" className="amway-add-address" onClick={() => navigate("/p/proj_6nbd4c/address?from=checkout")}>
              <MapPin /> 添加收货地址
            </button>
          ) : null}
          <div className="amway-address-list">
            {addressList.map((address) => {
              const active = selectedAddress?.id === address.id;
              return (
                <button
                  type="button"
                  key={address.id}
                  className={`amway-address-card ${active ? "is-active" : ""}`}
                  onClick={() => setSelectedAddressId(String(address.id))}
                >
                  <span className="amway-address-check">{active ? <Check /> : null}</span>
                  <span className="amway-address-main">
                    <strong>{address.name} <small>{address.phone}</small></strong>
                    <span>{formatAddress(address)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {lines.length > 0 ? (
          <section className="amway-card">
            <div className="amway-section-head">
              <h2>钱包付款</h2>
              <span className="amway-safe"><ShieldCheck /> 同账户实时扣款</span>
            </div>
            <MibanWalletAvailableSummary payment={walletPayment} accent="#1F5C3F" compact />
            {!walletPayment.ready || !walletPayment.canPay ? (
              <div className="amway-pay-warning">
                <span>{walletPayment.statusMessage}</span>
                <button type="button" onClick={() => navigate("/p/proj_6nbd4c/wallet")}>去钱包充值</button>
              </div>
            ) : null}
          </section>
        ) : null}

        <section className="amway-card">
          <div className="amway-section-head"><h2>订单备注</h2><span>选填</span></div>
          <textarea value={buyerNote} onChange={(event) => setBuyerNote(event.target.value)} placeholder="如需指定配送时间，可在这里留言" maxLength={500} />
        </section>

        <section className="amway-total-card">
          <div>
            <span>应付合计</span>
            <strong>{cny(total)}</strong>
            <small>需支付 {payableUsdt} U</small>
          </div>
          <button type="button" onClick={() => void submit()} disabled={createOrder.isPending || walletPayment.refreshing || !lines.length || !walletPayment.canPay}>
            <Wallet />
            {createOrder.isPending ? "支付中…" : "钱包支付"}
          </button>
        </section>
      </main>
    </div>
  );
}
