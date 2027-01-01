import { useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Notebook,
  Search,
  Settings,
  Image as ImageIcon,
  X,
} from "lucide-react";
import { UserAvatar } from "@/components/UserAvatar";
import { getVenueLedger, resolveVenueCover } from "@/data/venueLedgers";

type VenueLedger = {
  id: number;
  name?: string | null;
  memberCount?: number | null;
  recordCount?: number | null;
  createdAt?: string | Date | null;
  campaign?: any;
  venueCardUrl?: string | null;
  venueHeaderUrl?: string | null;
  venueSubtitle?: string | null;
};

type VenueMember = {
  userId?: number;
  username?: string | null;
  nickname?: string | null;
  avatar?: string | null;
};

interface VenueLedgerCardProps {
  ledger: VenueLedger;
  isPinned: boolean;
  showNumber: boolean;
  onClick: () => void;
  onTogglePin: (event: MouseEvent<HTMLButtonElement>) => void;
  /** 下拉展开的六个操作（搜索、共享、报表、导出、设置、封存） */
  expanded?: boolean;
  onToggleExpand?: () => void;
  onSearch?: () => void;
  onShare?: () => void;
  onReport?: () => void;
  onExport?: () => void;
  onSettings?: () => void;
  onArchive?: () => void;
}

const CARD_NAME_FONT = '"Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", serif';

const tagStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 4,
  flexShrink: 0,
  padding: "2px 6px",
  border: "1px solid rgba(231,179,106,0.72)",
  borderRadius: 5,
  background: "rgba(30,8,4,0.30)",
  color: "#E7B36A",
  fontSize: 9,
  lineHeight: "13px",
  whiteSpace: "nowrap",
  textShadow: "0 1px 5px rgba(0,0,0,0.55)",
};

/**
 * 105 定制卡片按自然日展示开账天数：当天创建为 0 天，跨到第二天即为 1 天。
 * 不用“满 24 小时”计算，避免昨天创建、今天仍未满一天时一直显示 0 天。
 */
function getCalendarDaysSince(createdAt?: string | Date | null): number {
  if (!createdAt) return 0;
  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) return 0;
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const createdStart = new Date(created.getFullYear(), created.getMonth(), created.getDate()).getTime();
  return Math.max(0, Math.round((todayStart - createdStart) / 86400000));
}

