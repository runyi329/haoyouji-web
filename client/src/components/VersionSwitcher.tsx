import { useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Check, ChevronsUpDown } from "lucide-react";
import { VersionIcon } from "./VersionIcon";

/**
 * VersionSwitcher - 多版本快捷切换器（圆形版本图标 + 点击弹出下拉）
 *
 * 交互（与产品确认）：
 * - 圆圈显示「当前所在版本」自己的图标（脉动版=脉动波形图标，牙伴版=牙伴牙齿logo）。
 * - 点击圆圈弹出下拉，列出可切换版本（图标 + 名称），当前版本带勾选；点击某版本即切换到其落地地址。
 * - 仅当用户的「开放版本集合」>= 2 个时才显示，否则不渲染（不再依赖 switchEnabled 总开关）。
 *
 * 三种摆放模式：
 * - floating（默认）：固定浮在屏幕右上角，适用于无顶栏图标行的页面（脉动版人脉首页）。
 * - inline：内嵌进顶栏图标行（牙伴版顶栏「刷新/搜索/新增」一行）。
 * - trigger：把外部传入的品牌图标作为隐藏入口，点击后在图标下方展开。
 */
type Variant = "floating" | "inline" | "trigger";
type MenuAlign = "left" | "right";

export default function VersionSwitcher({
  variant = "floating",
  currentVersionKey,
  menuAlign = "right",
  iconMode = "version",
  children,
  menuClassName = "",
}: {
  variant?: Variant;
  /**
   * 定制项目页面可明确传入自身版本，避免根据通用路径误判为脉动版。
   */
  currentVersionKey?: string;
  /** 顶栏左侧入口应让菜单向右展开，避免超出手机屏幕。 */
  menuAlign?: MenuAlign;
  /** neutral 用中性切换图标，避免在非首页入口重复出现当前版本品牌标志。 */
  iconMode?: "version" | "neutral";
  /** trigger 模式下的自定义入口（例如首页左上角品牌图标）；无版本时原样渲染。 */
  children?: ReactNode;
  /** 可选下拉菜单主题类，用于独立门面覆盖配色。 */
  menuClassName?: string;
}) {
  const [location, setLocation] = useLocation();
  const [open, setOpen] = useState(false);

  const { data: user } = trpc.auth.me.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });
  const { data: versions } = trpc.version.listVersions.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });

  const version = (user as any)?.version as
    | {
        versionKey?: string;
        switchableVersionKeys?: string[];
      }
    | undefined;

  const fallback = variant === "trigger" ? <>{children}</> : null;

  // 新模型：是否出现切换器完全由「开放版本集合」决定（下方计算后 <2 则不渲染），不再看 switchEnabled
  if (!version) return fallback;

  // 「当前所在版本」：按实际路径实时判定（/yaban/* 为牙伴，其余为脉动），
  // 而非归属版本 versionKey，以免在牙伴页面却把当前判成脉动、图标与可切项相反。
  const currentKey = currentVersionKey || (location.startsWith("/yaban") ? "yaban" : "maidong");

  // 超级管理员与旺咔切换器口径一致：始终可见全部版本；
  // 普通用户仍按所属版本配置的开放范围展示。
  const isSuperAdmin = (user as any)?.role === "super_admin";
  const openSet = new Set<string>(
    isSuperAdmin && versions?.length
      ? versions.map((v: any) => v.versionKey as string)
      : version.switchableVersionKeys || []
  );
  if (version.versionKey) openSet.add(version.versionKey);
  // 开放不足 2 个：固定在单一版本，不展示切换器
  if (openSet.size < 2) return fallback;

  // 可选项：开放集合 + 当前所在版本（保证当前项可高亮）
  const allowedSet = new Set<string>(openSet);
  if (currentKey) allowedSet.add(currentKey);
  const options = (versions || [])
    .filter((v: any) => allowedSet.has(v.versionKey))
    .map((v: any) => ({
      versionKey: v.versionKey as string,
      name: v.name as string,
      landingPath: (v.landingPath as string) || "/",
    }));

  if (options.length < 2) return fallback;
  const currentName = options.find((opt) => opt.versionKey === currentKey)?.name || "版本";

  const handleSwitch = (target: { versionKey: string; landingPath: string }) => {
    setOpen(false);
    if (target.versionKey === currentKey) return;
    // 记录用户手动选择的「查看版本」，让 VersionGuard 尊重此选择、不再按归属版本强制拽回
    try {
      sessionStorage.setItem("_viewing_version", target.versionKey);
    } catch {}
    setLocation(target.landingPath || "/");
  };

  // 下拉菜单（两种模式共用）
  const Dropdown = (
    <div className={`absolute ${menuAlign === "left" ? "left-0" : "right-0"} z-50 mt-2 max-h-[70vh] w-52 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-gray-100 bg-white shadow-xl ${menuClassName}`}>
      <div className="flex items-center gap-1 border-b border-gray-50 px-3.5 py-2.5 text-[10px] font-medium text-gray-400">
        <ChevronsUpDown size={11} />
        切换版本
      </div>
      {options.map((opt) => {
        const active = opt.versionKey === currentKey;
        return (
          <button
            key={opt.versionKey}
            type="button"
            onClick={() => handleSwitch(opt)}
            className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[12px] transition-colors hover:bg-[#FFF3F3] ${
              active ? "bg-[#FFF3F3] font-semibold text-[#D32F2F]" : "text-gray-700"
            }`}
          >
            <VersionIcon versionKey={opt.versionKey} name={opt.name} size={24} />
            <span className="min-w-0 flex-1 truncate">{opt.name}</span>
            {active && <Check size={14} className="shrink-0" />}
          </button>
        );
      })}
    </div>
  );

  // ── trigger 模式：用外部传入的品牌图标作为隐藏入口，无版本时原样渲染 ──────
  if (variant === "trigger") {
    return (
      <span className="relative inline-flex">
        <span onClick={() => setOpen((o) => !o)}>{children}</span>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <div className="absolute left-0 top-full z-50">{Dropdown}</div>
          </>
        )}
      </span>
    );
  }

  // ── inline 模式：内嵌进顶栏图标行（圆形版本图标）────────────────────────────
  if (variant === "inline") {
    return (
      <div className="relative inline-flex">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className={`w-8 h-8 rounded-full bg-white shadow-sm flex items-center justify-center overflow-hidden active:scale-95 transition ${iconMode === "neutral" ? "text-[#5f7663]" : ""}`}
          title="切换版本"
          aria-label="切换版本"
        >
          {iconMode === "neutral" ? (
            <ChevronsUpDown size={15} aria-hidden="true" />
          ) : (
            <VersionIcon versionKey={currentKey} name={currentName} size={32} />
          )}
        </button>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            {Dropdown}
          </>
        )}
      </div>
    );
  }

  // ── floating 模式：固定浮在屏幕右上角（默认）────────────────────────────────
  return (
    <div className="fixed top-3 right-3 z-[9999]">
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="w-10 h-10 rounded-full bg-white shadow-lg border border-gray-200 flex items-center justify-center overflow-hidden active:scale-95 transition"
          title="切换版本"
          aria-label="切换版本"
        >
          <VersionIcon versionKey={currentKey} name={currentName} size={40} />
        </button>
        {open && (
          <>
            <div className="fixed inset-0 z-[-1]" onClick={() => setOpen(false)} />
            {Dropdown}
          </>
        )}
      </div>
    </div>
  );
}
