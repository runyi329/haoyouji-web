import { useState } from "react";
import { useLocation } from "wouter";
import { Check, ChevronsUpDown, Users, Wallet, Plus, Wine, Cpu } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { VersionIcon } from "./VersionIcon";

interface BottomNavProps {
  /** 
   * 钱脉页面的加号弹窗回调
   * onJoinLedger: 加入他人账本
   * onCreateLedger: 创建新的账本
   */
  onJoinLedger?: () => void;
  onCreateLedger?: () => void;
}

// 奢贝设备网站入口图标（liulifan 专属，非正式版本体系）
const SHEBEI_ICON = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/icons/867672399336890c69eff445cb534db98933c99c-160w-q94.webp";

// 定制入口表（非正式版本体系：某些用户的中间按钮原本是“跳转专属页”）。
// 统一登记为结构化数据：只要用户被授予“允许切换版本”且总可进入项≥ 2，
// 中间键就自动变为切换键，并把该定制入口一并放进切换菜单；以后新增定制用户只需在此登记一条。
// match：命中条件（按 username 或 id）。icon 为空则用通用切换箭头。
const SHEBEI_ENTRY_ICON = SHEBEI_ICON;
type CustomEntryDef = {
  key: string;
  name: string;
  icon?: string;
  path: string;
  external?: boolean; // 外链（window.open）
  matchUsername?: string;
  matchId?: number;
  pageMatch?: (loc: string) => boolean; // 当前是否处于该入口页
};
const CUSTOM_ENTRIES: CustomEntryDef[] = [
  { key: "wine", name: "红酒商会", icon: undefined, path: "/wine", matchUsername: "cx8618", pageMatch: (l) => l.startsWith("/wine") },
  { key: "jiang", name: "润仪算力研发中心", icon: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/icons/293d3cd0db7a387005caa0207242d911a264d4fd-96w-q94.webp", path: "/jiang", matchUsername: "jiang", pageMatch: (l) => l.startsWith("/jiang") },
  { key: "idealight", name: "IDEALIGHT 红颜派", icon: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/icons/idealight-icon-white.png", path: "/idealight", matchUsername: "STEVEN_HUANG", pageMatch: (l) => l.startsWith("/idealight") },
  { key: "hanming", name: "汉明专属", icon: undefined, path: "/hanming", matchId: 4957321, pageMatch: (l) => l.startsWith("/hanming") },
  { key: "yunting", name: "算力中心商城", icon: undefined, path: "/jiang/shop", matchId: 540801, pageMatch: (l) => l.startsWith("/jiang/shop") },
  { key: "yjh", name: "数金研投", icon: undefined, path: "https://runyi.manus.space", external: true, matchUsername: "YJH" },
  { key: "beauty", name: "奢贝设备", icon: SHEBEI_ENTRY_ICON, path: "/beauty", matchUsername: "liulifan", pageMatch: (l) => l.startsWith("/beauty") },
];

export default function BottomNav({ onJoinLedger, onCreateLedger }: BottomNavProps) {
  const [location, setLocation] = useLocation();
  const [showLedgerMenu, setShowLedgerMenu] = useState(false);
  const [showSwitchMenu, setShowSwitchMenu] = useState(false);
  const { data: user } = trpc.auth.me.useQuery();
  const { data: versions } = trpc.version.listVersions.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });
  const isCx8618 = user?.username === 'cx8618';
  const isLiulifan = user?.username === 'liulifan';
  const isJiang = user?.username === 'jiang';
  const isYJH = user?.username === 'YJH';
  const isStevenHuang = user?.username === 'STEVEN_HUANG';
  const isHanming = user?.id === 4957321;
  const isYunting = user?.id === 540801;
  const isYaban = user?.id === 4957372;

  // 判断当前在哪个页面
  const isLedgerPage = location.startsWith('/ledger');
  const isBeautyPage = location.startsWith('/beauty');
  const isWinePage = location.startsWith('/wine');
  const isJiangPage = location.startsWith('/jiang');
  const isHomePage = location === '/' || location === '';

  // ── 版本/入口切换：构建该用户「可进入的版本/入口」列表 ──────────────────
  // 数据来源：
  //  1) 正式版本体系：auth.me.version.switchEnabled + switchableVersionKeys（脉动/牙伴等）
  //  2) 奢贝设备网站：liulifan 专属入口（非正式版本体系，硬编码）
  const version = (user as any)?.version as
    | {
        versionKey?: string;
        switchableVersionKeys?: string[];
      }
    | undefined;

  // 新模型：是否可切换由「开放版本集合」决定（>=2 个才能切），不再看 switchEnabled
  // 超级管理员与旺咔切换器口径一致：始终可见全部版本。
  const isSuperAdmin = (user as any)?.role === "super_admin";
  const openVersionSet = new Set<string>(
    isSuperAdmin && versions?.length
      ? versions.map((v: any) => v.versionKey as string)
      : version?.switchableVersionKeys || []
  );
  if (version?.versionKey) openVersionSet.add(version.versionKey);
  const canSwitchVersions = openVersionSet.size >= 2;

  type SwitchItem = {
    key: string;          // 唯一标识（versionKey 或定制入口 key）
    name: string;         // 显示名称
    icon?: string;        // 图标 URL（无则用通用箭头）
    path: string;         // 跳转地址
    viewingKey?: string;  // 写入 _viewing_version 的值（仅正式版本需要）
    external?: boolean;   // 外链（window.open）
    active: boolean;      // 是否当前所在
  };

  const switchItems: SwitchItem[] = [];

  // 「当前所在版本」：按各版本 landingPath 的实际路径实时判定，长路径优先，
  // 避免 /p/proj_hzxm2t、/p/proj_cg22u3 等定制版本被误判成脉动。
  const activeVersionKey = (() => {
    const matched = (versions || [])
      .filter((v: any) => typeof v.landingPath === "string" && v.landingPath)
      .map((v: any) => ({
        key: String(v.versionKey),
        path: String(v.landingPath).replace(/\/+$/, "") || "/",
      }))
      .filter((v) =>
        v.path === "/"
          ? location === "/" || location === ""
          : location === v.path || location.startsWith(`${v.path}/`)
      )
      .sort((a, b) => b.path.length - a.path.length)[0];
    if (matched) return matched.key;
    if (location.startsWith("/yaban")) return "yaban";
    if (location.startsWith("/beauty")) return "shebei";
    return "maidong";
  })();

  // 命中当前用户的定制入口（按 username 或 id）
  const myCustomEntries = CUSTOM_ENTRIES.filter(
    (e) =>
      (e.matchUsername && user?.username === e.matchUsername) ||
      (e.matchId && user?.id === e.matchId)
  );

  // 1) 正式版本切换项
  if (canSwitchVersions) {
    // 可去的正式版本：开放版本集合 + 归属版本 + 当前所在版本
    const allowedKeys = new Set<string>(openVersionSet);
    if (activeVersionKey) allowedKeys.add(activeVersionKey);
    (versions || [])
      .filter((v: any) => allowedKeys.has(v.versionKey))
      .forEach((v: any) => {
        switchItems.push({
          key: v.versionKey,
          name: v.name,
          icon: undefined,
          path: v.landingPath || "/",
          viewingKey: v.versionKey,
          active: v.versionKey === activeVersionKey,
        });
      });
  }

  // 2) 定制入口（通用）：
  //    - 若用户已开启“允许切换版本”，把其命中的定制入口并入切换菜单（与版本一起切换）；
  //    - 若未开启切换，则保持旧行为（中间键直接跳定制页，见 handlePlusClick 兜底）。
  if (canSwitchVersions) {
    myCustomEntries.forEach((e) => {
      switchItems.push({
        key: e.key,
        name: e.name,
        icon: e.icon,
        path: e.path,
        external: e.external,
        active: e.pageMatch ? e.pageMatch(location) : false,
      });
    });
  }

  // 弹框里只展示「除当前所在版本之外」的可去目的地
  const menuItems = switchItems.filter((it) => !it.active);
  // 是否把中间按钮渲染为「切换键」：有 2 个及以上可进入项才有切换意义
  const showSwitcher = switchItems.length >= 2;
  // 中间按钮显示的图标：优先显示「当前所在版本/入口」的图标
  const currentSwitchItem =
    switchItems.find((it) => it.active) ||
    switchItems.find((it) => it.viewingKey === activeVersionKey) ||
    switchItems[0];

  const handleNavigation = (path: string) => {
    setShowLedgerMenu(false);
    setShowSwitchMenu(false);
    // 未登录用户点击人脉/錢脉时提示登录
    if (!user && (path === '/' || path.startsWith('/ledger') || path.startsWith('/parent'))) {
      import('sonner').then(({ toast }) => {
        toast('请先登录后使用此功能', {
          description: '登录后可查看个人人脉和账本数据',
          action: { label: '去登录', onClick: () => setLocation('/login') },
          duration: 3000,
        });
      });
      return;
    }
    setLocation(path);
  };

  // 切换项点击：跳转到目标版本/入口
  const handleSwitchItemClick = (item: SwitchItem) => {
    setShowSwitchMenu(false);
    if (item.active) return;
    // 外链定制入口：新窗口打开
    if (item.external) {
      window.open(item.path, "_blank");
      return;
    }
    if (item.viewingKey) {
      // 正式版本：记录用户手动选择的「查看版本」，让 HomeEntry / VersionGuard 尊重此选择
      try {
        sessionStorage.setItem("_viewing_version", item.viewingKey);
      } catch {}
    } else {
      // 定制入口（非正式版本）：清除查看版本标记，避免被版本守卫拽回
      try {
        sessionStorage.removeItem("_viewing_version");
      } catch {}
    }
    setLocation(item.path);
  };

  // 加号/奢贝/红酒/润仪按鈕点击逻辑
  const handlePlusClick = () => {
    // 有切换需求的用户：中间按钮作为「切换键」，弹出选择框
    if (showSwitcher) {
      setShowLedgerMenu(false);
      setShowSwitchMenu((o) => !o);
      return;
    }
    if (isCx8618) {
      // cx8618：跳转到红酒商会首页
      setShowLedgerMenu(false);
      setLocation('/wine');
    } else if (isStevenHuang) {
      // STEVEN_HUANG：跳转到IDEALIGHT红颜派商家主页
      setShowLedgerMenu(false);
      setLocation('/idealight');
    } else if (isHanming) {
      // 汉明：跳转到汉明专属产品页面
      setShowLedgerMenu(false);
      setLocation('/hanming');
    } else if (isYunting) {
      // yunting：跳转到算力中心商城
      setShowLedgerMenu(false);
      setLocation('/jiang/shop');
    } else if (isYaban) {
      // 牙伴用户：先进入3D开始页，再由开始页进入牙伴首页
      setShowLedgerMenu(false);
      setLocation('/yaban/intro');
    } else if (isYJH) {
      // YJH：跳转到数金研投网站
      setShowLedgerMenu(false);
      window.open('https://runyi.manus.space', '_blank');
    } else if (isLedgerPage) {
      // 钱脉页面：弹出选项菜单
      setShowLedgerMenu(!showLedgerMenu);
    } else {
      // 人脉页面（首页）：直接跳转到添加人脉
      setShowLedgerMenu(false);
      setLocation('/parent/contacts/add');
    }
  };

  // 判断激活状态
  const isContactsActive = !isLedgerPage && !isBeautyPage && !isWinePage && !isJiangPage;
  const isLedgerActive = isLedgerPage;

  // 中间按鈕样式
  const centerBtnBg = isWinePage
    ? 'bg-[#8B1A1A] border-4 border-[#C9A84C]/40 ring-2 ring-[#C9A84C]/30'
    : isBeautyPage
    ? 'bg-[#D32F2F] border-4 border-rose-200 ring-2 ring-rose-300'
    : isJiangPage
    ? 'bg-[#D32F2F] border-4 border-[#D32F2F]/30 ring-2 ring-[#D32F2F]/20'
    : isYaban
    ? 'bg-[#E3F2FD] border-4 border-[#90CAF9] ring-2 ring-[#90CAF9]/30'
    : showSwitcher
    ? 'bg-white border-0'
    : showLedgerMenu
    ? 'bg-gray-600 rotate-45 border-4 border-white'
    : 'bg-[#D32F2F] hover:bg-[#B71C1C] border-4 border-white';

  return (
    <>
      {/* 版本/入口切换弹出菜单 - 遮罩层 */}
      {showSwitchMenu && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setShowSwitchMenu(false)}
        />
      )}

      {/* 版本/入口切换弹出菜单 */}
      {showSwitchMenu && (
        <div className="fixed left-0 right-0 z-50 flex justify-center" style={{ bottom: '80px' }}>
          <div className="max-h-[60vh] w-52 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-gray-100 bg-white shadow-xl">
            <div className="flex items-center gap-1 border-b border-gray-50 px-3.5 py-2.5 text-[10px] font-medium text-gray-400">
              <ChevronsUpDown size={11} />
              切换版本 / 入口
            </div>
            {menuItems.map((item) => (
              <button
                key={item.key}
                type="button"
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[12px] text-gray-800 transition-colors hover:bg-[#FFF3F3]"
                onClick={() => handleSwitchItemClick(item)}
              >
                <VersionIcon
                  versionKey={item.viewingKey || item.key}
                  name={item.name}
                  src={item.icon}
                  size={24}
                />
                <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
                {item.active && (
                  <Check size={14} className="shrink-0" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 钱脉加号弹出菜单 - 遮罩层 */}
      {showLedgerMenu && (
        <div 
          className="fixed inset-0 z-40" 
          onClick={() => setShowLedgerMenu(false)} 
        />
      )}

      {/* 钱脉加号弹出菜单 */}
      {showLedgerMenu && (
        <div className="fixed left-0 right-0 z-50 flex justify-center" style={{ bottom: '80px' }}>
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden" style={{ width: 'auto', minWidth: '260px', maxWidth: '320px' }}>
            {/* 创建新账本 - 放在上面 */}
            <button
              className="w-full flex items-center gap-3 px-5 py-4 hover:bg-[#FFF3F3] transition-colors border-b border-gray-100"
              onClick={() => {
                setShowLedgerMenu(false);
                if (onCreateLedger) {
                  onCreateLedger();
                } else {
                  setLocation('/ledger/create-type');
                }
              }}
            >
              <div className="w-9 h-9 rounded-full bg-[#FFEBEE] flex items-center justify-center flex-shrink-0">
                <Plus className="w-5 h-5 text-[#D32F2F]" />
              </div>
              <div className="text-left flex-1">
                <div className="text-sm font-semibold text-gray-900">创建新的账本</div>
                <div className="text-xs text-gray-500">创建属于你的共享账本</div>
              </div>
            </button>
            
            {/* 加入他人账本 - 放在下面 */}
            <button
              className="w-full flex items-center gap-3 px-5 py-4 hover:bg-[#FFF3F3] transition-colors"
              onClick={() => {
                setShowLedgerMenu(false);
                if (onJoinLedger) {
                  onJoinLedger();
                }
              }}
            >
              <div className="w-9 h-9 rounded-full bg-[#FFEBEE] flex items-center justify-center flex-shrink-0">
                <Users className="w-5 h-5 text-[#D32F2F]" />
              </div>
              <div className="text-left flex-1">
                <div className="text-sm font-semibold text-gray-900">加入他人账本</div>
                <div className="text-xs text-gray-500">通过密钥加入共享账本</div>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* 底部导航栏 */}
      <nav className={`fixed bottom-0 left-0 right-0 z-50`}>
        <div className="max-w-md mx-auto">
          <div className={`px-6 py-3 flex justify-around items-center relative ${
            isWinePage
              ? 'bg-[#0d0505] border-t border-[#8B1A1A]/40 shadow-[0_-4px_20px_rgba(139,26,26,0.3)]'
              : 'bg-white border-t border-gray-100 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]'
          }`}>
            {/* 人脉按钮 */}
            <button
              onClick={() => handleNavigation('/')}
              className="flex flex-col items-center space-y-1 min-w-[60px]"
            >
              <Users className={`w-6 h-6 transition-colors duration-200 ${
                isContactsActive
                  ? 'text-[#D32F2F]'
                  : isWinePage
                  ? 'text-[#8a7a6a]'
                  : 'text-gray-400'
              }`} />
              <span className={`text-xs transition-colors duration-200 ${
                isContactsActive
                  ? 'text-[#D32F2F] font-bold'
                  : isWinePage
                  ? 'text-[#8a7a6a] font-medium'
                  : 'text-gray-400 font-medium'
              }`}>
                人脉
              </span>
            </button>

            {/* 加号/切换中间按钮 */}
            <button
              onClick={handlePlusClick}
              className="relative -mt-6"
            >
              <div className={`w-14 h-14 rounded-full flex flex-col items-center justify-center shadow-lg transition-all duration-200 overflow-hidden ${centerBtnBg}`}>
                {showSwitcher ? (
                  // 切换键：显示当前所在版本/入口的图标
                  currentSwitchItem ? (
                    <VersionIcon
                      versionKey={currentSwitchItem.viewingKey || currentSwitchItem.key}
                      name={currentSwitchItem.name}
                      src={currentSwitchItem.icon}
                      size={56}
                    />
                  ) : (
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#D32F2F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17 1l4 4-4 4" /><path d="M3 11V9a4 4 0 0 1 4-4h14" /><path d="M7 23l-4-4 4-4" /><path d="M21 13v2a4 4 0 0 1-4 4H3" />
                    </svg>
                  )
                ) : isCx8618 ? (
                  <Wine className="w-7 h-7 text-[#C9A84C]" />
                ) : isJiang ? (
                  <img src="https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/icons/293d3cd0db7a387005caa0207242d911a264d4fd-96w-q94.webp" className="w-10 h-10 object-cover rounded-full" alt="R1" />
                ) : isStevenHuang ? (
                  <img src="https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/icons/idealight-icon-white.png" className="w-full h-full object-cover" alt="IDEALIGHT" />
                ) : isHanming ? (
                  <span className="text-white text-xs font-bold leading-tight text-center">汉明</span>
                ) : isYaban ? (
                  <img src="https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/icons/cd6a0329d94283aed22bb26a9adf6fe6a23fda7a-96w-q94.webp" className="w-full h-full object-cover" alt="牙伴" />
                ) : isYunting ? (
                  <Cpu className="w-7 h-7 text-white" />
                ) : (
                  <Plus className="w-7 h-7 text-white" />
                )}
              </div>
            </button>

            {/* 钱脉按钮 */}
            <button
              onClick={() => handleNavigation('/ledger')}
              className="flex flex-col items-center space-y-1 min-w-[60px]"
            >
              <Wallet className={`w-6 h-6 transition-colors duration-200 ${
                isLedgerActive
                  ? 'text-[#D32F2F]'
                  : isWinePage
                  ? 'text-[#8a7a6a]'
                  : 'text-gray-400'
              }`} />
              <span className={`text-xs transition-colors duration-200 ${
                isLedgerActive
                  ? 'text-[#D32F2F] font-bold'
                  : isWinePage
                  ? 'text-[#8a7a6a] font-medium'
                  : 'text-gray-400 font-medium'
              }`}>
                钱脉
              </span>
            </button>
          </div>
          {/* iPhone Home条安全区 */}
          <div style={{ height: 'env(safe-area-inset-bottom, 0px)', background: 'inherit' }} className={isWinePage ? 'bg-[#0d0505]' : 'bg-white'} />
        </div>
      </nav>
    </>
  );
}
