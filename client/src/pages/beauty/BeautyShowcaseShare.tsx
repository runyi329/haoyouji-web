/**
 * 素材展示分享页面（公开，无需登录）
 * 路径: /beauty/showcase/share?token=xxx&type=photo|ppt
 */
import { useState } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { ChevronLeft, ChevronRight, ImageIcon, Loader2, Presentation } from "lucide-react";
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

function ShareFooter({ children }: { children?: React.ReactNode }) {
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 border-t px-3 pt-2.5"
      style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line, paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto max-w-lg space-y-2 pb-2.5">
        {children}
        <Link href="/beauty" className="block">
          <BeautyPrimaryButton>打开门店</BeautyPrimaryButton>
        </Link>
      </div>
    </div>
  );
}

function ShareEmptyState({ title, message }: { title: string; message: string }) {
  return (
    <div className="flex min-h-[480px] flex-col items-center justify-center gap-3 px-6 text-center">
      <ImageIcon className="h-9 w-9" strokeWidth={1.3} style={{ color: BEAUTY_UI.faint }} />
      <p className="text-[15px] font-semibold">{title}</p>
      <p className="text-[12px]" style={{ color: BEAUTY_UI.faint }}>{message}</p>
    </div>
  );
}

// ===== 照片分享页 =====
function PhotoSharePage({ token }: { token: string }) {
  const { data: group, isLoading, error } = trpc.beauty.showcase.getByShareToken.useQuery({ token });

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
          <ShareEmptyState title="链接无效或已过期" message="请联系分享者重新获取链接" />
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 border-b px-4 py-4" style={{ borderColor: BEAUTY_UI.line }}>
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-3 w-px shrink-0" style={{ background: BEAUTY_UI.rose }} />
                <h1 className="text-[14px] font-semibold">{group.title || "照片展示"}</h1>
              </div>
              <span className="shrink-0 text-[11px]" style={{ color: BEAUTY_UI.faint }}>{group.photos?.length || 0} 张</span>
            </div>
            {(group.photos || []).length === 0 ? (
              <ShareEmptyState title="暂无照片" message="分享者暂未添加展示照片" />
            ) : (
              <div style={{ background: BEAUTY_UI.surface }}>
                {group.photos.map((photo, index) => (
                  <div key={photo.id} className="border-b" style={{ borderColor: BEAUTY_UI.line }}>
                    <img
                      src={photo.imageUrl}
                      alt={photo.caption || `${group.title || "照片展示"} ${index + 1}`}
                      className="block h-auto w-full rounded-none"
                      loading={index === 0 ? "eager" : "lazy"}
                      decoding="async"
                    />
                  </div>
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

// ===== PPT分享页 =====
function PptSharePage({ token }: { token: string }) {
  const { data: group, isLoading, error } = trpc.beauty.pptCompare.getByShareToken.useQuery({ token });
  const [currentPage, setCurrentPage] = useState(0);

  const pagesA = group?.pagesA || [];
  const pagesB = group?.pagesB || [];
  const totalPages = Math.max(pagesA.length, pagesB.length);
  const pageA = pagesA[currentPage];
  const pageB = pagesB[currentPage];

  return (
    <div className="min-h-screen pb-36" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
      <ShareBrandBar />
      <main className="mx-auto max-w-lg">
        {isLoading ? (
          <div className="flex min-h-[480px] flex-col items-center justify-center gap-3">
            <Loader2 className="h-6 w-6 animate-spin" strokeWidth={1.3} style={{ color: BEAUTY_UI.faint }} />
            <p className="text-[12px]" style={{ color: BEAUTY_UI.sub }}>加载中...</p>
          </div>
        ) : error || !group ? (
          <ShareEmptyState title="链接无效或已过期" message="请联系分享者重新获取链接" />
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 border-b px-4 py-4" style={{ borderColor: BEAUTY_UI.line }}>
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-3 w-px shrink-0" style={{ background: BEAUTY_UI.rose }} />
                <h1 className="text-[14px] font-semibold">{group.title || "PPT对比"}</h1>
              </div>
              {totalPages > 0 ? (
                <span className="shrink-0 text-[11px]" style={{ color: BEAUTY_UI.faint }}>{currentPage + 1}/{totalPages}</span>
              ) : null}
            </div>
            {totalPages === 0 ? (
              <ShareEmptyState title="暂无内容" message="分享者暂未添加对比页面" />
            ) : (
              <div className="space-y-3 py-4">
                {[
                  { title: group.titleA || "PPT-A", page: pageA },
                  { title: group.titleB || "PPT-B", page: pageB },
                ].map(({ title, page }, index) => (
                  <section key={index} style={{ background: BEAUTY_UI.surface }}>
                    <div className="flex items-center gap-2 border-y px-4 py-3" style={{ borderColor: BEAUTY_UI.line }}>
                      <Presentation className="h-4 w-4 shrink-0" strokeWidth={1.3} style={{ color: BEAUTY_UI.faint }} />
                      <h2 className="text-[13px] font-semibold">{title}</h2>
                    </div>
                    {page ? (
                      <div className="flex w-full items-center justify-center rounded-none" style={{ aspectRatio: "16 / 9", background: BEAUTY_UI.surface }}>
                        <img src={page.imageUrl} alt={`${title} 第${currentPage + 1}页`} className="h-full w-full rounded-none object-contain" />
                      </div>
                    ) : (
                      <div className="flex items-center justify-center border-b" style={{ aspectRatio: "16 / 9", borderColor: BEAUTY_UI.line }}>
                        <p className="text-[11px]" style={{ color: BEAUTY_UI.faint }}>此页无内容</p>
                      </div>
                    )}
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </main>
      <ShareFooter>
        {!isLoading && group && totalPages > 1 ? (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label="上一页"
              onClick={() => setCurrentPage(Math.max(0, currentPage - 1))}
              disabled={currentPage === 0}
              className="flex h-9 w-9 items-center justify-center rounded-none border disabled:opacity-30"
              style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.ink }}
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.4} />
            </button>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {Array.from({ length: Math.min(totalPages, 10) }).map((_, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={`第 ${index + 1} 页`}
                  aria-current={index === currentPage ? "page" : undefined}
                  onClick={() => setCurrentPage(index)}
                  className="h-1.5 w-4 rounded-none"
                  style={{ background: index === currentPage ? BEAUTY_UI.accent : BEAUTY_UI.line }}
                />
              ))}
              {totalPages > 10 ? <span className="text-[10px]" style={{ color: BEAUTY_UI.faint }}>共 {totalPages} 页</span> : null}
            </div>
            <button
              type="button"
              aria-label="下一页"
              onClick={() => setCurrentPage(Math.min(totalPages - 1, currentPage + 1))}
              disabled={currentPage === totalPages - 1}
              className="flex h-9 w-9 items-center justify-center rounded-none border disabled:opacity-30"
              style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.ink }}
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.4} />
            </button>
          </div>
        ) : null}
      </ShareFooter>
    </div>
  );
}

// ===== 主入口 =====
export default function BeautyShowcaseSharePage() {
  // wouter的useLocation只返回pathname，不包含query string
  // 必须用window.location.search获取参数
  const params = new URLSearchParams(window.location.search);
  const token = params.get("token") || "";
  const type = params.get("type") || "photo";

  if (!token) {
    return (
      <div className="min-h-screen pb-24" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
        <ShareBrandBar />
        <main>
          <ShareEmptyState title="链接无效" message="请联系分享者获取有效的分享链接" />
        </main>
        <ShareFooter />
      </div>
    );
  }

  if (type === "ppt") {
    return <PptSharePage token={token} />;
  }
  return <PhotoSharePage token={token} />;
}