export function VenueLedgerCard({
  ledger,
  isPinned,
  showNumber,
  onClick,
  onTogglePin,
  expanded = false,
  onToggleExpand,
  onSearch,
  onShare,
  onReport,
  onExport,
  onSettings,
  onArchive,
}: VenueLedgerCardProps) {
  const actions = [
    { label: "搜索", run: onSearch },
    { label: "共享", run: onShare },
    { label: "报表", run: onReport },
    { label: "导出", run: onExport },
    { label: "设置", run: onSettings },
    { label: "封存", run: onArchive },
  ].filter((a) => typeof a.run === "function");
  const { config: venue, cardImage, subtitle } = resolveVenueCover(ledger.id, ledger);
  const days = getCalendarDaysSince(ledger.createdAt);
  const memberCount = ledger.memberCount || 0;
  const recordCount = ledger.recordCount || 0;

  return (
    <div
      className="w-full overflow-hidden"
      style={{
        borderRadius: 18,
        background: "#1A0A00",
        boxShadow: "0 2px 9px rgba(84,45,25,0.12)",
      }}
    >
    <div
      role="button"
      tabIndex={0}
      className="relative w-full cursor-pointer transition-shadow hover:shadow-md"
      style={{
        height: 136,
        background: "#1A0A00",
      }}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") onClick();
      }}
    >
      {cardImage ? (
        <img
          src={cardImage}
          alt={`${ledger.name || venue?.name || ""}门头`}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: "center 50%" }}
        />
      ) : (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-1"
          style={{
            background: "radial-gradient(circle at 78% 30%, rgba(231,179,106,0.30), transparent 52%), linear-gradient(135deg, #3A0D08 0%, #1A0A00 60%, #0E0500 100%)",
          }}
        >
          <ImageIcon aria-hidden="true" style={{ width: 26, height: 26, color: "rgba(231,179,106,0.78)" }} strokeWidth={1.5} />
          <span style={{ fontSize: 10, lineHeight: "14px", color: "rgba(240,212,160,0.82)", letterSpacing: "0.08em" }}>上传封面 · 门头照片</span>
        </div>
      )}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(20,4,2,0.10) 0%, transparent 24%, transparent 52%, rgba(20,4,2,0.16) 100%), linear-gradient(90deg, rgba(20,4,2,0.10) 0%, transparent 38%)",
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0"
        style={{
          padding: "0 12px 7px",
          background:
            "linear-gradient(0deg, rgba(20,4,2,0.62) 0%, rgba(20,4,2,0.36) 58%, rgba(20,4,2,0) 100%)",
        }}
      >
        <div className="flex items-center" style={{ gap: 7 }}>
          <Notebook
            aria-hidden="true"
            style={{ width: 15, height: 19, color: "#E7B36A", flexShrink: 0 }}
            strokeWidth={1.8}
          />
          <span
            className="truncate font-bold"
            style={{
              fontFamily: CARD_NAME_FONT,
              fontSize: 19,
              lineHeight: "22px",
              letterSpacing: "0.01em",
              color: "rgba(255,255,255,0.84)",
              textShadow: "0 1px 6px rgba(0,0,0,0.62)",
            }}
          >
            {ledger.name || venue?.name}
          </span>
          {showNumber && (
            <span
              style={{
                flexShrink: 0,
                fontSize: 10,
                lineHeight: "13px",
                fontWeight: 400,
                color: "rgba(255,255,255,0.45)",
              }}
            >
              #{ledger.id}
            </span>
          )}
        </div>
        <div
          className="truncate"
          style={{
            fontSize: 10,
            lineHeight: "13px",
            fontWeight: 500,
            letterSpacing: "0.04em",
            color: "rgba(255,255,255,0.96)",
            textShadow: "0 1px 6px rgba(0,0,0,0.74)",
          }}
        >
          {subtitle}
        </div>
        <div className="flex items-center justify-between" style={{ gap: 8, marginTop: 1 }}>
          <div
            className="flex min-w-0 items-center"
            style={{
              gap: 6,
              fontSize: 12,
              lineHeight: "17px",
              color: "rgba(255,255,255,0.97)",
              textShadow: "0 1px 6px rgba(0,0,0,0.72)",
              whiteSpace: "nowrap",
            }}
          >
            <span>
              <b style={{ color: "#FFFFFF", fontSize: 14, marginRight: 1 }}>{memberCount}</b>
              人共享
            </span>
            <span style={{ width: 1, height: 10, background: "rgba(255,255,255,0.32)" }} />
            <span>开账 {days} 天</span>
            <span style={{ width: 1, height: 10, background: "rgba(255,255,255,0.32)" }} />
            <span>{recordCount} 条账目</span>
            {onToggleExpand && (
              <button
                type="button"
                aria-label={expanded ? "收起操作" : "展开操作"}
                aria-expanded={expanded}
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleExpand();
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 20,
                  height: 20,
                  flexShrink: 0,
                  marginLeft: 1,
                  padding: 0,
                  border: "none",
                  background: "transparent",
                  color: "#E7B36A",
                  cursor: "pointer",
                }}
              >
                <ChevronDown
                  aria-hidden="true"
                  style={{
                    width: 12,
                    height: 12,
                    transition: "transform 0.2s ease",
                    transform: expanded ? "rotate(180deg)" : "none",
                  }}
                />
              </button>
            )}
          </div>
          <div className="flex flex-shrink-0 items-center" style={{ gap: 6 }}>
            {ledger.campaign && (
              <span style={tagStyle}>
                <span
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: "50%",
                    background: "#F0C478",
                    boxShadow: "0 0 4px rgba(240,196,120,0.65)",
                    flexShrink: 0,
                  }}
                />
                活动中
              </span>
            )}
            <button
              type="button"
              aria-label={isPinned ? "取消置顶" : "置顶"}
              onClick={(event) => {
                event.stopPropagation();
                onTogglePin(event);
              }}
              style={{
                ...tagStyle,
                cursor: "pointer",
                opacity: isPinned ? 1 : 0.72,
              }}
            >
              {isPinned ? "已置顶" : "置顶"}
            </button>
          </div>
        </div>
      </div>
    </div>
      {expanded && actions.length > 0 && (
        <div className="grid grid-cols-3 gap-2 border-t border-gray-100 bg-white p-3" onClick={(event) => event.stopPropagation()}>
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              className="h-8 rounded-xl bg-[#FAF3ED] text-xs font-medium text-[#757575] transition-colors hover:bg-gray-100"
              onClick={(event) => {
                event.stopPropagation();
                action.run?.();
              }}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export type VenueStatsPeriod = "day" | "yesterday" | "dayBefore" | "last7" | "last30" | "week" | "month" | "quarter" | "year" | "custom" | "all";

interface VenueLedgerHeaderProps {
  ledgerName: string;
  expense: number;
  income: number;
  balance: number;
  statsPeriod: VenueStatsPeriod;
  onStatsPeriodChange: (period: VenueStatsPeriod) => void;
  customStartDate: string;
  customEndDate: string;
  onCustomRangeApply: (startDate: string, endDate: string) => void;
  members?: VenueMember[];
  currentUser?: VenueMember | null;
  onBack: () => void;
  onSearch: () => void;
  onReport: () => void;
  onSettings?: () => void;
  showStats?: boolean;
  showActions?: boolean;
  subtitle?: string;
  height?: number;
  address?: string | null;
  onAddress?: () => void;
  /** 相册入口（菜单融合在相册里）。 */
  onGallery?: () => void;
  /** 创始人/管理员：点开头像查看全部成员并添加、移除。 */
  onMembers?: () => void;
}

const headerButtonStyle: CSSProperties = {
  width: 27,
  height: 27,
  borderRadius: "50%",
  border: "1px solid rgba(231,179,106,0.66)",
  background: "rgba(30,5,3,0.34)",
  color: "#F3D6A2",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
  cursor: "pointer",
};

export function VenueLedgerHeader({
  ledgerName,
  expense,
  income,
  balance,
  statsPeriod,
  onStatsPeriodChange,
  customStartDate,
  customEndDate,
  onCustomRangeApply,
  members,
  currentUser,
  onBack,
  onSearch,
  onReport,
  onSettings,
  showStats = true,
  showActions = true,
  subtitle = "",
  height = 190,
  address,
  onAddress,
  onGallery,
  onMembers,
  coverImage,
  coverPosition,
}: VenueLedgerHeaderProps & { coverImage?: string; coverPosition?: string }) {
  const [showCustomRange, setShowCustomRange] = useState(false);
  const periodOptions: { value: VenueStatsPeriod; label: string }[] = [
    { value: "day", label: "今天" },
    { value: "yesterday", label: "昨天" },
    { value: "dayBefore", label: "前天" },
    { value: "last7", label: "近7天" },
    { value: "last30", label: "近30天" },
    { value: "week", label: "本周" },
    { value: "month", label: "本月" },
    { value: "quarter", label: "本季度" },
    { value: "year", label: "本年" },
    { value: "custom", label: "自定义" },
    { value: "all", label: "全部" },
  ];
  const periodOptions0 = periodOptions;
  const [showPeriodMenu, setShowPeriodMenu] = useState(false);
  const [periodMenuPos, setPeriodMenuPos] = useState<{ top: number; right: number } | null>(null);
  const selectedPeriodLabel = periodOptions0.find((option) => option.value === statsPeriod)?.label ?? "自定义";
  const [draftStart, setDraftStart] = useState(customStartDate);
  const [draftEnd, setDraftEnd] = useState(customEndDate);
  const avatarMembers = (
    members && members.length > 0 ? members : currentUser ? [currentUser] : []
  ).slice(0, 3);
  const stats = [
    { label: "总支出", value: expense },
    { label: "总收入", value: income },
    { label: "总结余", value: balance },
  ];
  const customRangeInvalid =
    !draftStart || !draftEnd || draftStart > draftEnd;

  const handlePeriodChange = (value: string) => {
    const next = value as VenueStatsPeriod;
    if (next === "custom") {
      setDraftStart(customStartDate);
      setDraftEnd(customEndDate);
      setShowCustomRange(true);
      return;
    }
    onStatsPeriodChange(next);
  };

  const applyCustomRange = () => {
    if (customRangeInvalid) return;
    onCustomRangeApply(draftStart, draftEnd);
    setShowCustomRange(false);
  };

  return (
    <div
      className="relative w-full overflow-hidden"
      style={{
        height,
        color: "#FFFFFF",
        ...(coverImage
          ? { backgroundImage: `url(${coverImage})`, backgroundSize: "cover", backgroundPosition: coverPosition || "center 45%", backgroundRepeat: "no-repeat" }
          : { backgroundImage: "radial-gradient(circle at 80% 18%, rgba(231,179,106,0.26), transparent 52%), linear-gradient(160deg, #4A100A 0%, #1A0A00 62%, #0D0400 100%)" }),
        marginBottom: 16,
      }}
    >
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(20,4,2,0.18) 0%, rgba(68,9,6,0.22) 36%, rgba(88,12,8,0.48) 72%, rgba(92,13,9,0.62) 100%), radial-gradient(circle at 24% 38%, rgba(24,3,2,0.24), transparent 46%)",
        }}
      />

      <button
        type="button"
        aria-label="返回"
        onClick={onBack}
        style={{
          ...headerButtonStyle,
          position: "absolute",
          zIndex: 3,
          left: 12,
          top: 12,
        }}
      >
        <ChevronLeft style={{ width: 16, height: 16 }} />
      </button>

      <div
        style={{
          position: "absolute",
          zIndex: 2,
          left: 46,
          top: 8,
          maxWidth: 155,
        }}
      >
        <div
          className="truncate"
          style={{
            fontFamily: CARD_NAME_FONT,
            fontSize: 22,
            fontWeight: 600,
            lineHeight: "26px",
            letterSpacing: "0.02em",
            textShadow: "0 1px 5px rgba(0,0,0,0.55)",
          }}
        >
          {ledgerName}
        </div>
        <div
          className="truncate"
          style={{
            marginTop: 4,
            fontSize: 8,
            lineHeight: "11px",
            letterSpacing: "0.08em",
            color: "rgba(247,220,172,0.92)",
            textShadow: "0 1px 4px rgba(0,0,0,0.55)",
            whiteSpace: "nowrap",
          }}
        >
          {subtitle}
        </div>
      </div>

      {showActions && (
      <div
        className="flex items-center"
        style={{
          position: "absolute",
          zIndex: 3,
          right: 12,
          top: 12,
          gap: 8,
        }}
      >
        <div className="flex items-center" style={{ gap: 6 }}>
          <button type="button" aria-label="搜索账目" onClick={onSearch} style={headerButtonStyle}>
            <Search style={{ width: 14, height: 14 }} />
          </button>
          <button type="button" aria-label="查看统计" onClick={onReport} style={headerButtonStyle}>
            <BarChart3 style={{ width: 14, height: 14 }} />
          </button>
          {onGallery && (
            <button type="button" aria-label="打开门店相册" onClick={onGallery} style={headerButtonStyle}>
              <ImageIcon style={{ width: 14, height: 14 }} />
            </button>
          )}
          {onSettings && (
            <button type="button" aria-label="账本设置" onClick={onSettings} style={headerButtonStyle}>
              <Settings style={{ width: 14, height: 14 }} />
            </button>
          )}
        </div>
      </div>
      )}

      {showStats && (
      <div
        style={{
          position: "absolute",
          zIndex: 2,
          left: 12,
          right: 12,
          bottom: 12,
        }}
      >
        {avatarMembers.length > 0 && (
        <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: 7 }}>
          <button
            type="button"
            className="flex items-center"
            onClick={onMembers}
            disabled={!onMembers}
            aria-label={onMembers ? "查看和管理账本成员" : undefined}
            style={{ cursor: onMembers ? "pointer" : "default" }}
          >
            {avatarMembers.map((member, index) => (
              <div
                key={`${member.userId || member.username || index}`}
                style={{
                  width: 24,
                  height: 24,
                  marginLeft: index === 0 ? 0 : -8,
                  zIndex: 3 - index,
                  position: "relative",
                  flexShrink: 0,
                }}
              >
                <UserAvatar
                  username={member.username}
                  avatar={member.avatar}
                  nickname={member.nickname}
                  size="sm"
                  style={{
                    width: 24,
                    height: 24,
                    fontSize: 10,
                    borderWidth: 1.5,
                    borderColor: "rgba(255,255,255,0.94)",
                    boxShadow: "0 1px 4px rgba(0,0,0,0.35)",
                  }}
                />
              </div>
            ))}
          </button>
        </div>
        )}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginBottom: 7,
          }}
        >
          {address && onAddress && (
            <button
              type="button"
              onClick={onAddress}
              aria-label="查看门店地址和地图"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                flexShrink: 0,
                minWidth: 0,
                padding: "3px 8px 3px 6px",
                border: "1px solid rgba(231,179,106,0.42)",
                borderRadius: 999,
                background: "rgba(46,6,4,0.58)",
                backdropFilter: "blur(6px)",
                color: "#F7DCAC",
                cursor: "pointer",
              }}
            >
              <MapPin
                aria-hidden="true"
                style={{ width: 10, height: 10, color: "#E7B36A", flexShrink: 0 }}
                strokeWidth={2}
              />
              <span
                style={{
                  maxWidth: 154,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  fontSize: 9.5,
                  lineHeight: "13px",
                  fontWeight: 500,
                  letterSpacing: "0.01em",
                  textShadow: "0 1px 4px rgba(0,0,0,0.55)",
                }}
              >
                {address}
              </span>
              <ChevronRight
                aria-hidden="true"
                style={{ width: 9, height: 9, color: "rgba(247,220,172,0.72)", flexShrink: 0 }}
                strokeWidth={2}
              />
            </button>
          )}
          <div
            style={{
              height: 1,
              flex: 1,
              background:
                "linear-gradient(90deg, transparent, rgba(255,255,255,0.30) 8%, rgba(255,255,255,0.30) 100%)",
            }}
          />
          <button
            type="button"
            aria-label="统计周期"
            aria-haspopup="listbox"
            aria-expanded={showPeriodMenu}
            onClick={(event) => {
              if (showPeriodMenu) {
                setShowPeriodMenu(false);
                return;
              }
              const rect = event.currentTarget.getBoundingClientRect();
              setPeriodMenuPos({ top: rect.bottom + 6, right: Math.max(8, window.innerWidth - rect.right) });
              setShowPeriodMenu(true);
            }}
            style={{
              position: "relative",
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              border: "1px solid rgba(231,179,106,0.52)",
              borderRadius: 999,
              background: "rgba(46,6,4,0.58)",
              color: "#F7DCAC",
              fontSize: 10,
              lineHeight: "14px",
              fontWeight: 500,
              letterSpacing: "0.02em",
              padding: "3px 21px 3px 9px",
              backdropFilter: "blur(6px)",
              cursor: "pointer",
              outline: "none",
            }}
          >
            {selectedPeriodLabel}
            <ChevronDown
              aria-hidden="true"
              style={{ position: "absolute", right: 6, width: 10, height: 10, color: "#F7DCAC", pointerEvents: "none" }}
              strokeWidth={2}
            />
          </button>
        </div>
        {showPeriodMenu &&
          periodMenuPos &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              role="presentation"
              onClick={() => setShowPeriodMenu(false)}
              style={{ position: "fixed", inset: 0, zIndex: 1200 }}
            >
              <div
                role="listbox"
                aria-label="统计周期"
                onClick={(event) => event.stopPropagation()}
                style={{
                  position: "absolute",
                  top: periodMenuPos.top,
                  right: periodMenuPos.right,
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  width: 186,
                  padding: 6,
                  borderRadius: 12,
                  border: "1px solid rgba(231,179,106,0.5)",
                  background: "#FFF8EF",
                  boxShadow: "0 8px 24px rgba(40,10,0,0.28)",
                }}
              >
                {[periodOptions.slice(0, 3), periodOptions.slice(3)].map((group, groupIndex) => (
                <div
                  key={groupIndex}
                  style={{
                    display: "grid",
                    gridTemplateColumns: groupIndex === 0 ? "1fr 1fr 1fr" : "1fr 1fr",
                    gap: 4,
                  }}
                >
                {group.map((option) => {
                  const active = statsPeriod === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setShowPeriodMenu(false);
                        handlePeriodChange(option.value);
                      }}
                      style={{
                        border: active ? "1px solid rgba(232,96,28,0.7)" : "1px solid rgba(58,20,0,0.12)",
                        borderRadius: 8,
                        background: active ? "rgba(232,96,28,0.14)" : "#FFFFFF",
                        color: active ? "#B4470E" : "#3A1206",
                        fontSize: 11,
                        lineHeight: "16px",
                        fontWeight: active ? 600 : 500,
                        padding: "6px 4px",
                        cursor: "pointer",
                        textAlign: "center",
                      }}
                    >
                      {option.label}
                    </button>
                  );
                })}
                </div>
                ))}
              </div>
            </div>,
            document.body,
          )}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            gap: 6,
          }}
        >
          {stats.map((stat) => (
            <div
              key={stat.label}
              style={{
                height: 54,
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.10)",
                background: "rgba(46,6,4,0.44)",
                backdropFilter: "blur(6px)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                minWidth: 0,
              }}
            >
              <div
                style={{
                  fontSize: 9,
                  lineHeight: "12px",
                  color: "rgba(255,255,255,0.84)",
                  textAlign: "center",
                  whiteSpace: "nowrap",
                }}
              >
                {stat.label}
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "center",
                  gap: 3,
                  fontSize: 16,
                  lineHeight: "22px",
                  fontWeight: 500,
                  letterSpacing: "0.01em",
                  textAlign: "center",
                  textShadow: "0 1px 5px rgba(0,0,0,0.38)",
                }}
              >
                {Number(stat.value || 0).toFixed(2)}
                <span
                  style={{
                    fontSize: 8.5,
                    lineHeight: 1,
                    fontWeight: 400,
                    color: "rgba(255,255,255,0.72)",
                  }}
                >
                  元
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
      )}

      {showCustomRange &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="presentation"
            onClick={() => setShowCustomRange(false)}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 1200,
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "center",
              background: "rgba(20,4,2,0.48)",
              backdropFilter: "blur(2px)",
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="自定义统计周期"
              onClick={(event) => event.stopPropagation()}
              style={{
                width: "100%",
                maxWidth: 430,
                background: "#FFF9F1",
                borderRadius: "20px 20px 0 0",
                padding: "18px 18px calc(18px + env(safe-area-inset-bottom))",
                color: "#2B120A",
                boxShadow: "0 -10px 34px rgba(0,0,0,0.28)",
                boxSizing: "border-box",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: 12,
                  marginBottom: 16,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                  <CalendarDays style={{ width: 19, height: 19, color: "#A33B2A" }} />
                  <div>
                    <div style={{ fontSize: 16, lineHeight: "20px", fontWeight: 600 }}>
                      自定义统计周期
                    </div>
                    <div style={{ marginTop: 3, fontSize: 11, lineHeight: "15px", color: "#8A6A5A" }}>
                      选择起止日期，按自然日统计
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="关闭"
                  onClick={() => setShowCustomRange(false)}
                  style={{
                    width: 28,
                    height: 28,
                    border: "1px solid #E7D5C6",
                    borderRadius: "50%",
                    background: "#FFFDF9",
                    color: "#6B4A3A",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <X style={{ width: 14, height: 14 }} />
                </button>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <label style={{ display: "block", minWidth: 0 }}>
                  <span style={{ display: "block", marginBottom: 6, fontSize: 11, color: "#8A6A5A" }}>
                    开始日期
                  </span>
                  <input
                    type="date"
                    value={draftStart}
                    max={draftEnd || undefined}
                    onChange={(event) => setDraftStart(event.target.value)}
                    style={{
                      width: "100%",
                      maxWidth: "100%",
                      minWidth: 0,
                      height: 40,
                      border: "1px solid #E7D5C6",
                      borderRadius: 10,
                      background: "#FFFDF9",
                      color: "#2B120A",
                      padding: "0 7px",
                      fontSize: 13,
                      boxSizing: "border-box",
                    }}
                  />
                </label>
                <label style={{ display: "block", minWidth: 0 }}>
                  <span style={{ display: "block", marginBottom: 6, fontSize: 11, color: "#8A6A5A" }}>
                    结束日期
                  </span>
                  <input
                    type="date"
                    value={draftEnd}
                    min={draftStart || undefined}
                    onChange={(event) => setDraftEnd(event.target.value)}
                    style={{
                      width: "100%",
                      maxWidth: "100%",
                      minWidth: 0,
                      height: 40,
                      border: "1px solid #E7D5C6",
                      borderRadius: 10,
                      background: "#FFFDF9",
                      color: "#2B120A",
                      padding: "0 7px",
                      fontSize: 13,
                      boxSizing: "border-box",
                    }}
                  />
                </label>
              </div>

              <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                <button
                  type="button"
                  onClick={() => setShowCustomRange(false)}
                  style={{
                    flex: 1,
                    height: 42,
                    border: "1px solid #E7D5C6",
                    borderRadius: 12,
                    background: "#FFFDF9",
                    color: "#6B4A3A",
                    fontSize: 14,
                    fontWeight: 500,
                  }}
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={customRangeInvalid}
                  onClick={applyCustomRange}
                  style={{
                    flex: 1.4,
                    height: 42,
                    border: "none",
                    borderRadius: 12,
                    background: customRangeInvalid ? "#D9C7BA" : "#A33B2A",
                    color: "#FFFFFF",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: customRangeInvalid ? "not-allowed" : "pointer",
                  }}
                >
                  确定
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
