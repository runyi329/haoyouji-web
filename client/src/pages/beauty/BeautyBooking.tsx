/**
 * 奢贝美容院 - 预约页面
 * 路径: /beauty/booking
 */
import { useAuth } from "@/_core/hooks/useAuth";
import { VersionIcon } from "@/components/VersionIcon";
import { trpc } from "@/lib/trpc";
import {
  ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock, Sparkles, MapPin
} from "lucide-react";
import { Link, useLocation, useSearch } from "wouter";
import { useState } from "react";
import { toast } from "sonner";
import { BEAUTY_UI, BeautyPrimaryButton } from "./beauty-shop-ui";
import BeautyBottomTab from "./BeautyBottomTab";

const BUSINESS_HOURS = { start: 11, end: 20 };
const MAX_BOOKING_DAYS = 10;
const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

export default function BeautyBooking() {
  const { user, isAuthenticated } = useAuth({ redirectOnUnauthenticated: true });
  const search = useSearch();
  const [, navigate] = useLocation();

  const urlParams = new URLSearchParams(search);
  const preselectedServiceId = urlParams.get("service");

  const [selectedService, setSelectedService] = useState<number | null>(
    preselectedServiceId ? parseInt(preselectedServiceId) : null
  );
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [step, setStep] = useState(1);
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const servicesQuery = trpc.beauty.service.list.useQuery();
  const services = servicesQuery.data ?? [];

  const { data: availableSlots, isLoading: slotsLoading } = trpc.beauty.appointment.getAvailableSlots.useQuery(
    { date: selectedDate?.toISOString() || new Date().toISOString(), serviceId: selectedService || undefined },
    { enabled: !!selectedDate }
  );

  const createAppointment = trpc.beauty.appointment.create.useMutation({
    onSuccess: () => {
      toast.success("预约成功！", { description: "我们会尽快与您确认预约详情" });
      navigate("/beauty/appointments");
    },
    onError: (error) => {
      toast.error("预约失败", { description: error.message });
    },
  });

  const selectedServiceInfo = services.find((s) => s.id === selectedService);

  // 日历相关
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const maxDate = new Date(today);
  maxDate.setDate(today.getDate() + MAX_BOOKING_DAYS);

  const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
  const getFirstDayOfMonth = (year: number, month: number) => new Date(year, month, 1).getDay();

  const calendarDays = () => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const daysInMonth = getDaysInMonth(year, month);
    const firstDay = getFirstDayOfMonth(year, month);
    const days: (Date | null)[] = [];
    for (let i = 0; i < firstDay; i++) days.push(null);
    for (let d = 1; d <= daysInMonth; d++) days.push(new Date(year, month, d));
    return days;
  };

  const isDateSelectable = (date: Date) => {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d >= today && d <= maxDate;
  };

  const formatSelectedDate = (date: Date) => {
    return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日（${WEEKDAYS[date.getDay()]}）`;
  };

  const handleSubmit = () => {
    if (!selectedService || !selectedDate || !selectedSlot) return;
    createAppointment.mutate({
      serviceId: selectedService,
      appointmentDate: selectedDate.toISOString(),
      timeSlot: selectedSlot,
      notes: notes || undefined,
    });
  };

  const stepTitle = (number: number, title: string, completed = false, onEdit?: () => void) => (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-[13px] font-semibold" style={{ color: BEAUTY_UI.ink }}>
        <span
          className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-none text-[11px] font-medium"
          style={{ background: BEAUTY_UI.rose, color: BEAUTY_UI.surface }}
        >
          {number}
        </span>
        {title}
      </h2>
      {completed && onEdit ? (
        <button
          type="button"
          onClick={onEdit}
          className="min-h-8 shrink-0 rounded-none px-1 text-[11px] active:opacity-60"
          style={{ color: BEAUTY_UI.sub }}
        >
          修改
        </button>
      ) : null}
    </div>
  );

  return (
    <div className="min-h-screen pb-24" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
      <header
        className="sticky top-0 z-30 border-b"
        style={{ background: "rgba(247,245,242,0.94)", borderColor: BEAUTY_UI.line, backdropFilter: "blur(14px)" }}
      >
        <div className="mx-auto flex h-12 max-w-lg items-center gap-2 px-3">
          <Link href="/beauty" aria-label="返回奢贝首页" className="flex shrink-0 items-center">
            <VersionIcon versionKey="shebei" name="奢贝版" size={26} />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[15px] font-semibold leading-tight" style={{ color: BEAUTY_UI.ink }}>在线预约</h1>
            <div className="truncate text-[9px] leading-tight tracking-[0.2em]" style={{ color: BEAUTY_UI.faint }}>SHEBEI BOOKING</div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {user?.username ? (
              <span className="max-w-20 truncate text-[10px] select-none" style={{ color: BEAUTY_UI.faint }}>{user.username}</span>
            ) : null}
            <Link href="/beauty/appointments" className="py-3 text-[11px] active:opacity-60" style={{ color: BEAUTY_UI.sub }}>
              我的预约
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-lg space-y-3 px-3 py-3">
        {/* 步骤1: 选择服务 */}
        <section
          className={`rounded-none border ${step > 1 ? "opacity-60" : ""}`}
          style={{ borderColor: BEAUTY_UI.line, background: BEAUTY_UI.surface }}
        >
          <div className="p-4">
            {stepTitle(1, "选择服务项目", step > 1, () => setStep(1))}
            {step === 1 && (
              <div className="space-y-2">
                {servicesQuery.isLoading ? (
                  <p className="py-4 text-center text-[12px]" style={{ color: BEAUTY_UI.faint }}>加载中...</p>
                ) : services.length === 0 ? (
                  <p className="py-4 text-center text-[12px]" style={{ color: BEAUTY_UI.faint }}>暂无服务项目</p>
                ) : (
                  services.map((s) => (
                    <button
                      type="button"
                      key={s.id}
                      onClick={() => { setSelectedService(s.id); setStep(2); }}
                      className="w-full rounded-none border p-3 text-left transition-colors active:opacity-80"
                      style={{
                        borderColor: selectedService === s.id ? BEAUTY_UI.ink : BEAUTY_UI.line,
                        background: selectedService === s.id ? BEAUTY_UI.accentSoft : BEAUTY_UI.surface,
                      }}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium" style={{ color: BEAUTY_UI.ink }}>{s.name}</p>
                          <p className="mt-1 text-[12px] leading-relaxed" style={{ color: BEAUTY_UI.sub }}>{s.description}</p>
                          <div className="mt-2 flex items-center gap-3">
                            <span className="text-[15px] font-semibold" style={{ color: BEAUTY_UI.accent }}>¥{s.price}</span>
                            <span className="flex items-center gap-1 text-[11px]" style={{ color: BEAUTY_UI.faint }}>
                              <Clock className="h-3 w-3" strokeWidth={1.4} />{s.duration}分钟
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0" strokeWidth={1.4} style={{ color: BEAUTY_UI.faint }} />
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
            {step > 1 && selectedServiceInfo && (
              <div className="flex items-center gap-3 border-t pt-3" style={{ borderColor: BEAUTY_UI.line }}>
                <Sparkles className="h-4 w-4 shrink-0" strokeWidth={1.4} style={{ color: BEAUTY_UI.sub }} />
                <div className="min-w-0">
                  <p className="text-[13px] font-medium" style={{ color: BEAUTY_UI.ink }}>{selectedServiceInfo.name}</p>
                  <p className="mt-1 text-[11px]" style={{ color: BEAUTY_UI.sub }}>
                    <span style={{ color: BEAUTY_UI.accent }}>¥{selectedServiceInfo.price}</span> · {selectedServiceInfo.duration}分钟
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 步骤2: 选择日期 */}
        {step >= 2 && (
          <section
            className={`rounded-none border ${step > 2 ? "opacity-60" : ""}`}
            style={{ borderColor: BEAUTY_UI.line, background: BEAUTY_UI.surface }}
          >
            <div className="p-4">
              {stepTitle(2, "选择日期", step > 2, () => setStep(2))}
              {step === 2 && (
                <>
                  {/* 月份切换 */}
                  <div className="mb-3 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))}
                      aria-label="上个月"
                      className="flex h-7 w-7 items-center justify-center rounded-none border active:opacity-60"
                      style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
                    >
                      <ChevronLeft className="h-4 w-4" strokeWidth={1.4} />
                    </button>
                    <span className="text-[13px] font-medium" style={{ color: BEAUTY_UI.ink }}>
                      {currentMonth.getFullYear()}年{currentMonth.getMonth() + 1}月
                    </span>
                    <button
                      type="button"
                      onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))}
                      aria-label="下个月"
                      className="flex h-7 w-7 items-center justify-center rounded-none border active:opacity-60"
                      style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
                    >
                      <ChevronRight className="h-4 w-4" strokeWidth={1.4} />
                    </button>
                  </div>
                  {/* 星期头 */}
                  <div className="mb-1 grid grid-cols-7">
                    {WEEKDAYS.map((d) => (
                      <div key={d} className="py-1 text-center text-[11px]" style={{ color: BEAUTY_UI.faint }}>{d}</div>
                    ))}
                  </div>
                  {/* 日历格子 */}
                  <div className="grid grid-cols-7 gap-1">
                    {calendarDays().map((date, i) => {
                      if (!date) return <div key={i} />;
                      const selectable = isDateSelectable(date);
                      const isSelected = selectedDate?.toDateString() === date.toDateString();
                      const isToday = date.toDateString() === today.toDateString();
                      return (
                        <button
                          type="button"
                          key={i}
                          onClick={() => { if (selectable) { setSelectedDate(date); setStep(3); } }}
                          disabled={!selectable}
                          className={`aspect-square rounded-none border text-[13px] font-medium transition-colors ${selectable ? "active:opacity-80" : "cursor-not-allowed"}`}
                          style={{
                            borderColor: isSelected || isToday ? BEAUTY_UI.ink : BEAUTY_UI.line,
                            background: isSelected ? BEAUTY_UI.ink : BEAUTY_UI.surface,
                            color: isSelected ? BEAUTY_UI.surface : selectable ? BEAUTY_UI.ink : BEAUTY_UI.faint,
                          }}
                        >
                          {date.getDate()}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-3 text-[10px]" style={{ color: BEAUTY_UI.faint }}>
                    营业时间 {BUSINESS_HOURS.start}:00–{BUSINESS_HOURS.end}:00 · 可预约 {MAX_BOOKING_DAYS + 1} 天
                  </p>
                </>
              )}
              {step > 2 && selectedDate && (
                <div className="flex items-center gap-2 border-t pt-3" style={{ borderColor: BEAUTY_UI.line }}>
                  <CalendarIcon className="h-4 w-4 shrink-0" strokeWidth={1.4} style={{ color: BEAUTY_UI.sub }} />
                  <span className="text-[12px]" style={{ color: BEAUTY_UI.sub }}>{formatSelectedDate(selectedDate)}</span>
                </div>
              )}
            </div>
          </section>
        )}

        {/* 步骤3: 选择时段 */}
        {step >= 3 && (
          <section
            className={`rounded-none border ${step > 3 ? "opacity-60" : ""}`}
            style={{ borderColor: BEAUTY_UI.line, background: BEAUTY_UI.surface }}
          >
            <div className="p-4">
              {stepTitle(3, "选择时段", step > 3, () => setStep(3))}
              {step === 3 && (
                <>
                  {slotsLoading ? (
                    <p className="py-4 text-center text-[12px]" style={{ color: BEAUTY_UI.faint }}>加载时段...</p>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {(availableSlots ?? []).map(({ slot, available }) => {
                        const isSelected = selectedSlot === slot;
                        return (
                          <button
                            type="button"
                            key={slot}
                            onClick={() => available && setSelectedSlot(slot)}
                            disabled={!available}
                            className={`rounded-none border py-3 text-[12px] font-medium transition-colors ${available ? "active:opacity-80" : "cursor-not-allowed"}`}
                            style={{
                              borderColor: isSelected ? BEAUTY_UI.ink : BEAUTY_UI.line,
                              background: isSelected ? BEAUTY_UI.ink : BEAUTY_UI.surface,
                              color: isSelected ? BEAUTY_UI.surface : available ? BEAUTY_UI.ink : BEAUTY_UI.faint,
                            }}
                          >
                            {available ? slot.split("-")[0] : "客满"}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {selectedSlot && (
                    <div className="mt-3">
                      <BeautyPrimaryButton onClick={() => setStep(4)}>下一步：确认预约</BeautyPrimaryButton>
                    </div>
                  )}
                </>
              )}
              {step > 3 && selectedSlot && (
                <div className="flex items-center gap-2 border-t pt-3" style={{ borderColor: BEAUTY_UI.line }}>
                  <Clock className="h-4 w-4 shrink-0" strokeWidth={1.4} style={{ color: BEAUTY_UI.sub }} />
                  <span className="text-[12px]" style={{ color: BEAUTY_UI.sub }}>{selectedSlot}</span>
                </div>
              )}
            </div>
          </section>
        )}

        {/* 步骤4: 确认预约 */}
        {step === 4 && selectedServiceInfo && selectedDate && selectedSlot && (
          <section className="rounded-none border" style={{ borderColor: BEAUTY_UI.line, background: BEAUTY_UI.surface }}>
            <div className="space-y-4 p-4">
              {stepTitle(4, "确认预约信息")}
              <div className="space-y-2.5">
                <div className="flex justify-between gap-4 border-b py-2" style={{ borderColor: BEAUTY_UI.line }}>
                  <span className="shrink-0 text-[12px]" style={{ color: BEAUTY_UI.sub }}>服务项目</span>
                  <span className="max-w-[70%] text-right text-[12px] font-medium" style={{ color: BEAUTY_UI.ink }}>{selectedServiceInfo.name}</span>
                </div>
                <div className="flex justify-between gap-4 border-b py-2" style={{ borderColor: BEAUTY_UI.line }}>
                  <span className="shrink-0 text-[12px]" style={{ color: BEAUTY_UI.sub }}>预约日期</span>
                  <span className="max-w-[70%] text-right text-[12px] font-medium" style={{ color: BEAUTY_UI.ink }}>{formatSelectedDate(selectedDate)}</span>
                </div>
                <div className="flex justify-between gap-4 border-b py-2" style={{ borderColor: BEAUTY_UI.line }}>
                  <span className="shrink-0 text-[12px]" style={{ color: BEAUTY_UI.sub }}>到店时间</span>
                  <span className="text-right text-[12px] font-medium" style={{ color: BEAUTY_UI.ink }}>{selectedSlot}</span>
                </div>
                <div className="flex justify-between gap-4 border-b py-2" style={{ borderColor: BEAUTY_UI.line }}>
                  <span className="shrink-0 text-[12px]" style={{ color: BEAUTY_UI.sub }}>服务时长</span>
                  <span className="text-right text-[12px] font-medium" style={{ color: BEAUTY_UI.ink }}>{selectedServiceInfo.duration}分钟</span>
                </div>
              </div>
              <div>
                <label htmlFor="booking-notes" className="mb-2 block text-[12px]" style={{ color: BEAUTY_UI.sub }}>备注（选填）</label>
                <textarea
                  id="booking-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="如有特殊需求请在此说明..."
                  className="h-20 w-full resize-none rounded-none border bg-white p-3 text-[13px] focus:border focus:outline-none"
                  style={{ borderColor: BEAUTY_UI.line, background: BEAUTY_UI.surface, color: BEAUTY_UI.ink }}
                />
              </div>
              <div className="border-t pt-3" style={{ borderColor: BEAUTY_UI.line }}>
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.4} style={{ color: BEAUTY_UI.sub }} />
                  <div>
                    <p className="text-[13px] font-medium" style={{ color: BEAUTY_UI.ink }}>奢贝美容院</p>
                    <p className="mt-1 text-[11px] leading-relaxed" style={{ color: BEAUTY_UI.sub }}>曹安公路1877号曹安国际商城936室</p>
                  </div>
                </div>
              </div>
              <div className="flex gap-3 border-t pt-4" style={{ borderColor: BEAUTY_UI.line }}>
                <div className="min-w-0 flex-1">
                  <BeautyPrimaryButton variant="ghost" onClick={() => setStep(3)}>返回修改</BeautyPrimaryButton>
                </div>
                <div className="min-w-0 flex-1">
                  <BeautyPrimaryButton variant="solid" onClick={handleSubmit} disabled={createAppointment.isPending}>
                    {createAppointment.isPending ? "提交中..." : "确认预约"}
                  </BeautyPrimaryButton>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>
      <BeautyBottomTab />
    </div>
  );
}
