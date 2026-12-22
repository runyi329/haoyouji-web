/**
 * 奢贝美容院 - 我的预约
 * 路径: /beauty/appointments
 * 与设备版商城、订单、钱包同一套视觉：暖白底、近黑文字、细线分隔。
 */
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLocation } from "wouter";
import { Calendar, Clock } from "lucide-react";
import { toast } from "sonner";
import BottomNav from "@/components/BottomNav";
import { BEAUTY_UI, BeautyPrimaryButton, BeautyShopTopBar } from "./beauty-shop-ui";

const STATUS_LABEL: Record<string, { label: string; color: string; background: string }> = {
  pending: { label: "待确认", color: "#9A6B1E", background: "#FBF3E4" },
  confirmed: { label: "已确认", color: "#2E5E8A", background: "#EDF3F9" },
  completed: { label: "已完成", color: "#2E7A55", background: "#EAF4EE" },
  cancelled: { label: "已取消", color: BEAUTY_UI.faint, background: "#F1EEE9" },
};

export default function BeautyAppointments() {
  const [, navigate] = useLocation();
  useAuth({ redirectOnUnauthenticated: true });
  const utils = trpc.useUtils();
  const { data: appointments, isLoading } = trpc.beauty.appointment.myList.useQuery();
  const cancelMutation = trpc.beauty.appointment.cancel.useMutation({
    onSuccess: () => {
      toast.success("预约已取消");
      utils.beauty.appointment.myList.invalidate();
    },
    onError: (err) => toast.error("取消失败", { description: err.message }),
  });

  const formatDate = (d: Date | string) => {
    const date = new Date(d);
    if (Number.isNaN(date.getTime())) return "";
    return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
  };

  return (
    <div className="min-h-screen pb-24" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
      <BeautyShopTopBar title="我的预约" subtitle="APPOINTMENTS" onBack={() => navigate("/beauty/profile")} />
      <div className="mx-auto max-w-lg space-y-3 px-3 pt-3">
        {isLoading ? (
          <div className="py-16 text-center text-[13px]" style={{ color: BEAUTY_UI.faint }}>加载中...</div>
        ) : !appointments || appointments.length === 0 ? (
          <div className="flex flex-col items-center py-20">
            <Calendar className="h-12 w-12" strokeWidth={1} style={{ color: "#D6CFC6" }} />
            <p className="mt-3 text-[13px]" style={{ color: BEAUTY_UI.faint }}>暂无预约记录</p>
            <div className="mt-5 w-40">
              <BeautyPrimaryButton onClick={() => navigate("/beauty/booking")}>立即预约</BeautyPrimaryButton>
            </div>
          </div>
        ) : (
          appointments.map((apt) => {
            const status = STATUS_LABEL[apt.status] ?? STATUS_LABEL.pending;
            return (
              <div key={apt.id} className="bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-[14px] font-semibold">{apt.serviceName ?? "美容服务"}</h3>
                    <p className="mt-0.5 text-[13px]" style={{ color: BEAUTY_UI.accent }}>¥{apt.servicePrice}</p>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 text-[11px] font-medium" style={{ color: status.color, background: status.background }}>{status.label}</span>
                </div>
                <div className="mt-3 space-y-1.5 text-[12px]" style={{ color: BEAUTY_UI.sub }}>
                  <p className="flex items-center gap-2"><Calendar className="h-3.5 w-3.5" strokeWidth={1.4} />{formatDate(apt.appointmentDate)}</p>
                  <p className="flex items-center gap-2"><Clock className="h-3.5 w-3.5" strokeWidth={1.4} />{apt.timeSlot}</p>
                  {apt.notes ? <p className="pl-5.5" style={{ color: BEAUTY_UI.faint }}>{apt.notes}</p> : null}
                </div>
                {(apt.status === "pending" || apt.status === "confirmed") ? (
                  <div className="mt-3 flex justify-end border-t pt-3" style={{ borderColor: BEAUTY_UI.line }}>
                    <button
                      type="button"
                      className="border px-3.5 py-1.5 text-[12px] font-medium disabled:opacity-60"
                      style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
                      onClick={() => cancelMutation.mutate({ id: apt.id })}
                      disabled={cancelMutation.isPending}
                    >
                      取消预约
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
      <BottomNav />
    </div>
  );
}
