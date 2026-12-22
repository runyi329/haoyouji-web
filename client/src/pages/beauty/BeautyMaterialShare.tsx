/**
 * 素材分享页面（公开，无需登录）
 * 路径: /beauty/material/share?token=xxx
 */
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { ImageIcon, Loader2 } from "lucide-react";
import { BEAUTY_UI, BeautyPrimaryButton } from "./beauty-shop-ui";

function ShareBrandBar() {
  return (
    <header className="sticky top-0 z-40 border-b" style={{ background: BEAUTY_UI.bg, borderColor: BEAUTY_UI.line }}>
      <div className="mx-auto flex min-h-14 max-w-lg items-center justify-between gap-3 px-4 py-2">
        <div className="min-w-0">
          <p className="text-[9px] leading-tight" style={{ color: BEAUTY_UI.faint }}>奢贝美容院</p>
          <p className="mt-1 text-[10px] leading-tight tracking-[0.2em]" style={{ color: BEAUTY_UI.faint }}>SHEBEI BEAUTY</p>
        </div>
        <Link
          href="/beauty"
          className="flex min-h-9 shrink-0 items-center border px-3 text-[12px]"
          style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.ink }}
        >
          打开门店
        </Link>
      </div>
    </header>
  );
}

function ShareFooter() {
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 border-t px-3 pt-2.5"
      style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line, paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto max-w-lg pb-2.5">
        <Link href="/beauty" className="block">
          <BeautyPrimaryButton>打开门店</BeautyPrimaryButton>
        </Link>
      </div>
    </div>
  );
}

// ===== 照片分享页 =====
function MaterialSharePage({ token }: { token: string }) {
  const { data: group, isLoading, error } = trpc.beauty.material.getByShareToken.useQuery({ token });

  return (
    <div className="min-h-screen pb-24" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
      <ShareBrandBar />
      <main className="mx-auto max-w-lg">
        {isLoading ? (
          <div className="flex min-h-[480px] flex-col items-center justify-center gap-3">
            <Loader2 className="h-6 w-6 animate-spin" strokeWidth={1.3} style={{ color: BEAUTY_UI.faint }} />
            <p className="text-[12px]" style={{ color: BEAUTY_UI.sub }}>加载中...</p>
          </div>
        ) : error || !group ? (
          <div className="flex min-h-[480px] flex-col items-center justify-center gap-3 px-6 text-center">
            <ImageIcon className="h-9 w-9" strokeWidth={1.3} style={{ color: BEAUTY_UI.faint }} />
            <p className="text-[15px] font-semibold">链接无效或已过期</p>
            <p className="text-[12px]" style={{ color: BEAUTY_UI.faint }}>请联系分享者重新获取链接</p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 border-b px-4 py-4" style={{ borderColor: BEAUTY_UI.line }}>
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-3 w-px shrink-0" style={{ background: BEAUTY_UI.rose }} />
                <h1 className="text-[14px] font-semibold">{group.title || "素材展示"}</h1>
              </div>
              <span className="shrink-0 text-[11px]" style={{ color: BEAUTY_UI.faint }}>{group.photos?.length || 0} 张</span>
            </div>
            {(group.photos || []).length === 0 ? (
              <div className="flex min-h-[480px] flex-col items-center justify-center gap-3">
                <ImageIcon className="h-9 w-9" strokeWidth={1.3} style={{ color: BEAUTY_UI.faint }} />
                <p className="text-[12px]" style={{ color: BEAUTY_UI.faint }}>暂无照片</p>
              </div>
            ) : (
              <div style={{ background: BEAUTY_UI.surface }}>
                {group.photos.map((photo, index) => (
                  <figure key={photo.id} className="border-b" style={{ borderColor: BEAUTY_UI.line }}>
                    <img
                      src={photo.imageUrl}
                      alt={photo.caption || `${group.title || "素材展示"} ${index + 1}`}
                      className="block h-auto w-full rounded-none"
                      loading={index === 0 ? "eager" : "lazy"}
                      decoding="async"
                    />
                    {photo.caption ? (
                      <figcaption className="px-4 py-3 text-[11px] leading-relaxed" style={{ color: BEAUTY_UI.faint }}>
                        {photo.caption}
                      </figcaption>
                    ) : null}
                  </figure>
                ))}
              </div>
            )}
          </>
        )}
      </main>
      <ShareFooter />
    </div>
  );
}

// ===== 主入口 =====
export default function BeautyMaterialSharePage() {
  const params = new URLSearchParams(window.location.search);
  const token = params.get("token") || "";

  if (!token) {
    return (
      <div className="min-h-screen pb-24" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
        <ShareBrandBar />
        <main className="flex min-h-[480px] flex-col items-center justify-center gap-3 px-6 text-center">
          <ImageIcon className="h-9 w-9" strokeWidth={1.3} style={{ color: BEAUTY_UI.faint }} />
          <p className="text-[15px] font-semibold">链接无效</p>
          <p className="text-[12px]" style={{ color: BEAUTY_UI.faint }}>请联系分享者获取有效的分享链接</p>
        </main>
        <ShareFooter />
      </div>
    );
  }

  return <MaterialSharePage token={token} />;
}
