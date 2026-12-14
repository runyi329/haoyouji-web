import { Home, ReceiptText, ShoppingBag, UserRound } from "lucide-react";
import { useLocation } from "wouter";
import { amwayCartCount } from "./amway-cart";

const items = [
  { key: "home", label: "首页", icon: Home, path: "/p/proj_6nbd4c" },
  { key: "orders", label: "订单", icon: ReceiptText, path: "/p/proj_6nbd4c/orders" },
  { key: "me", label: "我的", icon: UserRound, path: "/p/proj_6nbd4c/me" },
] as const;

export function AmwayBottomNav({ active }: { active: string }) {
  const [, navigate] = useLocation();
  const count = amwayCartCount();
  const showFloatingCart = active !== "orders" && active !== "me";
  return (
    <>
      <nav className="amway-bottom-nav" aria-label="链上安利底部导航">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              className={active === item.key ? "is-active" : ""}
              onClick={() => navigate(item.path)}
            >
              <span className="amway-nav-icon">
                <Icon />
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
      {showFloatingCart ? (
        <button
          className="amway-floating-cart"
          type="button"
          onClick={() => navigate("/p/proj_6nbd4c/checkout")}
          aria-label={`购物车${count > 0 ? `，${count}件商品` : ""}`}
        >
          <ShoppingBag />
          {count > 0 ? (
            <span className="amway-floating-cart-badge">{count > 99 ? "99+" : count}</span>
          ) : null}
        </button>
      ) : null}
    </>
  );
}
