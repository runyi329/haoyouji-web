import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useLocation } from "wouter";
import {
  CalendarDays,
  ImageIcon,
  PawPrint,
  Plus,
  ShoppingBag,
  Users,
  Wallet,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import {
  BottomNav,
  Button,
  EmptyState,
  Loading,
  PageShell,
  SectionTitle,
} from "./WangkaUi";
import { WK, WK_BRAND_LOGO, formatDate, moneySuffix, wkPath } from "./wangka-theme";
import { WangkaLedgerRecordPage } from "./WangkaLedgerRecordPage";

type Direction = "expense" | "income";
type Filter = "all" | "shared" | number;

type LedgerRecord = {
  id: number;
  type: Direction;
  amount: number;
  categoryId: number | null;
  categoryName: string;
  description: string;
  images: string[];
  date: string;
  createdAt: string;
  createdBy: number;
  petId: number;
  petName: string;
  source: "manual" | "order";
  orderId: number | null;
  orderNo: string;
  orderImageUrl: string;
};

function todayInBeijing() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function petInitial(name: string) {
  return String(name || "毛").trim().slice(0, 1);
}

export function WangkaLedgerPage() {
  const [, navigate] = useLocation();
  const overview = trpc.wangka.ledger.overview.useQuery(undefined, { retry: 1 });

  const [period, setPeriod] = useState<"month" | "all">("all");
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedRecord, setSelectedRecord] = useState<LedgerRecord | null>(null);

  const data = overview.data;
  const pets = data?.pets || [];
  const records = data?.records || [];
  const currentMonth = todayInBeijing().slice(0, 7);

  const filteredRecords = useMemo(() => {
    return records.filter((record) => {
      if (period === "month" && !record.date.startsWith(currentMonth)) return false;
      if (filter === "all") return true;
      if (filter === "shared") return record.petId === 0;
      return record.petId === filter;
    });
  }, [records, filter, period, currentMonth]);

  const groupedRecords = useMemo(() => {
    const groups = new Map<string, LedgerRecord[]>();
    for (const record of filteredRecords) {
      const list = groups.get(record.date) || [];
      list.push(record);
      groups.set(record.date, list);
    }
    return Array.from(groups.entries());
  }, [filteredRecords]);

  const displayLedgerName = (value: string) => value.replace(/^全部毛孩子/, "毛孩子共享");
  const recordPetAvatar = (record: LedgerRecord) =>
    record.petId > 0 ? pets.find((pet) => pet.id === record.petId)?.avatarUrl || "" : "";
  const totalExpense = data
    ? period === "month"
      ? data.summary.monthExpense
      : data.summary.expense
    : 0;

  const goToAdd = () => navigate(wkPath("/ledger/new"));

  if (overview.isLoading) {
    return (
      <PageShell>
        <Loading text="正在整理账目…" />
      </PageShell>
    );
  }

  if (overview.isError || !data) {
    return (
      <PageShell>
        <div className="px-6 py-16 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full" style={{ background: WK.primarySoft }}>
            <Wallet size={26} style={{ color: WK.primary }} />
          </div>
          <div className="mt-3 text-sm font-semibold" style={{ color: WK.ink }}>账本暂时没打开</div>
          <p className="mt-1.5 text-xs leading-5" style={{ color: WK.muted }}>可能是网络波动，刷新一下再试试。</p>
          <Button className="mt-4" onClick={() => overview.refetch()}>重新加载</Button>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell className="pb-[calc(96px+env(safe-area-inset-bottom))]">
      <main className="px-4 pt-[calc(14px+env(safe-area-inset-top))]">
        <section
          className="relative overflow-hidden rounded-[28px] p-5 text-white"
          style={{ background: `linear-gradient(140deg, ${WK.primary} 0%, #7C2349 100%)` }}
        >
          <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-16 left-8 h-36 w-36 rounded-full bg-white/5" />
          <div className="relative">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="h-11 w-11 shrink-0">
                  <img
                    src={WK_BRAND_LOGO}
                    alt="旺咔"
                    className="h-full w-full object-contain drop-shadow-[0_6px_10px_rgba(46,10,25,0.38)]"
                  />
                </span>
                <div className="min-w-0">
                  <div className="text-[17px] font-bold">旺卡账本</div>
                  <div className="mt-0.5 text-[10px] text-white/60">记录给毛孩子一生的抚养费</div>
                </div>
              </div>
              <button
                type="button"
                onClick={goToAdd}
                aria-label="记一笔"
                title="记一笔"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/15 text-white shadow-[0_4px_12px_rgba(46,10,25,0.2)] backdrop-blur-sm active:scale-95"
              >
                <Plus size={20} />
              </button>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between text-[9px] text-white/55">
                <span>{period === "month" ? "本月支出拆分" : "全部支出拆分"}</span>
                <span>{pets.length + 1} 项 · 共 {filteredRecords.length} 笔</span>
              </div>
              <div className="mt-2 space-y-2">
                {pets.map((pet) => (
                  <div key={pet.id} className="flex min-w-0 items-center gap-1.5">
                    <span className="flex min-w-0 items-center gap-1.5">
                      {pet.avatarUrl ? (
                        <img src={pet.avatarUrl} alt="" className="h-5 w-5 shrink-0 rounded-full bg-[#FBEAF1] object-cover ring-1 ring-white/25" />
                      ) : (
                        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/15 text-white/80">
                          <PawPrint size={11} />
                        </span>
                      )}
                      <span className="truncate text-[10px] text-white/70">{pet.name}</span>
                    </span>
                    <span aria-hidden="true" className="mx-1 min-w-3 flex-1 border-b border-dotted border-white/45" />
                    <span className="shrink-0 text-[11px] font-semibold text-white/95">
                      {moneySuffix(period === "month" ? pet.monthExpense : pet.expense)}
                    </span>
                  </div>
                ))}
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <SharedPetsMark pets={pets} size={20} />
                    <span className="truncate text-[10px] text-white/70">毛孩子共享</span>
                  </span>
                  <span aria-hidden="true" className="mx-1 min-w-3 flex-1 border-b border-dotted border-white/45" />
                  <span className="shrink-0 text-[11px] font-semibold text-white/95">
                    {moneySuffix(period === "month" ? data.shared.monthExpense : data.shared.expense)}
                  </span>
                </div>
              </div>
              <div className="mt-2.5 flex items-center justify-between border-t border-white/15 pt-2">
                <span className="text-[10px] text-white/60">总计</span>
                <span className="text-[14px] font-semibold">{moneySuffix(totalExpense)}</span>
              </div>
            </div>

          </div>
        </section>

        <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
          <div className="flex shrink-0 rounded-full p-0.5" style={{ background: WK.paper, boxShadow: "0 4px 12px rgba(101,58,73,0.05)" }}>
            {(["all", "month"] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setPeriod(item)}
                className="rounded-full px-2.5 py-1.5 text-[10px] font-semibold transition-colors"
                style={{
                  background: period === item ? WK.primarySoft : "transparent",
                  color: period === item ? WK.primaryDark : WK.muted,
                }}
              >
                {item === "month" ? "本月" : "全部"}
              </button>
            ))}
          </div>
          <span aria-hidden="true" className="h-5 w-px shrink-0" style={{ background: WK.line }} />
          <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>全部宠物</FilterChip>
          {pets.map((pet) => (
            <FilterChip key={pet.id} active={filter === pet.id} onClick={() => setFilter(filter === pet.id ? "all" : pet.id)} avatarUrl={pet.avatarUrl}>
              {pet.name}
            </FilterChip>
          ))}
          <FilterChip
            active={filter === "shared"}
            onClick={() => setFilter(filter === "shared" ? "all" : "shared")}
            icon={<SharedPetsMark pets={pets} size={18} />}
          >
            共享
          </FilterChip>
        </div>

        <section className="mt-3">
          <SectionTitle
            title="账目明细"
            extra={<span className="text-[10px]" style={{ color: WK.muted }}>{filteredRecords.length} 笔</span>}
          />
          {!groupedRecords.length ? (
            <div className="rounded-[22px]" style={{ background: WK.paper }}>
              <EmptyState
                title={period === "month" ? "本月还没有账目" : "还没有账目"}
                description={
                  period === "month"
                    ? "这个月还没给毛孩子记账，切到“全部”可以看历史账目。"
                    : "记下第一笔给毛孩子的花费，账本会按狗狗自动归类。"
                }
                action={<Button onClick={goToAdd}><Plus size={15} /> 记一笔</Button>}
              />
            </div>
          ) : (
            groupedRecords.map(([recordDate, dayRecords]) => (
              <div key={recordDate} className="mb-3">
                <div className="mb-1.5 flex items-center gap-1 px-1 text-[10px] font-semibold" style={{ color: WK.muted }}>
                  <CalendarDays size={11} /> {formatDate(recordDate)}
                </div>
                <div className="overflow-hidden rounded-[16px]" style={{ background: WK.paper }}>
                  {dayRecords.map((record: LedgerRecord) => (
                    <button
                      key={record.id}
                      type="button"
                      onClick={() => setSelectedRecord(record)}
                      className="flex w-full items-center gap-2.5 border-b px-3 py-2.5 text-left last:border-b-0 active:bg-black/[0.02]"
                      style={{ borderColor: WK.line }}
                    >
                      <span className="relative h-9 w-9 shrink-0 rounded-full">
                        {record.source === "order" && record.orderImageUrl ? (
                          <>
                            <img
                              src={record.orderImageUrl}
                              alt=""
                              className="h-9 w-9 rounded-full bg-white object-cover ring-1 ring-black/5"
                            />
                            {recordPetAvatar(record) ? (
                              <img
                                src={recordPetAvatar(record)}
                                alt=""
                                className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full border-2 border-white bg-[#FBEAF1] object-cover"
                              />
                            ) : (
                              <span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center overflow-hidden rounded-full border-2 border-white bg-[#FBEAF1]">
                                <img src={WK_BRAND_LOGO} alt="旺咔" className="h-full w-full object-contain p-[1px]" />
                              </span>
                            )}
                          </>
                        ) : recordPetAvatar(record) ? (
                          <img
                            src={recordPetAvatar(record)}
                            alt={record.petName}
                            className="h-9 w-9 rounded-full bg-[#FBEAF1] object-cover"
                          />
                        ) : (
                          <span
                            className="grid h-9 w-9 place-items-center rounded-full"
                            style={{
                              background: record.source === "order" ? WK.warningSoft : record.petId <= 0 ? "transparent" : WK.primarySoft,
                              color: record.source === "order" ? WK.warning : record.petId <= 0 ? WK.accent : WK.primary,
                            }}
                          >
                            {record.source === "order" ? (
                              <ShoppingBag size={16} />
                            ) : record.petId <= 0 ? (
                              <SharedPetsMark pets={pets} size={36} />
                            ) : (
                              <PawPrint size={16} />
                            )}
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-center gap-1">
                          <span className="truncate text-[13px] font-semibold" style={{ color: WK.ink }}>
                            {record.source === "order" ? "商城订单" : record.description || displayLedgerName(record.categoryName)}
                          </span>
                          {record.source === "order" ? (
                            <span className="shrink-0 rounded-full px-1.5 py-0.5 text-[8px] font-semibold" style={{ background: WK.warningSoft, color: WK.warning }}>
                              自动
                            </span>
                          ) : null}
                          {record.images?.length ? (
                            <span className="inline-flex shrink-0 items-center gap-0.5 text-[9px]" style={{ color: WK.subtle }}>
                              <ImageIcon size={10} />{record.images.length > 1 ? record.images.length : ""}
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-px block truncate text-[10px]" style={{ color: WK.muted }}>
                          {record.source === "order"
                            ? `${displayLedgerName(record.petName)} · ${record.orderNo}`
                            : displayLedgerName(record.categoryName)}
                        </span>
                      </span>
                      <span className="shrink-0 text-[13px] font-bold" style={{ color: record.type === "expense" ? WK.success : WK.danger }}>
                        {record.type === "expense" ? "-" : "+"}{moneySuffix(record.amount)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </section>
      </main>

      {!selectedRecord ? <BottomNav active="ledger" /> : null}

      {selectedRecord ? (
        <WangkaLedgerRecordPage
          record={selectedRecord}
          pets={pets}
          onClose={() => setSelectedRecord(null)}
          onUpdated={setSelectedRecord}
        />
      ) : null}
    </PageShell>
  );
}

export function SharedPetsMark({
  pets,
  size = 24,
}: {
  pets: Array<{ id: number; name: string; avatarUrl: string }>;
  size?: number;
}) {
  const shown = pets.slice(0, 4);
  if (!shown.length) {
    return (
      <span className="grid shrink-0 place-items-center rounded-full" style={{ width: size, height: size, background: WK.accentSoft, color: WK.accent }}>
        <Users size={Math.round(size * 0.55)} />
      </span>
    );
  }
  const border = Math.max(1, Math.round(size * 0.06));
  const frontPet = shown.find((pet) => Boolean(pet.avatarUrl)) || shown[0];
  const others = shown.filter((pet) => pet.id !== frontPet.id);
  type Slot = { pet: (typeof shown)[number]; left: number; top: number; diameter: number; zIndex: number };
  let slots: Slot[];
  if (shown.length === 1) {
    slots = [{ pet: frontPet, left: 0, top: 0, diameter: size, zIndex: 1 }];
  } else if (shown.length === 2) {
    const diameter = size * 0.72;
    const top = (size - diameter) / 2;
    slots = [
      { pet: others[0], left: 0, top, diameter, zIndex: 1 },
      { pet: frontPet, left: size - diameter, top, diameter, zIndex: 2 },
    ];
  } else if (shown.length === 3) {
    const diameter = size * 0.56;
    const bottomTop = size - diameter;
    slots = [
      { pet: others[0], left: size * 0.02, top: bottomTop, diameter, zIndex: 1 },
      { pet: others[1], left: size - diameter - size * 0.02, top: bottomTop, diameter, zIndex: 2 },
      { pet: frontPet, left: (size - diameter) / 2, top: 0, diameter, zIndex: 3 },
    ];
  } else {
    const diameter = size * 0.52;
    const inset = size * 0.02;
    const rightLeft = size - diameter - inset;
    const bottomTop = size - diameter;
    slots = [
      { pet: others[0], left: inset, top: 0, diameter, zIndex: 1 },
      { pet: others[1], left: rightLeft, top: 0, diameter, zIndex: 2 },
      { pet: others[2], left: inset, top: bottomTop, diameter, zIndex: 3 },
      { pet: frontPet, left: rightLeft, top: bottomTop, diameter, zIndex: 4 },
    ];
  }
  return (
    <span
      className="relative inline-block shrink-0"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {slots.map(({ pet, left, top, diameter, zIndex }) => {
        const style: CSSProperties = {
          width: diameter,
          height: diameter,
          left,
          top,
          border: `${border}px solid ${WK.paper}`,
          zIndex,
        };
        return pet.avatarUrl ? (
          <img key={pet.id} src={pet.avatarUrl} alt="" className="absolute rounded-full object-cover" style={style} />
        ) : (
          <span
            key={pet.id}
            className="absolute grid place-items-center rounded-full font-bold"
            style={{ ...style, background: WK.primarySoft, color: WK.primary, fontSize: Math.max(6, Math.round(diameter * 0.32)) }}
          >
            {petInitial(pet.name)}
          </span>
        );
      })}
    </span>
  );
}

function FilterChip({
  active,
  onClick,
  avatarUrl,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  avatarUrl?: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-semibold active:scale-95"
      style={{
        borderColor: active ? WK.primary : WK.line,
        background: active ? WK.primarySoft : WK.paper,
        color: active ? WK.primaryDark : WK.text,
      }}
    >
      {icon ? <span className="shrink-0">{icon}</span> : avatarUrl ? <img src={avatarUrl} alt="" className="h-4 w-4 rounded-full bg-[#FBEAF1] object-cover" /> : null}
      {children}
    </button>
  );
}
