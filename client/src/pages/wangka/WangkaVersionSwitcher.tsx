import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { Check, ChevronDown, ChevronsUpDown } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { WK, WK_BRAND_LOGO } from "./wangka-theme";

const CURRENT_VERSION_KEY = "proj_cg22u3";

// 已知版本图标；未知版本用名称首字回退。
const VERSION_ICONS: Record<string, string> = {
  maidong: "/maidong-switch-icon.webp",
  yaban: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/icons/yaban/yaban_logo_bottomnav.webp",
  proj_hzxm2t: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/miban/rice_logo_final.webp",
  proj_cg22u3: WK_BRAND_LOGO,
};

function VersionIcon({ versionKey, name }: { versionKey: string; name: string }) {
  const src = VERSION_ICONS[versionKey];
  if (src) {
    return <img src={src} alt="" className="h-6 w-6 shrink-0 rounded-full object-cover" />;
  }
  return (
    <span
      className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[10px] font-bold"
      style={{ background: WK.primarySoft, color: WK.primary }}
    >
      {name.slice(0, 1)}
    </span>
  );
}

/**
 * 旺咔左上角 Logo 的隐藏式版本切换。
 * 只有账号开放了两个及以上版本时才响应点击，普通用户看到的仍是普通 Logo。
 */
export function WangkaVersionSwitcher() {
  const [open, setOpen] = useState(false);
  const [, setLocation] = useLocation();
  const ref = useRef<HTMLDivElement>(null);

  const { data: user } = trpc.auth.me.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });
  const { data: versions } = trpc.version.listVersions.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
    enabled: !!user,
  });

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const version = (user as any)?.version as
    | { versionKey?: string; switchableVersionKeys?: string[] }
    | undefined;

  const isSuperAdmin = (user as any)?.role === "super_admin";
  const openSet = new Set<string>(
    isSuperAdmin && versions?.length
      ? versions.map((item: any) => item.versionKey as string)
      : version?.switchableVersionKeys || []
  );
  if (version?.versionKey) openSet.add(version.versionKey);
  openSet.add(CURRENT_VERSION_KEY);

  const canSwitch = openSet.size >= 2;
  const options = canSwitch
    ? (versions || [])
        .filter((item: any) => openSet.has(item.versionKey))
        .map((item: any) => ({
          versionKey: item.versionKey as string,
          name: item.name as string,
          landingPath: (item.landingPath as string) || "/",
        }))
        .sort((a, b) => {
          if (a.versionKey === CURRENT_VERSION_KEY) return -1;
          if (b.versionKey === CURRENT_VERSION_KEY) return 1;
          return 0;
        })
    : [];

  const handleSwitch = (target: { versionKey: string; landingPath: string }) => {
    setOpen(false);
    if (target.versionKey === CURRENT_VERSION_KEY) return;
    try {
      sessionStorage.setItem("_viewing_version", target.versionKey);
    } catch {}
    setLocation(target.landingPath || "/");
  };

  const logo = <img src={WK_BRAND_LOGO} alt="旺咔" className="h-11 w-11 object-contain" />;

  return (
    <div ref={ref} className="relative shrink-0">
      {canSwitch && options.length > 0 ? (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="relative block rounded-full active:opacity-70"
          aria-label="切换版本"
          aria-haspopup="menu"
          aria-expanded={open}
          title="切换版本"
        >
          {logo}
          <span
            className="absolute -bottom-0.5 -right-0.5 grid h-[15px] w-[15px] place-items-center rounded-full border-2 border-white shadow-sm"
            style={{ background: WK.primary, color: "#FFFFFF" }}
          >
            <ChevronDown size={8} strokeWidth={3} />
          </span>
        </button>
      ) : (
        logo
      )}

      {open && options.length > 0 ? (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            className="absolute left-0 top-full z-50 mt-2 max-h-[70vh] w-52 overflow-y-auto rounded-2xl border shadow-[0_16px_40px_rgba(101,58,73,0.18)]"
            style={{ background: WK.paper, borderColor: WK.line }}
          >
            <div className="flex items-center gap-1 px-3.5 py-2.5 text-[10px] font-medium" style={{ color: WK.subtle }}>
              <ChevronsUpDown size={11} />
              切换版本
            </div>
            {options.map((option) => {
              const active = option.versionKey === CURRENT_VERSION_KEY;
              return (
                <button
                  key={option.versionKey}
                  type="button"
                  onClick={() => handleSwitch(option)}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[12px] transition-colors"
                  style={{
                    background: active ? WK.primarySoft : "transparent",
                    color: active ? WK.primary : WK.text,
                  }}
                >
                  <VersionIcon versionKey={option.versionKey} name={option.name} />
                  <span className="min-w-0 flex-1 truncate font-medium">{option.name}</span>
                  {active ? <Check size={14} className="shrink-0" /> : null}
                </button>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
}
