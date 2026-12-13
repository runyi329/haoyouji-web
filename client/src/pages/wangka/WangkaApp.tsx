import { lazy, Suspense, useEffect } from "react";
import { useLocation, useSearch } from "wouter";
import { Loader2, LogIn } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import WangkaHome from "./WangkaHome";
import { WangkaProductDetail } from "./WangkaProductDetail";
import { WangkaFavoritesPage } from "./WangkaFavorites";
import { WangkaCartPage, WangkaCheckoutPage } from "./WangkaCartPage";
import { WangkaOrdersPage, WangkaOrderDetailPage } from "./WangkaOrders";
import { WangkaPetsPage, WangkaPetDetailPage, WangkaPetEditorPage, WangkaPetProfilePage } from "./WangkaPets";
import { WangkaLedgerPage } from "./WangkaLedger";
import { WangkaLedgerAddPage } from "./WangkaLedgerAdd";
import { WangkaMePage } from "./WangkaMe";
import { WangkaProfileEditPage } from "./WangkaProfileEdit";
import { WangkaHomeAlbumPage } from "./WangkaHomeAlbum";
import { WangkaAdminPage, WangkaAgentCommissionPage, WangkaAgentProductsPage } from "./WangkaAdmin";
import { WangkaBarcodeAdminPage } from "./WangkaBarcodeAdmin";
import { WangkaAddressesPage } from "./WangkaAddresses";
import { WK, WK_BASE, WK_BRAND, WK_BRAND_LOGO, wkPath } from "./wangka-theme";

const WangkaWallet = lazy(() => import("./WangkaWallet"));

/**
 * 旺咔宠物商城应用入口。
 * App.tsx 中 /p/proj_cg22u3 与 /p/proj_cg22u3/:rest* 都指向这里，
 * 内部按 BASE 之后的路径分发页面，避免和站内其它版本路由互相干扰。
 */
export default function WangkaApp() {
  const [location, navigate] = useLocation();
  const search = useSearch();
  const { user, loading } = useAuth({ redirectOnUnauthenticated: false });

  const path = (location.startsWith(WK_BASE) ? location.slice(WK_BASE.length) || "/" : "/").split("?")[0] || "/";
  const justSubmitted = new URLSearchParams(search).get("submitted") === "1";

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [path]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center" style={{ background: WK.canvas }}>
        <div className="text-center">
          <img src={WK_BRAND_LOGO} alt={WK_BRAND} className="mx-auto h-12 w-12 rounded-full object-contain" />
          <div className="mt-3 flex items-center justify-center gap-2 text-[12px]" style={{ color: WK.muted }}>
            <Loader2 size={14} className="animate-spin" style={{ color: WK.primary }} />
            正在进入{WK_BRAND}…
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    const from = encodeURIComponent(location || WK_BASE);
    return (
      <div className="grid min-h-screen place-items-center px-6" style={{ background: WK.canvas }}>
        <div className="w-full max-w-sm rounded-[26px] p-6 text-center" style={{ background: WK.paper, boxShadow: "0 16px 44px rgba(101,58,73,0.1)" }}>
          <img src={WK_BRAND_LOGO} alt={WK_BRAND} className="mx-auto h-16 w-16 rounded-full object-contain" />
          <h1 className="mt-3 text-[18px] font-bold" style={{ color: WK.ink }}>请先登录</h1>
          <p className="mt-2 text-[12px] leading-6" style={{ color: WK.muted }}>
            登录后即可在{WK_BRAND}下单、给宠物建档，并查看和管理订单。第一次进入会自动成为{WK_BRAND}会员。
          </p>
          <a
            href={`/login?project=proj_cg22u3&from=${from}`}
            className="mt-5 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-full text-sm font-semibold text-white"
            style={{ background: WK.primary }}
          >
            <LogIn size={16} /> 前往登录
          </a>
          <button type="button" onClick={() => navigate("/")} className="mt-3 text-[11px]" style={{ color: WK.subtle }}>
            返回网站首页
          </button>
        </div>
      </div>
    );
  }

  const segments = path.split("/").filter(Boolean);

  if (segments.length === 0) return <WangkaHome />;
  if (segments[0] === "favorites") return <WangkaFavoritesPage />;
  if (segments[0] === "product" && segments[1]) return <WangkaProductDetail productKey={decodeURIComponent(segments[1])} />;
  if (segments[0] === "cart") return <WangkaCartPage />;
  if (segments[0] === "checkout") return <WangkaCheckoutPage />;
  if (segments[0] === "orders" && segments[1]) return <WangkaOrderDetailPage orderId={Number(segments[1])} justSubmitted={justSubmitted} />;
  if (segments[0] === "orders") return <WangkaOrdersPage />;
  if (segments[0] === "pets" && segments[1] === "new") return <WangkaPetEditorPage />;
  if (segments[0] === "pets" && segments[1] && segments[2] === "profile") return <WangkaPetProfilePage petId={Number(segments[1]) || 0} />;
  if (segments[0] === "pets" && segments[1] && segments[2] === "edit") return <WangkaPetEditorPage petId={Number(segments[1]) || null} />;
  if (segments[0] === "pets" && segments[1]) return <WangkaPetDetailPage petId={Number(segments[1]) || 0} />;
  if (segments[0] === "pets") return <WangkaPetsPage />;
  if (segments[0] === "ledger" && segments[1] === "new") return <WangkaLedgerAddPage />;
  if (segments[0] === "ledger") return <WangkaLedgerPage />;
  if (segments[0] === "addresses") return <WangkaAddressesPage />;
  if (segments[0] === "me" && segments[1] === "edit") return <WangkaProfileEditPage />;
  if (segments[0] === "me") return <WangkaMePage />;
  if (segments[0] === "wallet") return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-[12px]" style={{ background: WK.canvas, color: WK.muted }}>正在读取本人钱包…</div>}>
      <WangkaWallet />
    </Suspense>
  );
  if (segments[0] === "home-album") return <WangkaHomeAlbumPage />;
  if (segments[0] === "admin" && segments[1] === "barcodes") return <WangkaBarcodeAdminPage />;
  if (segments[0] === "admin" && segments[1] === "agent-commission") return <WangkaAgentCommissionPage />;
  if (segments[0] === "admin" && segments[1] === "agent-products") return <WangkaAgentProductsPage />;
  if (segments[0] === "admin") return <WangkaAdminPage />;

  return (
    <div className="grid min-h-screen place-items-center px-6" style={{ background: WK.canvas }}>
      <div className="text-center">
        <img src={WK_BRAND_LOGO} alt={WK_BRAND} className="mx-auto h-14 w-14 rounded-full object-contain" />
        <h1 className="mt-3 text-[16px] font-bold" style={{ color: WK.ink }}>页面不存在</h1>
        <p className="mt-1 text-[11px]" style={{ color: WK.muted }}>这条链接可能已经失效了。</p>
        <a href={wkPath()} className="mt-4 inline-flex h-10 items-center rounded-full px-5 text-[12px] font-semibold text-white" style={{ background: WK.primary }}>
          回到商城首页
        </a>
      </div>
    </div>
  );
}
