import { ArrowLeft, CheckCircle2, Package, ReceiptText } from "lucide-react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { AmwayBottomNav } from "./AmwayBottomNav";
import "./amway-account.css";

function cny(value: number) {
  return `¥${value.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function dateText(value: unknown) {
  if (!value) return "";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export default function AmwayOrders() {
  const [, navigate] = useLocation();
  const params = new URLSearchParams(window.location.search);
  const submitted = params.get("submitted");
  const orders = trpc.amway.orders.my.useQuery(undefined, { retry: 1 });

  return (
    <div className="amway-account-page amway-orders-page">
      <header className="amway-account-topbar">
        <button type="button" onClick={() => navigate("/p/proj_6nbd4c/me")} aria-label="返回我的"><ArrowLeft /></button>
        <span>我的订单</span>
        <span className="amway-topbar-spacer" />
      </header>
      <main className="amway-account-main">
        {submitted ? (
          <div className="amway-order-success">
            <CheckCircle2 />
            <div><strong>钱包支付成功</strong><span>订单号 {submitted}</span></div>
          </div>
        ) : null}

        {orders.isLoading ? <p className="amway-muted">正在读取订单…</p> : null}
        {!orders.isLoading && !orders.data?.length ? (
          <section className="amway-card amway-empty-cart">
            <ReceiptText />
            <p>还没有安利商城订单</p>
            <button type="button" onClick={() => navigate("/p/proj_6nbd4c")}>去链上安利挑一件</button>
          </section>
        ) : null}

        {(orders.data || []).map((order) => (
          <section className="amway-card amway-order-card" key={order.orderNo}>
            <div className="amway-order-head">
              <div><ReceiptText /><strong>{order.orderNo}</strong></div>
              <span>{order.status === "paid" ? "已支付" : "待支付"}</span>
            </div>
            <div className="amway-order-items">
              {order.items.map((item: any, index: number) => (
                <div className="amway-order-item" key={`${order.orderNo}-${index}`}>
                  <img src={item.imageUrl} alt={item.productName} />
                  <div>
                    <strong>{item.productName}</strong>
                    <span>{item.skuName} · 数量 {item.qty}</span>
                  </div>
                  <b>{cny(item.subtotalCny)}</b>
                </div>
              ))}
            </div>
            <div className="amway-order-foot">
              <span>{dateText(order.createdAt)} · {order.receiverName}</span>
              <div>
                <small>{order.totalUsdt ? `≈ ${Number(order.totalUsdt).toFixed(2)} U` : ""}</small>
                <strong>{cny(order.totalCny)}</strong>
              </div>
            </div>
            <div className="amway-order-address"><Package /> {order.receiverAddress}</div>
          </section>
        ))}
      </main>
      <AmwayBottomNav active="orders" />
    </div>
  );
}
