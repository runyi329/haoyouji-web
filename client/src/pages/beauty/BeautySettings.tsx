/**
 * 奢贝美容院 - 商家设置页
 * 路由：/beauty/settings
 * 使用通用 MerchantSettingsPage 组件（§10.1 通用商家设置规范）
 */
import { useLocation } from "wouter";
import { Loader2 } from "lucide-react";
import MerchantSettingsPage from "@/components/MerchantSettingsPage";
import { useAuth } from "@/_core/hooks/useAuth";
import { BEAUTY_UI, BeautyShopTopBar } from "./beauty-shop-ui";

export default function BeautySettings() {
  const [, navigate] = useLocation();
  const { loading } = useAuth();

  return (
    <div className="beauty-settings-shell min-h-screen" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
      <style>{`
        .beauty-settings-shell {
          --beauty-bg: ${BEAUTY_UI.bg};
          --beauty-surface: ${BEAUTY_UI.surface};
          --beauty-ink: ${BEAUTY_UI.ink};
          --beauty-sub: ${BEAUTY_UI.sub};
          --beauty-faint: ${BEAUTY_UI.faint};
          --beauty-line: ${BEAUTY_UI.line};
        }
        .beauty-settings-content > div {
          min-height: calc(100vh - 48px);
          padding-bottom: 28px !important;
          background: var(--beauty-bg) !important;
          color: var(--beauty-ink) !important;
        }
        .beauty-settings-content > div > div:first-child { display: none; }
        .beauty-settings-content > div > div:nth-child(2) {
          max-width: 512px;
          margin: 0 auto;
          padding: 16px;
        }
        .beauty-settings-shell .space-y-6 > div {
          border: 1px solid var(--beauty-line) !important;
          border-radius: 0 !important;
          background: var(--beauty-surface) !important;
          box-shadow: none !important;
          padding: 16px !important;
        }
        .beauty-settings-shell .space-y-6 > div > div:first-child > div:first-child { display: none; }
        .beauty-settings-shell h1,
        .beauty-settings-shell h2,
        .beauty-settings-shell p,
        .beauty-settings-shell label,
        .beauty-settings-shell span,
        .beauty-settings-shell input,
        .beauty-settings-shell textarea { color: var(--beauty-ink) !important; }
        .beauty-settings-shell h2 { font-size: 14px !important; font-weight: 600 !important; }
        .beauty-settings-shell .space-y-6 > div > div:first-child > span { color: var(--beauty-faint) !important; }
        .beauty-settings-shell p { font-size: 11px; line-height: 1.7; }
        .beauty-settings-shell input,
        .beauty-settings-shell textarea {
          border: 1px solid var(--beauty-line) !important;
          border-radius: 0 !important;
          background: var(--beauty-bg) !important;
          font-size: 13px !important;
          box-shadow: none !important;
        }
        .beauty-settings-shell input::placeholder,
        .beauty-settings-shell textarea::placeholder { color: var(--beauty-faint); }
        .beauty-settings-shell *,
        .beauty-settings-shell *::before,
        .beauty-settings-shell *::after {
          border-radius: 0;
          box-shadow: none;
        }
        .beauty-settings-shell button {
          min-height: 36px;
          border-radius: 0 !important;
          background: var(--beauty-surface);
          color: var(--beauty-ink);
          font-size: 12px;
        }
        .beauty-settings-shell button:disabled { opacity: 0.5; }
        .beauty-settings-shell svg { color: var(--beauty-ink) !important; }
        .beauty-settings-content > div > div:nth-child(2) > button:last-child {
          background: var(--beauty-ink) !important;
          color: var(--beauty-surface) !important;
          min-height: 44px;
          font-size: 14px;
          font-weight: 600;
        }
      `}</style>
      <BeautyShopTopBar
        title="商户设置"
        subtitle="STORE SETTINGS"
        onBack={() => navigate("/beauty/profile")}
      />
      <div className="beauty-settings-content">
        {loading ? (
          <div className="flex min-h-[480px] items-center justify-center gap-3">
            <Loader2 className="h-6 w-6 animate-spin" strokeWidth={1.3} style={{ color: BEAUTY_UI.faint }} />
            <p className="text-[12px]" style={{ color: BEAUTY_UI.sub }}>加载中...</p>
          </div>
        ) : (
          <MerchantSettingsPage
            merchantCode="liulifan"
            adminUsername="liulifan"
            accentColor={BEAUTY_UI.accent}
            bgColor={BEAUTY_UI.bg}
            cardBgColor={BEAUTY_UI.surface}
            borderColor={BEAUTY_UI.line}
            backPath="/beauty/profile"
          />
        )}
      </div>
    </div>
  );
}
