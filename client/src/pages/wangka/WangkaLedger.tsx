import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  CalendarDays,
  Check,
  PawPrint,
  Plus,
  ShoppingBag,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import {
  BottomNav,
  Button,
  EmptyState,
  Loading,
  PageShell,
  SectionTitle,
  inputStyle,
} from "./WangkaUi";
import { WK, WK_BRAND_LOGO, formatDate, moneySuffix } from "./wangka-theme";

type Direction = "expense" | "income";
type Filter = "all" | "shared" | number;

type LedgerRecord = {
  id: number;
  type: Direction;
  amount: number;
  categoryId: number | null;
  categoryName: string;
  description: string;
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
  const utils = trpc.useUtils();
  const overview = trpc.wangka.ledger.overview.useQuery(undefined, { retry: 1 });

  const [period, setPeriod] = useState<"month" | "all">("all");
  const [filter, setFilter] = useState<Filter>("all");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [direction, setDirection] = useState<Direction>("expense");
  const [petId, setPetId] = useState(0);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayInBeijing());
  const [selectedRecord, setSelectedRecord] = useState<LedgerRecord | null>(null);
  const [assignRecord, setAssignRecord] = useState<LedgerRecord | null>(null);

  const addRecord = trpc.wangka.ledger.addRecord.useMutation({
    onSuccess: () => {
      utils.wangka.ledger.overview.invalidate();
      setSheetOpen(false);
      setAmount("");
      setNote("");
      setPetId(0);
      setDirection("expense");
      setDate(todayInBeijing());
      toast.success("已记入旺卡账本");
    },
    onError: (error) => toast.error(error.message || "记账失败，请稍后再试"),
  });

  const deleteRecord = trpc.wangka.ledger.deleteRecord.useMutation({
    onSuccess: () => {
      utils.wangka.ledger.overview.invalidate();
      setSelectedRecord(null);
      toast.success("这笔账目已删除");
    },
    onError: (error) => toast.error(error.message || "删除失败，请稍后再试"),
  });

  const assignRecordPet = trpc.wangka.ledger.assignRecordPet.useMutation({
    onSuccess: (_result, variables) => {
      utils.wangka.ledger.overview.invalidate();
      setAssignRecord(null);
      const targetName =
        variables.petId === 0
          ? "毛孩子共享"
          : overview.data?.pets.find((pet) => pet.id === variables.petId)?.name || "这只毛孩子";
      toast.success(`已保存：这笔账目归到${targetName}`);
    },
    onError: (error) => toast.error(error.message || "更换归属失败，请稍后再试"),
  });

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

  const selectedPet = pets.find((pet) => pet.id === petId);
  const selectedPetName = petId > 0 ? selectedPet?.name || "这只毛孩子" : "毛孩子共享";
  const displayLedgerName = (value: string) => value.replace(/^全部毛孩子/, "毛孩子共享");
  const recordPetAvatar = (record: LedgerRecord) =>
    record.petId > 0 ? pets.find((pet) => pet.id === record.petId)?.avatarUrl || "" : "";
  const totalExpense = data
    ? period === "month"
      ? data.summary.monthExpense
      : data.summary.expense
    : 0;

  const openSheet = () => {
    setDirection("expense");
    setPetId(0);
    setAmount("");
    setNote("");
    setDate(todayInBeijing());
    setSheetOpen(true);
  };

  const handleAmount = (value: string) => {
    const cleaned = value.replace(/[^\d.]/g, "");
    const [integer, decimal] = cleaned.split(".");
    setAmount(decimal === undefined ? integer : `${integer}.${decimal.slice(0, 2)}`);
  };

  const handleSubmit = () => {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      toast.error("请输入正确的金额");
      return;
    }
    addRecord.mutate({
      direction,
      amount: Math.round(value * 100) / 100,
      petId,
      description: note.trim(),
      date,
    });
  };

  const handleDelete = () => {
    if (!selectedRecord || selectedRecord.source === "order") return;
    if (!window.confirm("删除这笔账目？删除后无法恢复。")) return;
    deleteRecord.mutate({ id: selectedRecord.id });
  };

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
                onClick={openSheet}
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
                action={<Button onClick={openSheet}><Plus size={15} /> 记一笔</Button>}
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
                    <div
                      key={record.id}
                      className="flex w-full items-center gap-2.5 border-b px-3 py-2.5 last:border-b-0"
                      style={{ borderColor: WK.line }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRecord(null);
                          setAssignRecord(record);
                        }}
                        className="relative h-9 w-9 shrink-0 rounded-full transition-transform active:scale-95"
                        aria-label="更换这笔账目的归属毛孩子"
                      >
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
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAssignRecord(null);
                          setSelectedRecord(record);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left active:opacity-70"
                      >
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
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </section>
      </main>

      {!sheetOpen && !selectedRecord && !assignRecord ? <BottomNav active="ledger" /> : null}

      {sheetOpen ? (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/35" onClick={() => setSheetOpen(false)}>
          <div
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[28px] p-5 pb-[calc(20px+env(safe-area-inset-bottom))]"
            style={{ background: WK.canvas }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full" style={{ background: WK.line }} />
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[18px] font-bold" style={{ color: WK.ink }}>记一笔</h2>
                <p className="mt-0.5 text-[10px]" style={{ color: WK.muted }}>这笔钱，是为谁花的？</p>
              </div>
              <button type="button" onClick={() => setSheetOpen(false)} className="grid h-9 w-9 place-items-center rounded-full" style={{ background: WK.paper, color: WK.text }} aria-label="关闭记账弹层">
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl p-1" style={{ background: WK.paper }}>
              {(["expense", "income"] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setDirection(item)}
                  className="rounded-xl py-2.5 text-[12px] font-semibold transition-colors"
                  style={{
                    background: direction === item ? (item === "expense" ? WK.primarySoft : WK.successSoft) : "transparent",
                    color: direction === item ? (item === "expense" ? WK.primaryDark : WK.success) : WK.muted,
                  }}
                >
                  {item === "expense" ? "支出" : "收入"}
                </button>
              ))}
            </div>

            <div className="mt-3 rounded-[22px] p-4" style={{ background: WK.paper }}>
              <div className="text-[11px] font-semibold" style={{ color: WK.muted }}>金额</div>
              <div className="mt-1 flex items-center gap-1">
                <span className="text-[24px] font-semibold" style={{ color: WK.subtle }}>¥</span>
                <input
                  value={amount}
                  onChange={(event) => handleAmount(event.target.value)}
                  placeholder="0.00"
                  inputMode="decimal"
                  className="min-w-0 flex-1 bg-transparent text-[34px] font-semibold outline-none"
                  style={{ color: WK.ink }}
                  aria-label="金额"
                />
              </div>
            </div>

            <div className="mt-3">
              <div className="mb-1.5 text-[12px] font-semibold" style={{ color: WK.text }}>算在谁身上</div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                <PetChoice active={petId === 0} onClick={() => setPetId(0)} label="毛孩子共享">
                  <SharedPetsMark pets={pets} size={20} />
                </PetChoice>
                {pets.map((pet) => (
                  <PetChoice
                    key={pet.id}
                    active={petId === pet.id}
                    onClick={() => setPetId(pet.id)}
                    label={pet.name}
                    avatarUrl={pet.avatarUrl}
                  >
                    <span className="grid h-5 w-5 place-items-center rounded-full text-[9px] font-bold" style={{ background: WK.primarySoft, color: WK.primary }}>
                      {petInitial(pet.name)}
                    </span>
                  </PetChoice>
                ))}
              </div>
            </div>

            <div className="mt-3 rounded-[18px] px-3.5 py-3" style={{ background: WK.primarySoft }}>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span style={{ color: WK.muted }}>入账分类</span>
                <span className="truncate font-semibold" style={{ color: WK.primaryDark }}>
                  {selectedPetName}·{direction === "expense" ? "支出" : "收入"}
                </span>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="block min-w-0">
                <span className="mb-1.5 block text-[12px] font-semibold" style={{ color: WK.muted }}>日期</span>
                <input type="date" max={todayInBeijing()} value={date} onChange={(event) => setDate(event.target.value)} style={inputStyle} />
              </label>
              <label className="block min-w-0">
                <span className="mb-1.5 block text-[12px] font-semibold" style={{ color: WK.muted }}>备注</span>
                <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="例如：洗护" maxLength={500} style={inputStyle} />
              </label>
            </div>

            <Button className="mt-4 w-full" onClick={handleSubmit} loading={addRecord.isPending} disabled={!Number(amount)}>
              保存这笔
            </Button>
            <p className="mt-2 text-center text-[10px]" style={{ color: WK.subtle }}>商城订单付款后会自动记在“毛孩子共享·支出”</p>
          </div>
        </div>
      ) : null}

      {selectedRecord ? (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/35" onClick={() => setSelectedRecord(null)}>
          <div
            className="w-full max-w-md rounded-t-[28px] p-5 pb-[calc(20px+env(safe-area-inset-bottom))]"
            style={{ background: WK.canvas }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full" style={{ background: WK.line }} />
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[12px] font-semibold" style={{ color: WK.muted }}>账目详情</div>
                <div className="mt-2 text-[32px] font-semibold leading-none" style={{ color: selectedRecord.type === "expense" ? WK.success : WK.danger }}>
                  {selectedRecord.type === "expense" ? "-" : "+"}{moneySuffix(selectedRecord.amount)}
                </div>
              </div>
              <button type="button" onClick={() => setSelectedRecord(null)} className="grid h-9 w-9 place-items-center rounded-full" style={{ background: WK.paper, color: WK.text }} aria-label="关闭账目详情">
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 overflow-hidden rounded-[20px]" style={{ background: WK.paper }}>
              <DetailRow label="分类" value={displayLedgerName(selectedRecord.categoryName)} />
              <DetailRow label="归属" value={displayLedgerName(selectedRecord.petName)} />
              <DetailRow label="日期" value={formatDate(selectedRecord.date)} />
              {selectedRecord.source === "order" ? <DetailRow label="订单号" value={selectedRecord.orderNo} /> : null}
              <DetailRow label="备注" value={selectedRecord.description || "无"} />
            </div>

            {selectedRecord.source === "order" ? (
              <div className="mt-3 rounded-[16px] px-3.5 py-3 text-[10px] leading-5" style={{ background: WK.warningSoft, color: WK.warning }}>
                商城订单付款后自动记账；订单取消或退款通过后，这笔支出会自动撤销。
              </div>
            ) : (
              <Button kind="danger" className="mt-4 w-full" onClick={handleDelete} loading={deleteRecord.isPending}>
                <Trash2 size={15} /> 删除这笔
              </Button>
            )}
          </div>
        </div>
      ) : null}

      {assignRecord ? (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/35" onClick={() => setAssignRecord(null)}>
          <div
            className="w-full max-w-md rounded-t-[28px] p-5 pb-[calc(20px+env(safe-area-inset-bottom))]"
            style={{ background: WK.canvas }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full" style={{ background: WK.line }} />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[18px] font-bold" style={{ color: WK.ink }}>这笔算在谁头上？</h2>
                <p className="mt-1 truncate text-[11px]" style={{ color: WK.muted }}>
                  {assignRecord.description || displayLedgerName(assignRecord.categoryName)}
                </p>
              </div>
              <button type="button" onClick={() => setAssignRecord(null)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ background: WK.paper, color: WK.text }} aria-label="关闭更换归属">
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 overflow-hidden rounded-[20px]" style={{ background: WK.paper }}>
              <button
                type="button"
                onClick={() => assignRecordPet.mutate({ recordId: assignRecord.id, petId: 0 })}
                disabled={assignRecordPet.isPending}
                className="flex w-full items-center gap-3 border-b px-3.5 py-3 text-left active:bg-black/[0.02] disabled:opacity-60"
                style={{ borderColor: WK.line }}
              >
                <SharedPetsMark pets={pets} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold" style={{ color: WK.ink }}>毛孩子共享</span>
                  <span className="mt-0.5 block text-[10px]" style={{ color: WK.muted }}>记在全家的账上</span>
                </span>
                {assignRecord.petId === 0 ? <Check size={17} style={{ color: WK.primary }} /> : null}
              </button>
              {pets.map((pet) => (
                <button
                  key={pet.id}
                  type="button"
                  onClick={() => assignRecordPet.mutate({ recordId: assignRecord.id, petId: pet.id })}
                  disabled={assignRecordPet.isPending}
                  className="flex w-full items-center gap-3 border-b px-3.5 py-3 text-left last:border-b-0 active:bg-black/[0.02] disabled:opacity-60"
                  style={{ borderColor: WK.line }}
                >
                  {pet.avatarUrl ? (
                    <img src={pet.avatarUrl} alt="" className="h-9 w-9 shrink-0 rounded-full bg-[#FBEAF1] object-cover" />
                  ) : (
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[12px] font-bold" style={{ background: WK.primarySoft, color: WK.primary }}>
                      {petInitial(pet.name)}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold" style={{ color: WK.ink }}>{pet.name}</span>
                    <span className="mt-0.5 block truncate text-[10px]" style={{ color: WK.muted }}>{pet.breed || "毛孩子"}</span>
                  </span>
                  {assignRecord.petId === pet.id ? <Check size={17} style={{ color: WK.primary }} /> : null}
                </button>
              ))}
            </div>
            <p className="mt-3 text-center text-[10px] leading-5" style={{ color: WK.subtle }}>
              选好后立即保存，这笔{assignRecord.type === "expense" ? "支出" : "收入"}会移到对应毛孩子的账本里。
            </p>
          </div>
        </div>
      ) : null}
    </PageShell>
  );
}

function SharedPetsMark({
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

function PetChoice({
  active,
  onClick,
  label,
  avatarUrl,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  avatarUrl?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-2 text-[11px] font-semibold active:scale-95"
      style={{
        borderColor: active ? WK.primary : WK.line,
        background: active ? WK.primarySoft : WK.paper,
        color: active ? WK.primaryDark : WK.text,
      }}
    >
      {avatarUrl ? <img src={avatarUrl} alt="" className="h-5 w-5 rounded-full bg-[#FBEAF1] object-cover" /> : children}
      {label}
    </button>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start gap-3 border-b px-3.5 py-3 text-[11px] last:border-b-0" style={{ borderColor: WK.line }}>
      <span className="w-14 shrink-0" style={{ color: WK.muted }}>{label}</span>
      <span className="min-w-0 flex-1 break-words text-right font-semibold" style={{ color: WK.ink }}>{value}</span>
    </div>
  );
}
