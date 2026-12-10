import { useRef, useState, type ChangeEvent } from "react";
import {
  CalendarDays,
  ImageIcon,
  Loader2,
  Pencil,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { autoCompressImage } from "@/utils/imageUtils";
import { Button, TopBar, inputStyle } from "./WangkaUi";
import { WK, formatDate, moneySuffix } from "./wangka-theme";

type Direction = "expense" | "income";

export type WangkaLedgerRecordView = {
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

type LedgerPet = {
  id: number;
  name: string;
  avatarUrl: string;
  breed?: string;
};

const MAX_IMAGES = 10;

export function WangkaLedgerRecordPage({
  record,
  pets,
  onClose,
  onUpdated,
}: {
  record: WangkaLedgerRecordView;
  pets: LedgerPet[];
  onClose: () => void;
  onUpdated: (record: WangkaLedgerRecordView) => void;
}) {
  const utils = trpc.useUtils();
  const [editing, setEditing] = useState(false);
  const [direction, setDirection] = useState<Direction>(record.type);
  const [amount, setAmount] = useState(record.amount.toFixed(2));
  const [petId, setPetId] = useState(record.petId);
  const [description, setDescription] = useState(record.description);
  const [date, setDate] = useState(record.date);
  const [images, setImages] = useState<string[]>(record.images || []);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const logs = trpc.wangka.ledger.recordLogs.useQuery({ recordId: record.id });
  const uploadImage = trpc.ledger.uploadLedgerImage.useMutation();
  const updateRecord = trpc.wangka.ledger.updateRecord.useMutation({
    onSuccess: (result) => {
      onUpdated({
        ...record,
        type: result.type,
        amount: result.amount,
        categoryId: result.categoryId,
        categoryName: result.categoryName,
        description: result.description,
        date: result.date,
        images: result.images,
        petId: result.petId,
        petName: result.petName,
      });
      void utils.wangka.ledger.overview.invalidate();
      void utils.wangka.ledger.recordLogs.invalidate({ recordId: record.id });
      setEditing(false);
      toast.success("账目已更新");
    },
    onError: (error) => toast.error(error.message || "账目更新失败"),
  });
  const deleteRecord = trpc.wangka.ledger.deleteRecord.useMutation({
    onSuccess: () => {
      void utils.wangka.ledger.overview.invalidate();
      toast.success("这笔账目已删除");
      onClose();
    },
    onError: (error) => toast.error(error.message || "删除失败，请稍后再试"),
  });

  const beginEdit = () => {
    setDirection(record.type);
    setAmount(record.amount.toFixed(2));
    setPetId(record.petId);
    setDescription(record.description);
    setDate(record.date);
    setImages(record.images || []);
    setEditing(true);
  };

  const handleAmount = (value: string) => {
    const cleaned = value.replace(/[^\d.]/g, "");
    const [integer, decimal] = cleaned.split(".");
    setAmount(decimal === undefined ? integer : `${integer}.${decimal.slice(0, 2)}`);
  };

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = "";
    if (!files.length) return;
    const remaining = MAX_IMAGES - images.length;
    if (remaining <= 0) {
      toast.error("最多只能上传10张图片");
      return;
    }
    const selected = files.slice(0, remaining);
    setUploading(true);
    const toastId = toast.loading("图片上传中…");
    const uploadedUrls: string[] = [];
    try {
      for (const file of selected) {
        const { base64 } = await autoCompressImage(file, "receipt");
        const result = await uploadImage.mutateAsync({ imageData: base64 });
        if (!result.success || !result.imageUrl) throw new Error("服务器未返回图片地址");
        uploadedUrls.push(result.imageUrl);
      }
      if (uploadedUrls.length) {
        setImages((prev) => [...prev, ...uploadedUrls].slice(0, MAX_IMAGES));
        toast.success(`已上传 ${uploadedUrls.length} 张图片`, { id: toastId });
      } else {
        toast.dismiss(toastId);
      }
    } catch (error) {
      console.error("旺卡账本图片上传失败:", error);
      if (uploadedUrls.length) {
        setImages((prev) => [...prev, ...uploadedUrls].slice(0, MAX_IMAGES));
        toast.error(`部分图片已上传（${uploadedUrls.length} 张），请重试剩余图片`, { id: toastId });
      } else {
        toast.error("图片上传失败，请重试", { id: toastId });
      }
    } finally {
      setUploading(false);
    }
  };

  const save = () => {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      toast.error("请输入正确的金额");
      return;
    }
    if (!date) {
      toast.error("请选择记账日期");
      return;
    }
    if (uploading) {
      toast.error("图片还在上传，请稍候");
      return;
    }
    updateRecord.mutate({
      id: record.id,
      direction,
      amount: Math.round(value * 100) / 100,
      petId,
      description: description.trim(),
      date,
      images,
    });
  };

  const handleDelete = () => {
    if (record.source === "order") return;
    if (!window.confirm("删除这笔账目？删除后无法恢复。")) return;
    deleteRecord.mutate({ id: record.id });
  };

  return (
    <div className="fixed inset-0 z-[95] overflow-y-auto" style={{ background: WK.canvas }}>
      <TopBar
        title={editing ? "编辑账目" : "账目详情"}
        back={onClose}
      />

      <main
        className={`mx-auto max-w-md px-4 pt-4 ${
          editing ? "pb-[calc(124px+env(safe-area-inset-bottom))]" : "pb-[calc(24px+env(safe-area-inset-bottom))]"
        }`}
      >
        <section className="rounded-[24px] p-4" style={{ background: WK.paper }}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold" style={{ color: WK.muted }}>金额</span>
            {record.source === "order" ? (
              <span className="rounded-full px-2 py-0.5 text-[9px] font-semibold" style={{ background: WK.warningSoft, color: WK.warning }}>
                订单自动记账
              </span>
            ) : null}
          </div>
          {editing ? (
            <div className="mt-2 flex items-center gap-1">
              <span className="text-[24px] font-semibold" style={{ color: WK.subtle }}>¥</span>
              <input
                value={amount}
                onChange={(event) => handleAmount(event.target.value)}
                inputMode="decimal"
                className="min-w-0 flex-1 bg-transparent text-[34px] font-semibold outline-none"
                style={{ color: WK.ink }}
                aria-label="金额"
              />
            </div>
          ) : (
            <div className="mt-2 text-[36px] font-semibold leading-none" style={{ color: record.type === "expense" ? WK.success : WK.danger }}>
              {record.type === "expense" ? "-" : "+"}{moneySuffix(record.amount)}
            </div>
          )}
        </section>

        {editing ? (
          <>
            <section className="mt-3 rounded-[22px] p-4" style={{ background: WK.paper }}>
              <div className="text-[11px] font-semibold" style={{ color: WK.muted }}>类型</div>
              <div className="mt-2 grid grid-cols-2 gap-2 rounded-2xl p-1" style={{ background: WK.canvas }}>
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
            </section>

            <section className="mt-3 rounded-[22px] p-4" style={{ background: WK.paper }}>
              <div className="text-[11px] font-semibold" style={{ color: WK.muted }}>花给谁</div>
              <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setPetId(0)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-2 text-[11px] font-semibold active:scale-95"
                  style={{
                    borderColor: petId === 0 ? WK.primary : WK.line,
                    background: petId === 0 ? WK.primarySoft : WK.paper,
                    color: petId === 0 ? WK.primaryDark : WK.text,
                  }}
                >
                  <span className="grid h-5 w-5 place-items-center rounded-full" style={{ background: WK.primarySoft, color: WK.primary }}>
                    共
                  </span>
                  毛孩子共享
                </button>
                {pets.map((pet) => (
                  <button
                    key={pet.id}
                    type="button"
                    onClick={() => setPetId(pet.id)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-2 text-[11px] font-semibold active:scale-95"
                    style={{
                      borderColor: petId === pet.id ? WK.primary : WK.line,
                      background: petId === pet.id ? WK.primarySoft : WK.paper,
                      color: petId === pet.id ? WK.primaryDark : WK.text,
                    }}
                  >
                    {pet.avatarUrl ? (
                      <img src={pet.avatarUrl} alt="" className="h-5 w-5 rounded-full object-cover" />
                    ) : (
                      <span className="grid h-5 w-5 place-items-center rounded-full text-[9px] font-bold" style={{ background: WK.primarySoft, color: WK.primary }}>
                        {pet.name.slice(0, 1)}
                      </span>
                    )}
                    {pet.name}
                  </button>
                ))}
              </div>
            </section>

            <section className="mt-3 rounded-[22px] p-4" style={{ background: WK.paper }}>
              <label className="block">
                <span className="mb-1.5 block text-[11px] font-semibold" style={{ color: WK.muted }}>日期</span>
                <span className="relative flex h-11 w-full items-center gap-2 overflow-hidden rounded-[14px] border bg-white px-3" style={{ borderColor: WK.line }}>
                  <CalendarDays size={15} className="shrink-0" style={{ color: WK.primary }} />
                  <span className="min-w-0 flex-1 whitespace-nowrap text-[13px] font-semibold" style={{ color: WK.ink }}>{date}</span>
                  <input
                    type="date"
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                    className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                    style={{ fontSize: 16, colorScheme: "light" }}
                    aria-label="记账日期"
                  />
                </span>
              </label>
              <label className="mt-3 block">
                <span className="mb-1.5 block text-[11px] font-semibold" style={{ color: WK.muted }}>备注</span>
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="例如：洗护"
                  maxLength={500}
                  rows={3}
                  style={{ ...inputStyle, height: "auto", minHeight: 76, resize: "vertical" }}
                />
              </label>
            </section>

            <section className="mt-3 rounded-[22px] p-4" style={{ background: WK.paper }}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-[11px] font-semibold" style={{ color: WK.muted }}>图片</span>
                  <span className="text-[10px]" style={{ color: WK.subtle }}>最多10张</span>
                </div>
                <span className="text-[10px]" style={{ color: WK.subtle }}>{images.length}/{MAX_IMAGES}</span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(event) => { void handleFiles(event); }}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                {images.map((image, index) => (
                  <div key={`${image}-${index}`} className="relative h-20 w-20 shrink-0">
                    <img src={image} alt={`账目图片${index + 1}`} className="h-full w-full rounded-xl object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, itemIndex) => itemIndex !== index))}
                      className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full text-white shadow"
                      style={{ background: WK.primary }}
                      aria-label={`删除第${index + 1}张图片`}
                    >
                      <X size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewImageUrl(image)}
                      className="absolute bottom-1 right-1 grid h-6 w-6 place-items-center rounded-lg bg-black/55 text-white"
                      aria-label={`放大查看第${index + 1}张图片`}
                    >
                      <ZoomIn size={13} />
                    </button>
                  </div>
                ))}
                {images.length < MAX_IMAGES ? (
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-20 w-20 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed disabled:opacity-60"
                    style={{ borderColor: WK.line, background: WK.canvas, color: WK.muted }}
                  >
                    {uploading ? <Loader2 size={22} className="animate-spin" /> : <ImageIcon size={22} />}
                    <span className="text-[10px]">{uploading ? "上传中" : "添加图片"}</span>
                  </button>
                ) : null}
              </div>
            </section>
          </>
        ) : (
          <>
            <section className="mt-3 overflow-hidden rounded-[22px]" style={{ background: WK.paper }}>
              <DetailRow label="类型" value={record.type === "expense" ? "支出" : "收入"} />
              <DetailRow label="花给谁" value={record.petName} />
              <DetailRow label="日期" value={formatDate(record.date)} />
              {record.source === "order" ? <DetailRow label="订单号" value={record.orderNo} /> : null}
              <DetailRow label="备注" value={record.description || "无"} />
            </section>

            {record.images?.length ? (
              <section className="mt-3 rounded-[22px] p-4" style={{ background: WK.paper }}>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold" style={{ color: WK.muted }}>图片</span>
                  <span className="text-[10px]" style={{ color: WK.subtle }}>{record.images.length} 张</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {record.images.map((image, index) => (
                    <button
                      key={`${image}-${index}`}
                      type="button"
                      onClick={() => setPreviewImageUrl(image)}
                      className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl active:scale-95"
                      aria-label={`放大查看第${index + 1}张图片`}
                    >
                      <img src={image} alt={`账目图片${index + 1}`} className="h-full w-full object-cover" />
                      <span className="absolute bottom-1 right-1 grid h-6 w-6 place-items-center rounded-lg bg-black/55 text-white">
                        <ZoomIn size={13} />
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ) : null}

            {record.source === "order" ? (
              <div className="mt-3 rounded-[16px] px-3.5 py-3 text-[10px] leading-5" style={{ background: WK.warningSoft, color: WK.warning }}>
                商城订单付款后自动记账；订单取消或退款通过后，这笔支出会自动撤销。
              </div>
            ) : null}
          </>
        )}

        <section className="mt-5">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-[12px] font-semibold" style={{ color: WK.text }}>改动日志</span>
            <span className="text-[10px]" style={{ color: WK.subtle }}>{logs.data?.length || 0} 条</span>
          </div>
          <div className="overflow-hidden rounded-[20px]" style={{ background: WK.paper }}>
            {logs.isLoading ? (
              <div className="flex items-center justify-center gap-2 px-4 py-6 text-[11px]" style={{ color: WK.muted }}>
                <Loader2 size={14} className="animate-spin" /> 正在读取
              </div>
            ) : logs.data?.length ? (
              logs.data.map((log) => (
                <div key={log.id} className="border-b px-4 py-3 last:border-b-0" style={{ borderColor: WK.line }}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 text-[11px]" style={{ color: WK.text }}>
                      <span className="font-semibold">{log.operatorName}</span>
                      <span style={{ color: WK.muted }}> 修改了{log.fieldName || "账目"}</span>
                    </div>
                    <span className="shrink-0 text-[9px]" style={{ color: WK.subtle }}>{log.createdAt}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
                    <span className="rounded bg-black/[0.04] px-1.5 py-0.5 line-through" style={{ color: WK.muted }}>{log.oldValue || "空"}</span>
                    <span style={{ color: WK.subtle }}>→</span>
                    <span className="rounded px-1.5 py-0.5" style={{ background: WK.primarySoft, color: WK.primaryDark }}>{log.newValue || "空"}</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="px-4 py-6 text-center text-[10px]" style={{ color: WK.subtle }}>暂无改动记录</div>
            )}
          </div>
        </section>

        {!editing ? (
          <section className="mt-5 flex gap-2 rounded-[18px] p-1.5" style={{ background: WK.paper }}>
            <Button kind="primary" className="flex-1" onClick={beginEdit}>
              <Pencil size={15} /> 编辑
            </Button>
            {record.source === "order" ? null : (
              <Button kind="danger" className="flex-1" onClick={handleDelete} loading={deleteRecord.isPending}>
                <Trash2 size={15} /> 删除
              </Button>
            )}
          </section>
        ) : null}
      </main>

      {editing ? (
        <footer className="fixed inset-x-0 bottom-0 z-30 border-t" style={{ background: "rgba(255,249,243,0.97)", borderColor: WK.line, backdropFilter: "blur(16px)" }}>
          <div className="mx-auto flex max-w-md gap-2 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3">
            <Button kind="quiet" className="w-24" onClick={() => setEditing(false)} disabled={updateRecord.isPending}>取消</Button>
            <Button className="flex-1" onClick={save} loading={updateRecord.isPending} disabled={uploading || !Number(amount)}>
              保存修改
            </Button>
          </div>
        </footer>
      ) : null}

      {previewImageUrl ? (
        <div className="fixed inset-0 z-[110] flex items-center justify-center" style={{ background: "rgba(0,0,0,0.92)" }} onClick={() => setPreviewImageUrl(null)}>
          <img src={previewImageUrl} alt="账目图片预览" className="max-h-[90vh] max-w-[95vw] rounded-lg object-contain shadow-2xl" onClick={(event) => event.stopPropagation()} />
          <button type="button" className="absolute right-4 top-[calc(16px+env(safe-area-inset-top))] grid h-10 w-10 place-items-center rounded-full bg-white/20 text-white active:bg-white/30" onClick={() => setPreviewImageUrl(null)} aria-label="关闭图片预览">
            <X size={20} />
          </button>
        </div>
      ) : null}
    </div>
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
