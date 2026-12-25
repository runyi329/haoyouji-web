import { useEffect, useState } from "react";
import { Share2 } from "lucide-react";
import { toast } from "sonner";

/** 分享链接携带 ?share=1：未登录也可查看，且隐藏返回按钮（与美容设备分享页一致）。 */
export function isMibanShareView(search?: string): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(search ?? window.location.search).get("share") === "1";
}

export function buildMibanShareUrl(): string {
  const { origin, pathname } = window.location;
  return `${origin}${pathname.replace(/\/buy$/, "")}?share=1`;
}

export function useMibanShareMode(): boolean {
  const [share] = useState(() => isMibanShareView());
  useEffect(() => {
    if (!share) return;
    document.documentElement.setAttribute("data-miban-share", "1");
    return () => document.documentElement.removeAttribute("data-miban-share");
  }, [share]);
  return share;
}

export async function copyMibanShareUrl(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    toast.success("链接已复制，可发送给好友");
  } catch {
    window.prompt("复制链接发送给好友", url);
  }
}

/** 默认优先调用系统分享面板（iOS/微信可直接发送），不支持时复制链接。 */
export async function shareMibanPage(title: string) {
  const url = buildMibanShareUrl();
  try {
    if (navigator.share) {
      await navigator.share({ title, url });
      return;
    }
  } catch (err) {
    if ((err as { name?: string })?.name === "AbortError") return;
  }
  await copyMibanShareUrl(url);
}

export default function MibanShareButton({
  title,
  accent = "#343a31",
  className,
}: {
  title: string;
  accent?: string;
  className?: string;
}) {
  const share = useMibanShareMode();
  if (share) return null;
  return (
    <button
      type="button"
      onClick={() => void shareMibanPage(title)}
      aria-label="分享商品"
      data-testid="miban-share-button"
      className={className ?? "fixed right-3 top-14 z-40 flex h-9 items-center gap-1 rounded-full border border-black/10 bg-white/95 px-3 text-[12px] font-medium shadow-sm backdrop-blur active:scale-95"}
      style={{ color: accent }}
    >
      <Share2 className="h-4 w-4" aria-hidden="true" />
      分享
    </button>
  );
}
