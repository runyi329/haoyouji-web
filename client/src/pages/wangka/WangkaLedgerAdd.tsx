import { useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { useLocation } from "wouter";
import {
  CalendarDays,
  ImageIcon,
  Loader2,
  X,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { autoCompressImage } from "@/utils/imageUtils";
import { Button, PageShell, TopBar, inputStyle } from "./WangkaUi";
import { WK, wkPath } from "./wangka-theme";
import { SharedPetsMark } from "./WangkaLedger";

type Direction = "expense" | "income";

const MAX_IMAGES = 10;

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

export function WangkaLedgerAddPage() {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const overview = trpc.wangka.ledger.overview.useQuery(undefined, { retry: 1 });

  const [direction, setDirection] = useState<Direction>("expense");
  const [petId, setPetId] = useState(0);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayInBeijing);
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadImage = trpc.ledger.uploadLedgerImage.useMutation();
  const addRecord = trpc.wangka.ledger.addRecord.useMutation({
    onSuccess: () => {
      void utils.wangka.ledger.overview.invalidate();
      toast.success("已记入旺卡账本");
      navigate(wkPath("/ledger"));
    },
    onError: (error) => toast.error(error.message || "记账失败，请稍后再试"),
  });

  const pets = overview.data?.pets || [];
  const selectedPet = pets.find((pet) => pet.id === petId);
  const selectedPetName = petId > 0 ? selectedPet?.name || "这只毛孩子" : "毛孩子共享";

  const handleAmount = (value: string) => {
    const cleaned = value.replace(/[^\d.]/g, "");
    const [integer, decimal] = cleaned.split(".");
    setAmount(decimal === undefined ? integer : `${integer}.${decimal.slice(0, 2)}`);
  };

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = "";
    if (!files.length) return;
    const remaining = MAX_IMAGES - uploadedImages.length;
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
        setUploadedImages((prev) => [...prev, ...uploadedUrls].slice(0, MAX_IMAGES));
        toast.success(`已上传 ${uploadedUrls.length} 张图片`, { id: toastId });
      } else {
        toast.dismiss(toastId);
      }
    } catch (error) {
      console.error("旺卡账本图片上传失败:", error);
      if (uploadedUrls.length) {
        setUploadedImages((prev) => [...prev, ...uploadedUrls].slice(0, MAX_IMAGES));
        toast.error(`部分图片已上传（${uploadedUrls.length} 张），请重试剩余图片`, { id: toastId });
      } else {
        toast.error("图片上传失败，请重试", { id: toastId });
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = () => {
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
    addRecord.mutate({
      direction,
      amount: Math.round(value * 100) / 100,
      petId,
      description: note.trim(),
      date,
      images: uploadedImages,
    });
  };

  return (
    <PageShell className="pb-[calc(112px+env(safe-area-inset-bottom))]">
      <TopBar title="记一笔" back={() => navigate(wkPath("/ledger"))} />
      <main className="px-4 pt-4">
        <p className="text-[11px]" style={{ color: WK.muted }}>这笔钱，是为谁花的？</p>

        <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl p-1" style={{ background: WK.paper }}>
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

        <div className="mt-4">
          <div className="mb-1.5 text-[12px] font-semibold" style={{ color: WK.text }}>算在谁身上</div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            <PetChoice active={petId === 0} onClick={() => setPetId(0)} label="毛孩子共享">
              <SharedPetsMark pets={pets} size={20} />
            </PetChoice>
            {overview.isLoading ? (
              <div className="flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-[11px]" style={{ background: WK.paper, color: WK.muted }}>
                <Loader2 size={13} className="animate-spin" />
                档案加载中
              </div>
            ) : null}
            {overview.isError ? (
              <button
                type="button"
                onClick={() => overview.refetch()}
                className="flex h-10 shrink-0 items-center rounded-full px-3 text-[11px] font-semibold"
                style={{ background: WK.primarySoft, color: WK.primaryDark }}
              >
                档案未载入，重试
              </button>
            ) : null}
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

        <div className="mt-4 flex items-start gap-3">
          <label className="block w-[150px] shrink-0">
            <span className="mb-1.5 block text-[12px] font-semibold" style={{ color: WK.muted }}>日期</span>
            <span
              className="relative flex h-11 w-full items-center gap-2 overflow-hidden rounded-[14px] border bg-white px-3"
              style={{ borderColor: WK.line }}
            >
              <CalendarDays size={15} className="shrink-0" style={{ color: WK.primary }} />
              <span className="min-w-0 flex-1 whitespace-nowrap text-[13px] font-semibold" style={{ color: WK.ink }}>
                {date}
              </span>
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
          <label className="block min-w-0 flex-1">
            <span className="mb-1.5 block text-[12px] font-semibold" style={{ color: WK.muted }}>备注</span>
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="例如：洗护"
              maxLength={500}
              style={inputStyle}
            />
          </label>
        </div>
        <p className="mt-1.5 text-[10px]" style={{ color: WK.subtle }}>默认今天，点日期可以改成任意一天。</p>

        <section className="mt-4 rounded-[22px] p-4" style={{ background: WK.paper }}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[12px] font-semibold" style={{ color: WK.text }}>图片（选填）</div>
              <p className="mt-0.5 text-[10px] leading-5" style={{ color: WK.muted }}>最多10张，压缩后保存到腾讯云 COS。</p>
            </div>
            <span className="shrink-0 text-[10px]" style={{ color: WK.subtle }}>{uploadedImages.length}/{MAX_IMAGES}</span>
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
            {uploadedImages.map((image, index) => (
              <div key={`${image}-${index}`} className="relative h-20 w-20 shrink-0">
                <img src={image} alt={`记账图片${index + 1}`} className="h-full w-full rounded-xl object-cover" />
                <button
                  type="button"
                  onClick={() => setUploadedImages((prev) => prev.filter((_, itemIndex) => itemIndex !== index))}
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
            {uploadedImages.length < MAX_IMAGES ? (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="flex h-20 w-20 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed disabled:opacity-60"
                style={{ borderColor: WK.line, background: WK.canvas, color: WK.muted }}
              >
                {uploading ? <Loader2 size={22} className="animate-spin" /> : <ImageIcon size={22} />}
                <span className="text-[10px]">{uploading ? "上传中" : uploadedImages.length ? "继续添加" : "添加图片"}</span>
              </button>
            ) : null}
          </div>
        </section>
      </main>

      <footer
        className="fixed inset-x-0 bottom-0 z-30 border-t"
        style={{ background: "rgba(255,249,243,0.97)", borderColor: WK.line, backdropFilter: "blur(16px)" }}
      >
        <div className="mx-auto max-w-md px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3">
          <Button className="w-full" onClick={handleSubmit} loading={addRecord.isPending} disabled={uploading || !Number(amount)}>
            保存这笔
          </Button>
          <p className="mt-2 text-center text-[10px]" style={{ color: WK.subtle }}>商城订单付款后会自动记在“毛孩子共享·支出”</p>
        </div>
      </footer>

      {previewImageUrl ? (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center"
          style={{ background: "rgba(0,0,0,0.92)" }}
          onClick={() => setPreviewImageUrl(null)}
        >
          <img
            src={previewImageUrl}
            alt="记账图片预览"
            className="max-h-[90vh] max-w-[95vw] rounded-lg object-contain shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          />
          <button
            type="button"
            className="absolute right-4 top-[calc(16px+env(safe-area-inset-top))] grid h-10 w-10 place-items-center rounded-full bg-white/20 text-white active:bg-white/30"
            onClick={() => setPreviewImageUrl(null)}
            aria-label="关闭图片预览"
          >
            <X size={20} />
          </button>
        </div>
      ) : null}
    </PageShell>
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
