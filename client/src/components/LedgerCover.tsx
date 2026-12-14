import type { CSSProperties, MouseEvent } from "react";
import { BarChart3, ChevronLeft, Notebook, Search, Settings } from "lucide-react";
import { UserAvatar } from "@/components/UserAvatar";
import cardCover from "@/assets/ledger-cover/card-105.jpg";
import headerCover from "@/assets/ledger-cover/header-105.jpg";

type VenueLedger = {
  id: number;
  name?: string | null;
  memberCount?: number | null;
  recordCount?: number | null;
  createdAt?: string | Date | null;
  campaign?: any;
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

export function VenueLedgerCard({
  ledger,
  isPinned,
  showNumber,
  onClick,
  onTogglePin,
}: VenueLedgerCardProps) {
  const created = ledger.createdAt ? new Date(ledger.createdAt).getTime() : Date.now();
  const days = Math.max(0, Math.floor((Date.now() - created) / 86400000));
  const memberCount = ledger.memberCount || 0;
  const recordCount = ledger.recordCount || 0;

  return (
    <div
      role="button"
      tabIndex={0}
      className="relative w-full cursor-pointer overflow-hidden transition-shadow hover:shadow-md"
      style={{
        height: 136,
        borderRadius: 18,
        background: "#1A0A00",
        boxShadow: "0 2px 9px rgba(84,45,25,0.12)",
      }}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") onClick();
      }}
    >
      <img
        src={cardCover}
        alt={`${ledger.name || "羊肉炉"}门头`}
        className="absolute inset-0 h-full w-full object-cover"
        style={{ objectPosition: "center 50%" }}
      />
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
            {ledger.name || "羊肉炉"}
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
          药膳羊肉炉 · 东北烧烤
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
  );
}

interface VenueLedgerHeaderProps {
  ledgerName: string;
  periodLabel: string;
  income: number;
  balance: number;
  expense: number;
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
  periodLabel,
  income,
  balance,
  expense,
  members,
  currentUser,
  onBack,
  onSearch,
  onReport,
  onSettings,
  showStats = true,
  showActions = true,
  subtitle = "药膳羊肉炉 · 东北烧烤",
  height = 190,
}: VenueLedgerHeaderProps) {
  const avatarMembers = (
    members && members.length > 0 ? members : currentUser ? [currentUser] : []
  ).slice(0, 3);
  const stats = [
    { label: `${periodLabel}总收入`, value: income },
    { label: `${periodLabel}总结余`, value: balance },
    { label: `${periodLabel}总支出`, value: expense },
  ];

  return (
    <div
      className="relative w-full overflow-hidden"
      style={{
        height,
        color: "#FFFFFF",
        backgroundImage: `url(${headerCover})`,
        backgroundSize: "cover",
        backgroundPosition: "center 45%",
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
          maxWidth: 160,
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
        <div className="flex items-center">
          {avatarMembers.map((member, index) => (
            <div
              key={`${member.userId || member.username || index}`}
              style={{
                width: 27,
                height: 27,
                marginLeft: index === 0 ? 0 : -10,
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
                  width: 27,
                  height: 27,
                  fontSize: 11,
                  borderWidth: 1.5,
                  borderColor: "rgba(255,255,255,0.94)",
                  boxShadow: "0 1px 4px rgba(0,0,0,0.35)",
                }}
              />
            </div>
          ))}
        </div>
        <div className="flex items-center" style={{ gap: 6 }}>
          <button type="button" aria-label="搜索账目" onClick={onSearch} style={headerButtonStyle}>
            <Search style={{ width: 14, height: 14 }} />
          </button>
          <button type="button" aria-label="查看统计" onClick={onReport} style={headerButtonStyle}>
            <BarChart3 style={{ width: 14, height: 14 }} />
          </button>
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
        <div
          style={{
            height: 1,
            marginBottom: 7,
            background:
              "linear-gradient(90deg, transparent, rgba(255,255,255,0.30) 10%, rgba(255,255,255,0.30) 90%, transparent)",
          }}
        />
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
    </div>
  );
}
