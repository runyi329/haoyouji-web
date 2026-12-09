import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "wouter";
import { CalendarDays, Camera, Check, ChevronDown, ChevronLeft, ChevronRight, Download, FileText, LayoutGrid, Loader2, MapPin, Mars, MoreHorizontal, PawPrint, PencilLine, Play, Plus, Share2, Tags, Trash2, Venus, X } from "lucide-react";
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { getD07Csrf } from "@/lib/d07-csrf";
import { BottomNav, Button, EmptyState, Field, Loading, PageShell, TopBar, inputStyle } from "./WangkaUi";
import { WangkaPhotoCropper } from "./WangkaPhotoCropper";
import { WangkaLocationPicker } from "./WangkaLocationPicker";
import {
  GENDER_LABEL,
  compressPetImage,
  petAgeFromBirthYear,
  WK,
  wkPath,
} from "./wangka-theme";

type PetForm = {
  name: string;
  species: "cat" | "dog" | "other";
  breed: string;
  gender: "" | "male" | "female" | "unknown";
  birthYear: string;
  birthplace: string;
  weightKg: string;
  weightRange: string;
  coatColor: string;
  personality: string;
  sterilized: boolean;
  sterilizedDate: string;
  hadOffspring: boolean;
  offspringDate: string;
  offspringYears: string;
  offspringCount: string;
  medicalHistory: string;
  vaccineDate: string;
  dewormDate: string;
  avatarUrl: string;
  photos: string[];
  notes: string;
};

const EMPTY_FORM: PetForm = {
  name: "",
  species: "cat",
  breed: "",
  gender: "",
  birthYear: "",
  birthplace: "",
  weightKg: "",
  weightRange: "",
  coatColor: "",
  personality: "",
  sterilized: false,
  sterilizedDate: "",
  hadOffspring: false,
  offspringDate: "",
  offspringYears: "",
  offspringCount: "",
  medicalHistory: "",
  vaccineDate: "",
  dewormDate: "",
  avatarUrl: "",
  photos: [],
  notes: "",
};

const COAT_COLOR_GROUPS: { label: string; options: string[] }[] = [
  {
    label: "猫咪常见",
    options: ["橘色", "橘白", "狸花", "黑狸花", "银渐层", "金渐层", "蓝灰", "蓝白", "三花", "玳瑁", "奶牛", "重点色", "棕虎斑", "银虎斑"],
  },
  {
    label: "狗狗常见",
    options: ["金色", "奶油色", "香槟色", "巧克力色", "黄白", "棕白", "黑白", "三色", "虎斑", "陨石色", "狼灰色", "铁包金", "花色"],
  },
  {
    label: "通用",
    options: ["黑色", "白色", "灰色", "棕色", "黄色", "红色", "混色"],
  },
];

const COAT_COLOR_OPTIONS = COAT_COLOR_GROUPS.flatMap((group) => group.options);

function formatDate(value: string) {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  return `${year}.${month}.${day}`;
}

function formatDuration(seconds: number) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

type SharePhotoEntry = {
  file?: File;
  promise: Promise<File | null>;
};

const sharePhotoCache = new Map<string, SharePhotoEntry>();

function photoExtension(url: string) {
  return (url.split("?")[0].match(/\.([a-z0-9]{2,5})$/i)?.[1] || "jpg").toLowerCase();
}

function photoDownloadHref(url: string) {
  return `/api/wangka/photo-download?url=${encodeURIComponent(url)}`;
}

function prefetchSharePhoto(url: string) {
  const existing = sharePhotoCache.get(url);
  if (existing) return existing;
  const entry: SharePhotoEntry = { promise: Promise.resolve(null) };
  entry.promise = fetch(`${photoDownloadHref(url)}&proxy=1`, { credentials: "include" })
    .then(async (response) => {
      if (!response.ok) throw new Error("图片读取失败");
      const blob = await response.blob();
      if (!blob.size) throw new Error("图片内容为空");
      const file = new File([blob], `旺咔相册.${photoExtension(url)}`, { type: blob.type || "image/jpeg" });
      entry.file = file;
      return file;
    })
    .catch(() => {
      sharePhotoCache.delete(url);
      return null;
    });
  sharePhotoCache.set(url, entry);
  return entry;
}

type DraftPhoto = { id: string; url: string; petIds: number[] };

function SortableDraftPhoto({
  photo,
  index,
  uploading,
  pets,
  onTag,
  onRemove,
}: {
  photo: DraftPhoto;
  index: number;
  uploading: boolean;
  pets: PetAlbumPet[];
  onTag: () => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: photo.id });
  const names = petNamesForIds(pets, photo.petIds);
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.55 : 1,
        zIndex: isDragging ? 20 : undefined,
        WebkitTouchCallout: "none",
        WebkitUserSelect: "none",
      }}
      {...attributes}
      {...listeners}
      onContextMenu={(event) => event.preventDefault()}
      className="relative aspect-square cursor-grab overflow-hidden rounded-[3px] active:cursor-grabbing"
    >
      <img src={photo.url} alt={`记录照片 ${index + 1}`} className="pointer-events-none h-full w-full object-cover" draggable={false} />
      {uploading && photo.url.startsWith("blob:") ? (
        <span className="absolute inset-0 grid place-items-center bg-black/25 text-white">
          <Loader2 size={22} className="animate-spin" />
        </span>
      ) : null}
      <button
        type="button"
        onPointerDown={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          onTag();
        }}
        className="absolute bottom-1 right-1 flex max-w-[calc(100%-8px)] flex-wrap items-center justify-end gap-1 rounded-[4px] bg-white/40 px-1 py-0.5 backdrop-blur-[3px]"
        style={{ height: "auto", width: "auto", color: WK.primaryDark }}
        aria-label="给这张照片打标签"
      >
        <Tags size={9} className="shrink-0" />
        {names.length ? names.map((name, index) => (
          <span
            key={`${name}-${index}`}
            className="rounded-[4px] bg-white/60 px-1 py-0.5 text-[7px] font-semibold leading-[1.2]"
          >
            {name}
          </span>
        )) : (
          <span className="rounded-[4px] bg-white/60 px-1 py-0.5 text-[7px] font-semibold leading-[1.2]">
            标记
          </span>
        )}
      </button>
      <button
        type="button"
        onPointerDown={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          onRemove();
        }}
        disabled={uploading && photo.url.startsWith("blob:")}
        className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/55 text-white disabled:opacity-40"
        aria-label="删除照片"
      >
        <X size={11} />
      </button>
    </div>
  );
}

function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = Number(video.duration);
      URL.revokeObjectURL(objectUrl);
      resolve(Number.isFinite(duration) ? duration : 0);
    };
    video.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("无法读取视频，请换一个视频"));
    };
    video.src = objectUrl;
  });
}

function createVideoPoster(file: File): Promise<string> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    let settled = false;
    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
      video.removeAttribute("src");
      video.load();
    };
    const finish = (poster: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(poster);
    };
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    video.onloadeddata = () => {
      try {
        video.currentTime = Math.min(0.1, Math.max(0, video.duration / 2));
      } catch {
        finish("");
      }
    };
    video.onseeked = () => {
      try {
        const width = Math.min(360, video.videoWidth || 360);
        const height = Math.max(1, Math.round((width * (video.videoHeight || 640)) / (video.videoWidth || 360)));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) return finish("");
        context.drawImage(video, 0, 0, width, height);
        finish(canvas.toDataURL("image/jpeg", 0.8));
      } catch {
        finish("");
      }
    };
    video.onerror = () => finish("");
    video.src = objectUrl;
    video.load();
  });
}

function DateField({
  value,
  onChange,
  placeholder = "选择日期",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="relative w-full min-w-0 overflow-hidden rounded-[14px]">
      <div
        className="pointer-events-none flex h-11 w-full min-w-0 items-center justify-center text-[13px]"
        style={{ ...inputStyle, padding: "0 8px" }}
      >
        {value ? formatDate(value) : <span style={{ color: WK.subtle }}>{placeholder}</span>}
      </div>
      <input
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={placeholder}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        style={{
          minWidth: 0,
          maxWidth: "100%",
          boxSizing: "border-box",
          padding: 0,
          border: 0,
          background: "transparent",
        }}
      />
    </div>
  );
}

function birthYearOf(value: string) {
  const match = String(value || "").match(/^(\d{4})/);
  return match ? match[1] : "";
}

function birthYearText(value: string) {
  const year = birthYearOf(value);
  return year ? `${year}年` : "";
}

export function WangkaPetsPage() {
  const [, navigate] = useLocation();
  const pets = trpc.wangka.pets.list.useQuery(undefined, { retry: 1 });

  useEffect(() => {
    if (!pets.isLoading && pets.data?.length) {
      navigate(wkPath(`/pets/${pets.data[0].id}`), { replace: true });
    }
  }, [navigate, pets.data, pets.isLoading]);

  if (pets.isLoading || pets.data?.length) {
    return (
      <PageShell className="pb-[calc(84px+env(safe-area-inset-bottom))]">
        <TopBar title="档案" hideBack />
        <Loading text="正在读取档案…" />
        <BottomNav active="pets" />
      </PageShell>
    );
  }

  return (
    <PageShell className="pb-[calc(84px+env(safe-area-inset-bottom))]">
      <TopBar title="档案" hideBack />
      <EmptyState
        title="还没有档案"
        description="给家里的每只猫咪或狗狗单独建档。名字、品种、出生年份等都可以先空着，之后再慢慢补充。"
        action={<Button onClick={() => navigate(wkPath("/pets/new"))}>添加第一份档案</Button>}
      />
      <BottomNav active="pets" />
    </PageShell>
  );
}

function InfoTile({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return (
    <div
      className={`${wide ? "col-span-2" : ""} min-w-0 rounded-[14px] px-3 py-2`}
      style={{ background: "#FBF6F8" }}
    >
      <div className="text-[12px] leading-none" style={{ color: WK.muted }}>{label}</div>
      <div
        className="mt-1.5 break-words text-[15px] font-semibold leading-[1.45]"
        style={{ color: value ? WK.text : WK.subtle }}
      >
        {value || "未填写"}
      </div>
    </div>
  );
}

export function WangkaPetDetailPage({ petId }: { petId: number }) {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const pets = trpc.wangka.pets.list.useQuery(undefined, { retry: 1 });
  const pet = (pets.data || []).find((item) => item.id === petId);
  const petList = pets.data || [];
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileTab, setProfileTab] = useState<"basic" | "health">("basic");
  const [coverSheetOpen, setCoverSheetOpen] = useState(false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverUploading, setCoverUploading] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const profileScrollRef = useRef<HTMLDivElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);

  const remove = trpc.wangka.pets.remove.useMutation({
    onSuccess: async () => {
      toast.success("档案已删除");
      try {
        await utils.wangka.pets.list.refetch();
      } catch {
        // 列表刷新失败时仍回到档案入口，由入口页按现有缓存处理。
      }
      utils.wangka.myContext.invalidate();
      navigate(wkPath("/pets"));
    },
    onError: (error) => toast.error(error.message || "删除失败"),
  });

  const uploadCoverPhoto = trpc.wangka.pets.uploadPhoto.useMutation();
  const setCover = trpc.wangka.pets.setCover.useMutation();

  useEffect(() => {
    if (pets.isLoading || !pets.data?.length) return;
    if (!pets.data.some((item) => item.id === petId)) {
      navigate(wkPath(`/pets/${pets.data[0].id}`), { replace: true });
    }
  }, [navigate, petId, pets.data, pets.isLoading]);

  useEffect(() => {
    setMenuOpen(false);
    setProfileOpen(false);
    setProfileTab("basic");
    setCoverSheetOpen(false);
    setCoverFile(null);
  }, [petId]);

  useEffect(() => {
    if (!profileOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !remove.isPending) setProfileOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [profileOpen, remove.isPending]);

  useEffect(() => {
    if (!profileOpen) setCoverSheetOpen(false);
  }, [profileOpen]);

  useEffect(() => {
    if (!profileOpen) return;
    profileScrollRef.current?.scrollTo({ top: 0 });
  }, [profileOpen, profileTab]);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  if (pets.isLoading) {
    return (
      <PageShell className="pb-[calc(84px+env(safe-area-inset-bottom))]">
        <TopBar title="档案" hideBack />
        <Loading text="正在读取档案…" />
        <BottomNav active="pets" />
      </PageShell>
    );
  }

  if (!pet) {
    const hasOtherPets = petList.length > 0;
    return (
      <PageShell className="pb-[calc(84px+env(safe-area-inset-bottom))]">
        <TopBar title="档案" hideBack />
        <EmptyState
          title={hasOtherPets ? "正在打开其他档案…" : "还没有档案"}
          description={hasOtherPets ? "这份档案可能已经被删除。" : "先给家里的第一只宠物建个档案吧。"}
          action={hasOtherPets ? undefined : <Button onClick={() => navigate(wkPath("/pets/new"))}>添加第一份档案</Button>}
        />
        <BottomNav active="pets" />
      </PageShell>
    );
  }

  const name = pet.name || "未命名";
  const cover = pet.avatarUrl || pet.photos[0] || "";
  const ageText = petAgeFromBirthYear(pet.birthday);
  const hasHealth = Boolean(pet.vaccineDate || pet.dewormDate || pet.medicalHistory || pet.notes);
  const basicFields: { label: string; value: string; wide?: boolean }[] = [
    { label: "品种", value: pet.breed },
    { label: "性别", value: pet.gender ? GENDER_LABEL[pet.gender] : "" },
    { label: "出生年份", value: pet.birthday ? birthYearText(pet.birthday) : "" },
    { label: "年龄", value: ageText },
    { label: "体重", value: pet.weightKg != null ? `${Number(pet.weightKg)} kg` : pet.weightRange },
    { label: "毛发颜色", value: pet.coatColor },
    { label: "性格", value: pet.personality, wide: true },
    { label: "绝育", value: pet.sterilized ? `已绝育${pet.sterilizedDate ? ` · ${formatDate(pet.sterilizedDate)}` : ""}` : "未绝育" },
    ...(pet.gender === "female"
      ? [{ label: "生育", value: pet.hadOffspring ? `已生育${pet.offspringYears ? ` · ${pet.offspringYears}` : ""}${pet.offspringCount ? ` · ${pet.offspringCount} 只` : ""}${!pet.offspringYears && !pet.offspringCount && pet.offspringDate ? ` · ${formatDate(pet.offspringDate)}` : ""}` : "未生育" }]
      : []),
    { label: "出生地", value: pet.birthplace, wide: true },
  ];
  const sortedBasicFields = [...basicFields].sort(
    (left, right) => Number(Boolean(right.value.trim())) - Number(Boolean(left.value.trim()))
  );

  const chooseCover = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("请选择图片文件");
      return;
    }
    setCoverSheetOpen(false);
    setCoverFile(file);
  };

  const uploadCroppedCover = async (imageData: string) => {
    if (coverUploading) return;
    setCoverUploading(true);
    try {
      const uploaded = await uploadCoverPhoto.mutateAsync({ imageData, purpose: "profile" });
      await setCover.mutateAsync({ id: pet.id, avatarUrl: uploaded.url });
      await utils.wangka.pets.list.refetch();
      toast.success("头像已更新");
      setCoverFile(null);
    } catch (error: any) {
      toast.error(error?.message || "头像更新失败");
    } finally {
      setCoverUploading(false);
    }
  };

  const switchToNextPet = () => {
    if (petList.length < 2) return;
    const currentIndex = petList.findIndex((item) => item.id === pet.id);
    const nextPet = petList[(currentIndex + 1) % petList.length];
    if (nextPet && nextPet.id !== pet.id) navigate(wkPath(`/pets/${nextPet.id}`));
  };

  return (
    <PageShell className="pb-[calc(84px+env(safe-area-inset-bottom))]">
      <TopBar
        title=""
        transparent
        right={
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              className="grid h-9 w-9 place-items-center rounded-full active:scale-95"
              style={{ background: menuOpen ? WK.primarySoft : "rgba(255,255,255,0.72)", color: WK.ink }}
              aria-label="档案操作"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
            >
              <MoreHorizontal size={20} />
            </button>
            {menuOpen ? (
              <div
                role="menu"
                className="absolute right-0 top-11 z-50 w-[172px] overflow-hidden rounded-2xl border py-1"
                style={{ background: WK.paper, borderColor: WK.line, boxShadow: "0 14px 36px rgba(101,58,73,0.16)" }}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    navigate(wkPath(`/pets/${pet.id}/profile`));
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-[12px] font-medium"
                  style={{ color: WK.text }}
                >
                  <FileText size={14} style={{ color: WK.primary }} /> 查看档案
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    navigate(wkPath("/pets/new"));
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-[12px] font-medium"
                  style={{ color: WK.text }}
                >
                  <Plus size={14} style={{ color: WK.primary }} /> 添加档案
                </button>
              </div>
            ) : null}
          </div>
        }
      />
      <main className="-mt-14 space-y-3 pt-0">
        <div className="relative">
          <div className="relative">
            <div className="relative aspect-[4/3] w-full overflow-hidden" style={{ background: WK.primarySoft }}>
              {cover ? (
                <img src={cover} alt={name} className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full w-full place-items-center" style={{ color: WK.primary }}>
                  <PawPrint size={54} strokeWidth={1.4} />
                </div>
              )}
            </div>
            <div className="absolute inset-x-0 bottom-0 flex translate-y-1/2 items-end justify-end gap-1.5 px-3">
              {[...petList].sort((a, b) => (a.id === pet.id ? 1 : 0) - (b.id === pet.id ? 1 : 0)).map((item) => {
              const active = item.id === pet.id;
              const size = active
                ? (petList.length >= 4 ? 54 : 68)
                : (petList.length >= 4 ? 46 : 58);
              return (
                <div
                  key={item.id}
                  className="flex shrink-0 flex-col items-center"
                >
                  <span
                    className={`mb-1 max-w-[84px] truncate text-center text-white ${
                      active ? "text-[12px] font-semibold" : "text-[11px] font-medium"
                    }`}
                    style={{ textShadow: "0 1px 4px rgba(0,0,0,0.8), 0 0 2px rgba(0,0,0,0.55)" }}
                  >
                    {item.name || "未命名"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (active) switchToNextPet();
                      else navigate(wkPath(`/pets/${item.id}`));
                    }}
                    className="relative shrink-0 overflow-hidden rounded-[12px] border-[3px] bg-[#FBEAF1] shadow-[0_3px_10px_rgba(101,58,73,0.22)] transition-all duration-200"
                    style={{
                      width: size,
                      height: size,
                      borderColor: active ? "#FFFFFF" : "rgba(255,255,255,0.72)",
                      opacity: active ? 1 : 0.55,
                    }}
                    aria-label={active ? "切换到下一只宠物" : `切换到${item.name || "未命名"}`}
                    title={active ? "点击切换到下一只宠物" : `切换到${item.name || "未命名"}`}
                  >
                    {item.avatarUrl ? (
                      <img src={item.avatarUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="grid h-full w-full place-items-center" style={{ color: WK.primary }}>
                        <PawPrint size={18} />
                      </span>
                    )}
                  </button>
                </div>
              );
              })}
            </div>
          </div>
        </div>

        <div className="px-4 pt-8">
          <PetMomentsSection pets={petList} activePetId={pet.id} />
        </div>
      </main>

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => {
          chooseCover(event.target.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
      <input
        ref={albumInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          chooseCover(event.target.files?.[0]);
          event.currentTarget.value = "";
        }}
      />

      {coverSheetOpen && typeof document !== "undefined" ? createPortal(
        <div
          className="fixed inset-0 z-[96] flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
          onClick={() => setCoverSheetOpen(false)}
        >
          <div
            className="w-full max-w-[430px] overflow-hidden rounded-t-[16px] bg-white pb-[env(safe-area-inset-bottom)] sm:rounded-[16px]"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="w-full py-4 text-center active:bg-black/[0.03]"
            >
              <span className="block text-[16px] font-semibold" style={{ color: WK.ink }}>拍摄</span>
              <span className="mt-1 block text-[11px]" style={{ color: WK.subtle }}>照片</span>
            </button>
            <button
              type="button"
              onClick={() => albumInputRef.current?.click()}
              className="w-full py-4 text-center text-[16px] font-semibold active:bg-black/[0.03]"
              style={{ color: WK.ink, borderTop: "1px solid #F1ECEE" }}
            >
              从手机相册选择
            </button>
            <div className="h-2" style={{ background: "#F2EFF0" }} />
            <button
              type="button"
              onClick={() => setCoverSheetOpen(false)}
              className="w-full py-4 text-center text-[16px] font-semibold active:bg-black/[0.03]"
              style={{ color: WK.ink }}
            >
              取消
            </button>
          </div>
        </div>,
        document.body
      ) : null}

      {coverFile ? (
        <WangkaPhotoCropper
          file={coverFile}
          uploading={coverUploading}
          aspect={1}
          initialFocus="upper"
          allowFit
          title="更换头像"
          note="头像会按 1:1 居中裁剪并压缩后上传，默认偏向宠物头部；点“整张显示”会保留完整照片，并用照片自身的虚化背景填满圆形，不会留白。服务端再统一压缩存储到腾讯云 COS。"
          onCancel={() => {
            if (!coverUploading) setCoverFile(null);
          }}
          onConfirm={uploadCroppedCover}
        />
      ) : null}

      {profileOpen && typeof document !== "undefined" ? createPortal(
        <div
          className="fixed inset-0 z-[88] flex items-end justify-center bg-black/40 pt-[88px] sm:items-center sm:p-4"
          onClick={() => {
            if (!remove.isPending) setProfileOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="现有档案"
            className="flex h-full max-h-[92vh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-[26px] bg-white px-4 pb-5 pt-3 shadow-xl sm:h-[88vh] sm:max-h-[88vh] sm:rounded-[26px]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-9 rounded-full" style={{ background: "#EADDE3" }} />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[18px] font-bold" style={{ color: WK.ink }}>宠物档案</div>
                <p className="mt-1 text-[12px] leading-relaxed" style={{ color: WK.subtle }}>
                  资料和健康记录，点下方修改。
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCoverSheetOpen(true)}
                  disabled={remove.isPending}
                  className="grid h-9 w-9 place-items-center rounded-full disabled:opacity-50"
                  style={{ background: WK.primarySoft, color: WK.primary }}
                  aria-label="更换头像"
                  title="更换头像"
                >
                  <Camera size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => setProfileOpen(false)}
                  disabled={remove.isPending}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full disabled:opacity-50"
                  style={{ background: "#FBF6F8", color: WK.muted }}
                  aria-label="关闭档案"
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            <div
              className="mt-4 flex min-h-[104px] overflow-hidden rounded-[18px]"
              style={{ background: "linear-gradient(135deg, #FBEAF1 0%, #FBF6F8 100%)", border: `1px solid ${WK.line}` }}
            >
              <span className="relative grid w-[112px] shrink-0 self-stretch place-items-center" style={{ color: WK.primary }}>
                {!pet.avatarUrl ? <PawPrint size={28} /> : null}
                {pet.avatarUrl ? (
                  <img
                    src={pet.avatarUrl}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover"
                    style={{
                      WebkitMaskImage:
                        "linear-gradient(90deg, #000 0%, #000 62%, rgba(0,0,0,0.72) 82%, rgba(0,0,0,0.28) 94%, transparent 100%)",
                      maskImage:
                        "linear-gradient(90deg, #000 0%, #000 62%, rgba(0,0,0,0.72) 82%, rgba(0,0,0,0.28) 94%, transparent 100%)",
                    }}
                  />
                ) : null}
              </span>
              <span className="flex min-w-0 flex-1 flex-col justify-center px-4 py-3">
                <span className="block truncate text-[20px] font-bold" style={{ color: WK.ink }}>{name}</span>
                <span className="mt-2 flex items-center gap-2">
                  {pet.gender === "male" || pet.gender === "female" ? (
                    <span
                      className="grid h-6 w-6 shrink-0 place-items-center rounded-full"
                      style={{
                        background: pet.gender === "male" ? "#EAF1FF" : "#FBEAF1",
                        color: pet.gender === "male" ? "#5B8DEF" : WK.primary,
                      }}
                    >
                      {pet.gender === "male" ? <Mars size={14} strokeWidth={2.4} /> : <Venus size={14} strokeWidth={2.4} />}
                    </span>
                  ) : null}
                  <span className="text-[13px] font-medium" style={{ color: ageText ? WK.text : WK.subtle }}>
                    {ageText || "年龄未填写"}
                  </span>
                </span>
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-1 rounded-[15px] p-1" style={{ background: "#FBF6F8" }}>
              {([
                { key: "basic" as const, label: "基础资料" },
                { key: "health" as const, label: "健康记录" },
              ]).map((tab) => {
                const active = profileTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setProfileTab(tab.key)}
                    className="flex h-10 items-center justify-center gap-1.5 rounded-[12px] text-[15px] transition-colors"
                    style={{
                      background: active ? "#FFFFFF" : "transparent",
                      color: active ? WK.primaryDark : WK.muted,
                      fontWeight: active ? 700 : 600,
                      boxShadow: active ? "0 1px 5px rgba(142,36,80,0.10)" : "none",
                    }}
                    aria-pressed={active}
                  >
                    {tab.label}
                    {tab.key === "health" && hasHealth ? (
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: active ? WK.primary : WK.subtle }} />
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div ref={profileScrollRef} className="min-h-0 flex-1 overflow-y-auto">
              {profileTab === "basic" ? (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {sortedBasicFields.map((field) => (
                    <InfoTile key={field.label} label={field.label} value={field.value} wide={field.wide} />
                  ))}
                </div>
              ) : (
                <div className="mt-3">
                  {hasHealth ? (
                    <div className="grid grid-cols-2 gap-2">
                      <InfoTile label="最近疫苗" value={pet.vaccineDate ? formatDate(pet.vaccineDate) : ""} />
                      <InfoTile label="最近驱虫" value={pet.dewormDate ? formatDate(pet.dewormDate) : ""} />
                      {pet.medicalHistory ? (
                        <div className="col-span-2 rounded-[14px] px-3 py-3" style={{ background: "#FBF6F8" }}>
                          <div className="text-[12px] leading-none" style={{ color: WK.muted }}>疾病史</div>
                          <p className="mt-1.5 whitespace-pre-wrap text-[14px] leading-[1.65]" style={{ color: WK.text }}>{pet.medicalHistory}</p>
                        </div>
                      ) : null}
                      {pet.notes ? (
                        <div className="col-span-2 rounded-[14px] px-3 py-3" style={{ background: "#FBF6F8" }}>
                          <div className="text-[12px] leading-none" style={{ color: WK.muted }}>备注</div>
                          <p className="mt-1.5 whitespace-pre-wrap text-[14px] leading-[1.65]" style={{ color: WK.text }}>{pet.notes}</p>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="rounded-[14px] px-3 py-3 text-[13px] leading-relaxed" style={{ background: "#FBF6F8", color: WK.subtle }}>
                      还没有填写疫苗、驱虫、疾病史或备注，点下方「编辑档案」补充。
                    </div>
                  )}
                </div>
              )}
            </div>

            <div
              className="sticky bottom-0 -mx-4 mt-3 grid grid-cols-2 gap-2 border-t px-4 pb-2 pt-3"
              style={{ background: "#FFFFFF", borderColor: WK.line }}
            >
              <Button
                kind="ghost"
                className="text-[15px]"
                onClick={() => {
                  setProfileOpen(false);
                  navigate(wkPath(`/pets/${pet.id}/edit`));
                }}
              >
                <PencilLine size={14} /> 编辑档案
              </Button>
              <Button
                kind="danger"
                className="text-[14px]"
                disabled={remove.isPending}
                loading={remove.isPending}
                onClick={() => {
                  if (window.confirm(`删除「${name}」的档案？照片和相册也会一起删除，且无法恢复。`)) {
                    remove.mutate({ id: pet.id });
                  }
                }}
              >
                <Trash2 size={14} /> {remove.isPending ? "正在删除…" : "删除档案"}
              </Button>
            </div>
          </div>
        </div>,
        document.body
      ) : null}
      <BottomNav active="pets" />
    </PageShell>
  );
}

export function WangkaPetProfilePage({ petId }: { petId: number }) {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const pets = trpc.wangka.pets.list.useQuery(undefined, { retry: 1 });
  const pet = (pets.data || []).find((item) => item.id === petId);
  const [profileTab, setProfileTab] = useState<"basic" | "health">("basic");
  const [coverSheetOpen, setCoverSheetOpen] = useState(false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverUploading, setCoverUploading] = useState(false);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);

  const remove = trpc.wangka.pets.remove.useMutation({
    onSuccess: async () => {
      toast.success("档案已删除");
      try {
        await utils.wangka.pets.list.refetch();
      } catch {
        // 列表刷新失败时仍回到档案入口，由入口页按现有缓存处理。
      }
      utils.wangka.myContext.invalidate();
      navigate(wkPath("/pets"));
    },
    onError: (error) => toast.error(error.message || "删除失败"),
  });
  const uploadCoverPhoto = trpc.wangka.pets.uploadPhoto.useMutation();
  const setCover = trpc.wangka.pets.setCover.useMutation();

  useEffect(() => {
    if (pets.isLoading || !pets.data?.length) return;
    if (!pets.data.some((item) => item.id === petId)) {
      navigate(wkPath(`/pets/${pets.data[0].id}/profile`), { replace: true });
    }
  }, [navigate, petId, pets.data, pets.isLoading]);

  if (pets.isLoading) {
    return (
      <PageShell className="pb-10">
        <TopBar title="宠物档案" back={() => navigate(wkPath("/pets"))} />
        <Loading text="正在读取档案…" />
      </PageShell>
    );
  }

  if (!pet) {
    return (
      <PageShell className="pb-10">
        <TopBar title="宠物档案" back={() => navigate(wkPath("/pets"))} />
        <EmptyState
          title="正在打开其他档案…"
          description="这份档案可能已经被删除。"
          action={<Button onClick={() => navigate(wkPath("/pets"))}>返回档案列表</Button>}
        />
      </PageShell>
    );
  }

  const name = pet.name || "未命名";
  const ageText = petAgeFromBirthYear(pet.birthday);
  const hasHealth = Boolean(pet.vaccineDate || pet.dewormDate || pet.medicalHistory || pet.notes);
  const basicFields: { label: string; value: string; wide?: boolean }[] = [
    { label: "品种", value: pet.breed },
    { label: "性别", value: pet.gender ? GENDER_LABEL[pet.gender] : "" },
    { label: "出生年份", value: pet.birthday ? birthYearText(pet.birthday) : "" },
    { label: "年龄", value: ageText },
    { label: "体重", value: pet.weightKg != null ? `${Number(pet.weightKg)} kg` : pet.weightRange },
    { label: "毛发颜色", value: pet.coatColor },
    { label: "性格", value: pet.personality, wide: true },
    { label: "绝育", value: pet.sterilized ? `已绝育${pet.sterilizedDate ? ` · ${formatDate(pet.sterilizedDate)}` : ""}` : "未绝育" },
    ...(pet.gender === "female"
      ? [{ label: "生育", value: pet.hadOffspring ? `已生育${pet.offspringYears ? ` · ${pet.offspringYears}` : ""}${pet.offspringCount ? ` · ${pet.offspringCount} 只` : ""}${!pet.offspringYears && !pet.offspringCount && pet.offspringDate ? ` · ${formatDate(pet.offspringDate)}` : ""}` : "未生育" }]
      : []),
    { label: "出生地", value: pet.birthplace, wide: true },
  ];
  const sortedBasicFields = [...basicFields].sort(
    (left, right) => Number(Boolean(right.value.trim())) - Number(Boolean(left.value.trim()))
  );

  const chooseCover = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("请选择图片文件");
      return;
    }
    setCoverSheetOpen(false);
    setCoverFile(file);
  };

  const uploadCroppedCover = async (imageData: string) => {
    if (coverUploading) return;
    setCoverUploading(true);
    try {
      const uploaded = await uploadCoverPhoto.mutateAsync({ imageData, purpose: "profile" });
      await setCover.mutateAsync({ id: pet.id, avatarUrl: uploaded.url });
      await utils.wangka.pets.list.refetch();
      toast.success("头像已更新");
      setCoverFile(null);
    } catch (error: any) {
      toast.error(error?.message || "头像更新失败");
    } finally {
      setCoverUploading(false);
    }
  };

  return (
    <PageShell className="pb-10">
      <TopBar
        title="宠物档案"
        back={() => navigate(wkPath(`/pets/${pet.id}`))}
        right={
          <button
            type="button"
            onClick={() => setCoverSheetOpen(true)}
            disabled={remove.isPending}
            className="grid h-9 w-9 place-items-center rounded-full disabled:opacity-50"
            style={{ background: WK.primarySoft, color: WK.primary }}
            aria-label="更换头像"
            title="更换头像"
          >
            <Camera size={17} />
          </button>
        }
      />

      <main className="px-4 pb-10">
        <div
          className="mt-3 flex min-h-[104px] overflow-hidden rounded-[18px]"
          style={{ background: "linear-gradient(135deg, #FBEAF1 0%, #FBF6F8 100%)", border: `1px solid ${WK.line}` }}
        >
          <span className="relative grid w-[112px] shrink-0 self-stretch place-items-center" style={{ color: WK.primary }}>
            {!pet.avatarUrl ? <PawPrint size={28} /> : null}
            {pet.avatarUrl ? (
              <img
                src={pet.avatarUrl}
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
                style={{
                  WebkitMaskImage:
                    "linear-gradient(90deg, #000 0%, #000 62%, rgba(0,0,0,0.72) 82%, rgba(0,0,0,0.28) 94%, transparent 100%)",
                  maskImage:
                    "linear-gradient(90deg, #000 0%, #000 62%, rgba(0,0,0,0.72) 82%, rgba(0,0,0,0.28) 94%, transparent 100%)",
                }}
              />
            ) : null}
          </span>
          <span className="flex min-w-0 flex-1 flex-col justify-center px-4 py-3">
            <span className="block truncate text-[20px] font-bold" style={{ color: WK.ink }}>{name}</span>
            <span className="mt-2 flex items-center gap-2">
              {pet.gender === "male" || pet.gender === "female" ? (
                <span
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-full"
                  style={{
                    background: pet.gender === "male" ? "#EAF1FF" : "#FBEAF1",
                    color: pet.gender === "male" ? "#5B8DEF" : WK.primary,
                  }}
                >
                  {pet.gender === "male" ? <Mars size={14} strokeWidth={2.4} /> : <Venus size={14} strokeWidth={2.4} />}
                </span>
              ) : null}
              <span className="text-[13px] font-medium" style={{ color: ageText ? WK.text : WK.subtle }}>
                {ageText || "年龄未填写"}
              </span>
            </span>
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-1 rounded-[15px] p-1" style={{ background: "#FBF6F8" }}>
          {([
            { key: "basic" as const, label: "基础资料" },
            { key: "health" as const, label: "健康记录" },
          ]).map((tab) => {
            const active = profileTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setProfileTab(tab.key)}
                className="flex h-10 items-center justify-center gap-1.5 rounded-[12px] text-[15px] transition-colors"
                style={{
                  background: active ? "#FFFFFF" : "transparent",
                  color: active ? WK.primaryDark : WK.muted,
                  fontWeight: active ? 700 : 600,
                  boxShadow: active ? "0 1px 5px rgba(142,36,80,0.10)" : "none",
                }}
                aria-pressed={active}
              >
                {tab.label}
                {tab.key === "health" && hasHealth ? (
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: active ? WK.primary : WK.subtle }} />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="mt-3">
          {profileTab === "basic" ? (
            <div className="grid grid-cols-2 gap-2">
              {sortedBasicFields.map((field) => (
                <InfoTile key={field.label} label={field.label} value={field.value} wide={field.wide} />
              ))}
            </div>
          ) : hasHealth ? (
            <div className="grid grid-cols-2 gap-2">
              <InfoTile label="最近疫苗" value={pet.vaccineDate ? formatDate(pet.vaccineDate) : ""} />
              <InfoTile label="最近驱虫" value={pet.dewormDate ? formatDate(pet.dewormDate) : ""} />
              {pet.medicalHistory ? (
                <div className="col-span-2 rounded-[14px] px-3 py-3" style={{ background: "#FBF6F8" }}>
                  <div className="text-[12px] leading-none" style={{ color: WK.muted }}>疾病史</div>
                  <p className="mt-1.5 whitespace-pre-wrap text-[14px] leading-[1.65]" style={{ color: WK.text }}>{pet.medicalHistory}</p>
                </div>
              ) : null}
              {pet.notes ? (
                <div className="col-span-2 rounded-[14px] px-3 py-3" style={{ background: "#FBF6F8" }}>
                  <div className="text-[12px] leading-none" style={{ color: WK.muted }}>备注</div>
                  <p className="mt-1.5 whitespace-pre-wrap text-[14px] leading-[1.65]" style={{ color: WK.text }}>{pet.notes}</p>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="rounded-[14px] px-3 py-3 text-[13px] leading-relaxed" style={{ background: "#FBF6F8", color: WK.subtle }}>
              还没有填写疫苗、驱虫、疾病史或备注，点下方「编辑档案」补充。
            </div>
          )}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button
            kind="ghost"
            className="text-[15px]"
            onClick={() => navigate(wkPath(`/pets/${pet.id}/edit`))}
          >
            <PencilLine size={14} /> 编辑档案
          </Button>
          <Button
            kind="danger"
            className="text-[14px]"
            disabled={remove.isPending}
            loading={remove.isPending}
            onClick={() => {
              if (window.confirm(`删除「${name}」的档案？照片和相册也会一起删除，且无法恢复。`)) {
                remove.mutate({ id: pet.id });
              }
            }}
          >
            <Trash2 size={14} /> {remove.isPending ? "正在删除…" : "删除档案"}
          </Button>
        </div>
      </main>

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => {
          chooseCover(event.target.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
      <input
        ref={albumInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          chooseCover(event.target.files?.[0]);
          event.currentTarget.value = "";
        }}
      />

      {coverSheetOpen && typeof document !== "undefined" ? createPortal(
        <div
          className="fixed inset-0 z-[96] flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
          onClick={() => setCoverSheetOpen(false)}
        >
          <div
            className="w-full max-w-[430px] overflow-hidden rounded-t-[16px] bg-white pb-[env(safe-area-inset-bottom)] sm:rounded-[16px]"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="w-full py-4 text-center active:bg-black/[0.03]"
            >
              <span className="block text-[16px] font-semibold" style={{ color: WK.ink }}>拍摄</span>
              <span className="mt-1 block text-[11px]" style={{ color: WK.subtle }}>照片</span>
            </button>
            <button
              type="button"
              onClick={() => albumInputRef.current?.click()}
              className="w-full py-4 text-center text-[16px] font-semibold active:bg-black/[0.03]"
              style={{ color: WK.ink, borderTop: "1px solid #F1ECEE" }}
            >
              从手机相册选择
            </button>
            <div className="h-2" style={{ background: "#F2EFF0" }} />
            <button
              type="button"
              onClick={() => setCoverSheetOpen(false)}
              className="w-full py-4 text-center text-[16px] font-semibold active:bg-black/[0.03]"
              style={{ color: WK.ink }}
            >
              取消
            </button>
          </div>
        </div>,
        document.body
      ) : null}

      {coverFile ? (
        <WangkaPhotoCropper
          file={coverFile}
          uploading={coverUploading}
          aspect={1}
          initialFocus="upper"
          allowFit
          title="更换头像"
          note="头像会按 1:1 居中裁剪并压缩后上传，默认偏向宠物头部；点“整张显示”会保留完整照片，并用照片自身的虚化背景填满圆形，不会留白。服务端再统一压缩存储到腾讯云 COS。"
          onCancel={() => {
            if (!coverUploading) setCoverFile(null);
          }}
          onConfirm={uploadCroppedCover}
        />
      ) : null}
    </PageShell>
  );
}

export function WangkaPetEditorPage({ petId = null }: { petId?: number | null }) {
  const [, navigate] = useLocation();
  const fileRef = useRef<HTMLInputElement>(null);
  const utils = trpc.useUtils();
  const pets = trpc.wangka.pets.list.useQuery(undefined, { retry: 1 });
  const [form, setForm] = useState<PetForm>(EMPTY_FORM);
  const [loaded, setLoaded] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [pendingAvatar, setPendingAvatar] = useState<File | null>(null);
  const avatarFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!petId || loaded || !pets.data) return;
    const pet = pets.data.find((item) => item.id === petId);
    if (pet) {
      setForm({
        name: pet.name,
        species: pet.species as PetForm["species"],
        breed: pet.breed,
        gender: pet.gender as PetForm["gender"],
        birthYear: birthYearOf(pet.birthday),
        birthplace: pet.birthplace,
        weightKg: pet.weightKg == null ? "" : String(pet.weightKg),
        weightRange: pet.weightRange,
        coatColor: pet.coatColor,
        personality: pet.personality,
        sterilized: pet.sterilized,
        sterilizedDate: pet.sterilizedDate,
        hadOffspring: pet.gender === "female" ? pet.hadOffspring : false,
        offspringDate: pet.gender === "female" ? pet.offspringDate : "",
        offspringYears: pet.gender === "female" ? pet.offspringYears || "" : "",
        offspringCount: pet.gender === "female" ? pet.offspringCount || "" : "",
        medicalHistory: pet.medicalHistory,
        vaccineDate: pet.vaccineDate,
        dewormDate: pet.dewormDate,
        avatarUrl: pet.avatarUrl || "",
        photos: pet.photos.length ? pet.photos : pet.avatarUrl ? [pet.avatarUrl] : [],
        notes: pet.notes,
      });
      setLoaded(true);
    }
  }, [petId, loaded, pets.data]);

  const uploadPhoto = trpc.wangka.pets.uploadPhoto.useMutation({
    onError: (error) => {
      toast.error(error.message || "照片上传失败");
      setUploading(false);
    },
  });

  const save = trpc.wangka.pets.save.useMutation({
    onSuccess: async (result) => {
      toast.success("档案已保存");
      try {
        await utils.wangka.pets.list.refetch();
      } catch {
        // 列表刷新失败时仍进入详情，避免保存成功后停在编辑页。
      }
      utils.wangka.myContext.invalidate();
      navigate(wkPath(`/pets/${result.id}/profile`));
    },
    onError: (error) => toast.error(error.message || "保存失败"),
  });

  const remove = trpc.wangka.pets.remove.useMutation({
    onSuccess: async () => {
      toast.success("档案已删除");
      try {
        await utils.wangka.pets.list.refetch();
      } catch {
        // 列表刷新失败时仍回到档案入口，由入口页按现有缓存处理。
      }
      utils.wangka.myContext.invalidate();
      navigate(wkPath("/pets"));
    },
    onError: (error) => toast.error(error.message || "删除失败"),
  });

  const pickPhoto = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("请选择图片文件");
    if (form.photos.length >= 6) return toast.error("最多上传 6 张照片");
    setPendingPhoto(file);
  };

  const uploadCroppedPhoto = async (imageData: string) => {
    if (uploading) return;
    try {
      setUploading(true);
      const result = await uploadPhoto.mutateAsync({ imageData });
      setForm((current) => ({ ...current, photos: [...current.photos, result.url].slice(0, 6) }));
      setPendingPhoto(null);
      setUploading(false);
    } catch (error: any) {
      toast.error(error?.message || "照片处理失败");
      setUploading(false);
    }
  };

  const uploadCroppedAvatar = async (imageData: string) => {
    if (avatarUploading) return;
    try {
      setAvatarUploading(true);
      const result = await uploadPhoto.mutateAsync({ imageData });
      setForm((current) => ({ ...current, avatarUrl: result.url }));
      setPendingAvatar(null);
      setAvatarUploading(false);
    } catch (error: any) {
      toast.error(error?.message || "头像处理失败");
      setAvatarUploading(false);
    }
  };

  const submit = () => {
    const birthYear = Number(form.birthYear);
    if (form.birthYear && (!/^\d{4}$/.test(form.birthYear) || birthYear < 1900 || birthYear > new Date().getFullYear())) {
      toast.error("出生年份请填写 1900 到今年的四位数字");
      return;
    }
    const weightText = form.weightKg.trim();
    const parsedWeight = Number(weightText);
    if (weightText && (!Number.isFinite(parsedWeight) || parsedWeight < 0 || parsedWeight > 200)) {
      toast.error("体重请填写 0 到 200 kg 之间的数字");
      return;
    }
    save.mutate({
      id: petId || undefined,
      name: form.name.trim(),
      species: form.species,
      breed: form.breed.trim(),
      gender: form.gender,
      birthday: form.birthYear ? `${form.birthYear}-01-01` : "",
      birthplace: form.birthplace.trim(),
      weightKg: weightText ? parsedWeight : null,
      weightRange: weightText ? "" : form.weightRange,
      coatColor: form.coatColor.trim(),
      personality: form.personality.trim(),
      sterilized: form.sterilized,
      sterilizedDate: form.sterilized ? form.sterilizedDate : "",
      hadOffspring: form.gender === "female" ? form.hadOffspring : false,
      offspringDate: form.gender === "female" && form.hadOffspring ? form.offspringDate : "",
      offspringYears: form.gender === "female" && form.hadOffspring ? form.offspringYears.trim() : "",
      offspringCount: form.gender === "female" && form.hadOffspring ? form.offspringCount.trim() : "",
      medicalHistory: form.medicalHistory.trim(),
      vaccineDate: form.vaccineDate,
      dewormDate: form.dewormDate,
      avatarUrl: form.avatarUrl || form.photos[0] || "",
      photos: form.photos,
      notes: form.notes.trim(),
    });
  };

  const coatColorIsPreset = COAT_COLOR_OPTIONS.includes(form.coatColor);
  const coatColorSelectValue = !form.coatColor ? "" : coatColorIsPreset ? form.coatColor : "__custom";

  return (
    <PageShell className="pb-10">
      <TopBar
        title={petId ? "编辑档案" : "添加档案"}
        back={() => navigate(petId ? wkPath(`/pets/${petId}`) : wkPath("/pets"))}
      />
      <main className="space-y-3 px-4 pt-3">
        <div className="rounded-2xl px-4 py-3 text-[11px]" style={{ background: WK.primarySoft, color: WK.text }}>
          所有内容都可以选填，先保存，之后再慢慢补充。照片和时间线里的记录也可以随时再加。
        </div>

        <div className="rounded-[22px] p-4" style={{ background: WK.paper }}>
          <div className="flex items-center gap-4">
            <div className="relative grid h-[82px] w-[82px] shrink-0 place-items-center overflow-hidden rounded-[24px]" style={{ background: WK.primarySoft, color: WK.primary }}>
              {form.avatarUrl || form.photos[0] ? (
                <img src={form.avatarUrl || form.photos[0]} alt="宠物头像预览" className="h-full w-full object-cover" />
              ) : (
                <PawPrint size={28} />
              )}
              {form.avatarUrl ? (
                <span className="absolute bottom-1 left-1 rounded-full bg-black/45 px-1.5 py-0.5 text-[8px] text-white">已设置</span>
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-bold" style={{ color: WK.ink }}>头像</div>
              <p className="mt-1 text-[10px] leading-4" style={{ color: WK.subtle }}>
                头像会按 1:1 居中裁剪，默认偏向宠物头部。可以拖动、放大；上下会填满，不会留白，也不会裁偏。
              </p>
              <button
                type="button"
                onClick={() => avatarFileRef.current?.click()}
                disabled={avatarUploading}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold disabled:opacity-50"
                style={{ background: WK.primarySoft, color: WK.primary }}
              >
                {avatarUploading ? <Loader2 size={13} className="animate-spin" /> : <PencilLine size={13} />}
                {form.avatarUrl ? "重新选择头像" : "选择头像"}
              </button>
            </div>
          </div>
          <input
            ref={avatarFileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file && !file.type.startsWith("image/")) toast.error("请选择图片文件");
              else if (file) setPendingAvatar(file);
              event.currentTarget.value = "";
            }}
          />
        </div>

        <div className="rounded-[22px] p-4" style={{ background: WK.paper }}>
          <div className="mb-3 text-[13px] font-bold" style={{ color: WK.ink }}>照片</div>
          <div className="flex flex-wrap gap-2">
            {form.photos.map((photo, index) => (
              <div key={`${photo}-${index}`} className="relative h-[88px] w-[88px] overflow-hidden rounded-2xl">
                <img src={photo} alt={`宠物照片 ${index + 1}`} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setForm((current) => ({ ...current, photos: current.photos.filter((_, i) => i !== index) }))}
                  className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/50 text-white"
                  aria-label="删除照片"
                >
                  <X size={11} />
                </button>
                {index === 0 ? (
                  <span className="absolute bottom-1 left-1 rounded-full bg-black/50 px-1.5 py-0.5 text-[8px] text-white">第一张</span>
                ) : null}
              </div>
            ))}
            {form.photos.length < 6 ? (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="grid h-[88px] w-[88px] place-items-center rounded-2xl text-center text-[10px]"
                style={{ background: WK.primarySoft, color: WK.primary }}
              >
                {uploading ? <Camera size={20} className="animate-pulse" /> : <><Camera size={20} /><span className="mt-1">添加照片</span></>}
              </button>
            ) : null}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              pickPhoto(event.target.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
          <p className="mt-2 text-[10px]" style={{ color: WK.subtle }}>最多 6 张。未单独设置头像时，第一张作为头像；选好照片后可拖动、缩放裁剪，确认后再上传。</p>
        </div>

        <div className="rounded-[22px] p-4" style={{ background: WK.paper }}>
          <div className="mb-3 text-[13px] font-bold" style={{ color: WK.ink }}>基本信息</div>
          <div className="space-y-3">
            <Field label="昵称 / 名字">
              <input style={inputStyle} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="例如：旺仔（选填）" maxLength={20} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="种类">
                <select style={inputStyle} value={form.species} onChange={(event) => setForm({ ...form, species: event.target.value as PetForm["species"] })}>
                  <option value="cat">猫咪</option>
                  <option value="dog">狗狗</option>
                  <option value="other">其他</option>
                </select>
              </Field>
              <Field label="性别">
                <select
                  style={inputStyle}
                  value={form.gender}
                  onChange={(event) => {
                    const gender = event.target.value as PetForm["gender"];
                    setForm({
                      ...form,
                      gender,
                      ...(gender === "female" ? {} : { hadOffspring: false, offspringDate: "" }),
                    });
                  }}
                >
                  <option value="">未填写</option>
                  <option value="male">公</option>
                  <option value="female">母</option>
                  <option value="unknown">未知</option>
                </select>
              </Field>
            </div>
            <Field label="品种">
              <input style={inputStyle} value={form.breed} onChange={(event) => setForm({ ...form, breed: event.target.value })} placeholder="例如：英国短毛猫" maxLength={30} />
            </Field>
            <Field label="性格">
              <textarea
                style={{ ...inputStyle, height: 88, padding: "11px 13px", lineHeight: 1.6, resize: "vertical" }}
                value={form.personality}
                onChange={(event) => setForm({ ...form, personality: event.target.value })}
                placeholder="例如：亲人、黏人、怕生、活泼好动"
                maxLength={500}
              />
            </Field>
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Field label="出生年份">
                  <input
                    style={inputStyle}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={4}
                    value={form.birthYear}
                    onChange={(event) => setForm({ ...form, birthYear: event.target.value.replace(/\D/g, "").slice(0, 4) })}
                    placeholder="例如 2022"
                  />
                </Field>
              </div>
              <div className="shrink-0">
                <div className="mb-1.5 text-[12px] font-semibold" style={{ color: WK.muted }}>年龄</div>
                <div className="flex h-11 min-w-[82px] items-center justify-center rounded-[14px] px-3 text-[13px] font-semibold" style={{ background: WK.primarySoft, color: WK.primaryDark }}>
                  {form.birthYear ? petAgeFromBirthYear(`${form.birthYear}-01-01`) || "年份有误" : "自动计算"}
                </div>
              </div>
            </div>
            <Field label="体重（kg）">
              <input
                style={inputStyle}
                inputMode="decimal"
                value={form.weightKg}
                maxLength={6}
                onChange={(event) => {
                  const raw = event.target.value.replace(/[^\d.]/g, "");
                  const [whole, ...decimal] = raw.split(".");
                  const next = decimal.length ? `${whole}.${decimal.join("").slice(0, 2)}` : whole;
                  setForm({ ...form, weightKg: next });
                }}
                placeholder="例如 5.2"
              />
            </Field>
            <Field label="出生地">
              <input style={inputStyle} value={form.birthplace} onChange={(event) => setForm({ ...form, birthplace: event.target.value })} placeholder="例如：上海 / 德国" maxLength={60} />
            </Field>
            <Field label="毛发颜色">
              <select
                style={inputStyle}
                value={coatColorSelectValue}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === "__custom") {
                    setForm({ ...form, coatColor: coatColorIsPreset ? "" : form.coatColor });
                  } else {
                    setForm({ ...form, coatColor: value });
                  }
                }}
              >
                <option value="">未填写</option>
                {COAT_COLOR_GROUPS.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.options.map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </optgroup>
                ))}
                <option value="__custom">其他（手动填写）</option>
              </select>
              {coatColorSelectValue === "__custom" ? (
                <input
                  className="mt-2"
                  style={inputStyle}
                  value={form.coatColor}
                  onChange={(event) => setForm({ ...form, coatColor: event.target.value })}
                  placeholder="请填写具体毛色"
                  maxLength={30}
                />
              ) : null}
            </Field>
            <div className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: form.sterilized ? WK.successSoft : "#F8F3F5" }}>
              <button
                type="button"
                onClick={() => setForm({ ...form, sterilized: !form.sterilized })}
                className="flex shrink-0 items-center gap-2"
                aria-pressed={form.sterilized}
              >
                <span className="text-[12px] font-semibold" style={{ color: WK.text }}>是否已绝育</span>
                <span className="grid h-5 w-5 place-items-center rounded-full" style={{ background: form.sterilized ? WK.success : "#FFFFFF", border: `1px solid ${form.sterilized ? WK.success : WK.line}` }}>
                  {form.sterilized ? <Check size={12} color="#FFFFFF" /> : null}
                </span>
              </button>
              {form.sterilized ? (
                <input
                  aria-label="绝育时间（可选）"
                  className="date-centered h-9 min-w-0 flex-1"
                  style={{ ...inputStyle, width: "auto", height: 36, borderRadius: 12, padding: "0 8px", fontSize: 12 }}
                  type="date"
                  value={form.sterilizedDate}
                  onChange={(event) => setForm({ ...form, sterilizedDate: event.target.value })}
                />
              ) : <span className="flex-1" />}
            </div>
            {form.gender === "female" ? (
              <div className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: form.hadOffspring ? WK.successSoft : "#F8F3F5" }}>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, hadOffspring: !form.hadOffspring })}
                  className="flex shrink-0 items-center gap-2"
                  aria-pressed={form.hadOffspring}
                >
                  <span className="text-[12px] font-semibold" style={{ color: WK.text }}>是否已生育</span>
                  <span className="grid h-5 w-5 place-items-center rounded-full" style={{ background: form.hadOffspring ? WK.success : "#FFFFFF", border: `1px solid ${form.hadOffspring ? WK.success : WK.line}` }}>
                    {form.hadOffspring ? <Check size={12} color="#FFFFFF" /> : null}
                  </span>
                </button>
                {form.hadOffspring ? (
                  <>
                    <input
                      aria-label="哪几年生的"
                      className="h-9 min-w-0 flex-1 rounded-xl border-0 bg-white px-2 text-[11px] outline-none"
                      style={{ color: WK.text }}
                      value={form.offspringYears}
                      onChange={(event) => setForm({ ...form, offspringYears: event.target.value })}
                      placeholder="哪几年"
                      maxLength={30}
                    />
                    <input
                      aria-label="生过几只"
                      className="h-9 w-[54px] shrink-0 rounded-xl border-0 bg-white px-1 text-center text-[11px] outline-none"
                      style={{ color: WK.text }}
                      value={form.offspringCount}
                      onChange={(event) => setForm({ ...form, offspringCount: event.target.value.replace(/\D/g, "").slice(0, 3) })}
                      placeholder="几只"
                      inputMode="numeric"
                      maxLength={3}
                    />
                  </>
                ) : <span className="flex-1" />}
              </div>
            ) : null}
          </div>
        </div>

        <div className="min-w-0 overflow-hidden rounded-[22px] p-4" style={{ background: WK.paper }}>
          <div className="mb-3 text-[13px] font-bold" style={{ color: WK.ink }}>健康记录</div>
          <div className="space-y-3">
            <Field label="最近疫苗">
              <DateField value={form.vaccineDate} onChange={(value) => setForm({ ...form, vaccineDate: value })} />
            </Field>
            <Field label="最近驱虫">
              <DateField value={form.dewormDate} onChange={(value) => setForm({ ...form, dewormDate: value })} />
            </Field>
          </div>
          <div className="mt-3">
            <Field label="疾病史">
              <textarea
                value={form.medicalHistory}
                onChange={(event) => setForm({ ...form, medicalHistory: event.target.value })}
                placeholder="例如：2024 年 3 月得过猫鼻支，已治愈；对鸡肉过敏"
                rows={3}
                maxLength={1000}
                style={{ ...inputStyle, height: "auto", padding: "10px 13px", lineHeight: 1.6 }}
              />
            </Field>
          </div>
          <div className="mt-3">
            <Field label="备注">
              <textarea
                value={form.notes}
                onChange={(event) => setForm({ ...form, notes: event.target.value })}
                placeholder="过敏、饮食偏好、性格等"
                rows={3}
                maxLength={500}
                style={{ ...inputStyle, height: "auto", padding: "10px 13px", lineHeight: 1.6 }}
              />
            </Field>
          </div>
        </div>

        <Button onClick={submit} loading={save.isPending} className="w-full">
          保存档案
        </Button>
        {petId ? (
          <Button kind="danger" onClick={() => remove.mutate({ id: petId })} loading={remove.isPending} className="w-full">
            <Trash2 size={15} /> 删除这份档案
          </Button>
        ) : null}
      </main>

      {pendingAvatar ? (
        <WangkaPhotoCropper
          file={pendingAvatar}
          uploading={avatarUploading}
          aspect={1}
          outputWidth={900}
          title="裁剪头像"
          note="头像会按 1:1 居中裁剪并压缩后上传，默认偏向宠物头部；点“整张显示”会保留完整照片，并用照片自身的虚化背景填满圆形，不会留白，服务端再统一压缩存储到腾讯云 COS。"
          initialFocus="upper"
          allowFit
          onCancel={() => {
            if (!avatarUploading) setPendingAvatar(null);
          }}
          onConfirm={uploadCroppedAvatar}
        />
      ) : null}

      {pendingPhoto ? (
        <WangkaPhotoCropper
          file={pendingPhoto}
          uploading={uploading}
          aspect={4 / 3}
          title="裁剪档案照片"
          note="照片会按 4:3 裁剪并压缩后上传。服务端再统一压缩存储到腾讯云 COS。"
          onCancel={() => {
            if (!uploading) setPendingPhoto(null);
          }}
          onConfirm={uploadCroppedPhoto}
        />
      ) : null}
    </PageShell>
  );
}

function todayText() {
  return new Date().toLocaleDateString("en-CA");
}

function momentYearText(value: string) {
  return value ? value.slice(0, 4) : "未写日期";
}

function momentDayText(value: string) {
  if (!value) return "—";
  const day = value.split("-")[2];
  return Number(day) ? String(Number(day)).padStart(2, "0") : "—";
}

function momentMonthText(value: string) {
  if (!value) return "";
  const month = value.split("-")[1];
  return Number(month) ? `${Number(month)}月` : "";
}

function momentFullDate(value: string) {
  if (!value) return "未写日期";
  const [year, month, day] = value.split("-");
  return `${year}年${Number(month)}月${Number(day)}日`;
}

type MomentPetTag = { petIds: number[]; scores?: Record<string, number>; confidence?: number; auto?: boolean };

type CollageCell = { col: number; row: number; colSpan: number; rowSpan: number };

// 1-9 张照片都收进一个正方形拼图，按微信朋友圈常见的拼法分配 6x6 网格。
function collageLayout(count: number): CollageCell[] {
  if (count <= 1) return [{ col: 1, row: 1, colSpan: 6, rowSpan: 6 }];
  if (count === 2) return [
    { col: 1, row: 1, colSpan: 3, rowSpan: 6 },
    { col: 4, row: 1, colSpan: 3, rowSpan: 6 },
  ];
  if (count === 3) return [
    { col: 1, row: 1, colSpan: 3, rowSpan: 6 },
    { col: 4, row: 1, colSpan: 3, rowSpan: 3 },
    { col: 4, row: 4, colSpan: 3, rowSpan: 3 },
  ];
  if (count === 4) return [
    { col: 1, row: 1, colSpan: 3, rowSpan: 3 },
    { col: 4, row: 1, colSpan: 3, rowSpan: 3 },
    { col: 1, row: 4, colSpan: 3, rowSpan: 3 },
    { col: 4, row: 4, colSpan: 3, rowSpan: 3 },
  ];
  if (count === 5) return [
    { col: 1, row: 1, colSpan: 3, rowSpan: 3 },
    { col: 4, row: 1, colSpan: 3, rowSpan: 3 },
    { col: 1, row: 4, colSpan: 2, rowSpan: 3 },
    { col: 3, row: 4, colSpan: 2, rowSpan: 3 },
    { col: 5, row: 4, colSpan: 2, rowSpan: 3 },
  ];
  if (count === 6) return Array.from({ length: 6 }, (_, index) => ({
    col: (index % 3) * 2 + 1,
    row: Math.floor(index / 3) * 3 + 1,
    colSpan: 2,
    rowSpan: 3,
  }));
  if (count === 7) return [
    ...[0, 1, 2].map((index) => ({ col: index * 2 + 1, row: 1, colSpan: 2, rowSpan: 2 })),
    ...[0, 1, 2].map((index) => ({ col: index * 2 + 1, row: 3, colSpan: 2, rowSpan: 2 })),
    { col: 1, row: 5, colSpan: 6, rowSpan: 2 },
  ];
  if (count === 8) return [
    ...[0, 1, 2].map((index) => ({ col: index * 2 + 1, row: 1, colSpan: 2, rowSpan: 2 })),
    ...[0, 1, 2].map((index) => ({ col: index * 2 + 1, row: 3, colSpan: 2, rowSpan: 2 })),
    { col: 1, row: 5, colSpan: 3, rowSpan: 2 },
    { col: 4, row: 5, colSpan: 3, rowSpan: 2 },
  ];
  return Array.from({ length: 9 }, (_, index) => ({
    col: (index % 3) * 2 + 1,
    row: Math.floor(index / 3) * 2 + 1,
    colSpan: 2,
    rowSpan: 2,
  }));
}

function MomentPhotoCollage({
  photos,
  photoPetTags,
  pets,
  altPrefix,
}: {
  photos: string[];
  photoPetTags: MomentPetTag[];
  pets: PetAlbumPet[];
  altPrefix: string;
}) {
  const visible = photos.slice(0, 9);
  const layout = collageLayout(visible.length);
  return (
    <div
      className="shrink-0 overflow-hidden rounded-[3px] bg-white"
      style={{ width: "clamp(128px, 40vw, 158px)", aspectRatio: "1 / 1" }}
    >
      <div
        className="grid h-full w-full gap-[2px]"
        style={{ gridTemplateColumns: "repeat(6, minmax(0, 1fr))", gridTemplateRows: "repeat(6, minmax(0, 1fr))" }}
      >
        {visible.map((photo, index) => {
          const cell = layout[index] || layout[layout.length - 1];
          return (
            <div
              key={`${photo}-${index}`}
              className="relative overflow-hidden bg-[#F4F1F2]"
              style={{
                gridColumn: `${cell.col} / span ${cell.colSpan}`,
                gridRow: `${cell.row} / span ${cell.rowSpan}`,
              }}
            >
              <img
                src={photo}
                alt={`${altPrefix || "它"} 相册照片 ${index + 1}`}
                className="h-full w-full object-cover"
                loading="lazy"
              />
              <PhotoPetBadge
                names={petNamesForIds(pets, photoPetTags[index]?.petIds || [])}
                compact
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

type PetAlbumPet = { id: number; name: string; avatarUrl?: string | null };

function petNamesForIds(pets: PetAlbumPet[], ids: number[]) {
  return ids
    .map((id) => pets.find((pet) => pet.id === id)?.name?.trim() || "")
    .filter(Boolean);
}

function PhotoPetBadge({
  names,
  tone = "light",
  compact = false,
}: {
  names: string[];
  tone?: "light" | "dark";
  compact?: boolean;
}) {
  if (!names.length) return null;
  return (
    <span
      style={{ height: "auto", width: "auto" }}
      className="pointer-events-none absolute bottom-1 right-1 flex max-w-[calc(100%-8px)] flex-wrap justify-end gap-1"
    >
      {names.map((name, index) => (
        <span
          key={`${name}-${index}`}
          className={`rounded-[4px] font-semibold ${
            compact ? "px-1 py-0.5 text-[7px]" : "px-1.5 py-0.5 text-[9px]"
          } ${
            tone === "dark"
              ? "bg-black/30 text-white/95 backdrop-blur-[3px]"
              : "bg-white/55 text-[#6A4650] backdrop-blur-[3px]"
          }`}
        >
          {name}
        </span>
      ))}
    </span>
  );
}

type PetMoment = {
  id: number;
  petId: number;
  petIds: number[];
  petName: string;
  petAvatarUrl: string;
  petSpecies: string;
  content: string;
  photos: string[];
  videoUrl: string;
  videoDurationSeconds: number;
  photoPetTags: MomentPetTag[];
  happenedAt: string;
  location: string;
  createdAt: unknown;
};

type AlbumItem = {
  key: string;
  kind: "photo" | "video";
  url: string;
  moment: PetMoment;
  photoIndex: number;
  momentPhotoIndex: number;
};

type MomentFilter = number | "all";

function uniquePetIds(ids: number[]) {
  return [...new Set(ids.filter((id) => Number.isInteger(id) && id > 0))];
}

function momentPetIds(moment: PetMoment) {
  const ids = uniquePetIds(
    moment.petIds?.length ? moment.petIds : (moment.photoPetTags || []).flatMap((tag) => tag.petIds || [])
  );
  if (ids.length) return ids;
  return moment.petId ? [moment.petId] : [];
}

function momentPhotoTags(moment: PetMoment) {
  if (moment.photoPetTags?.length) {
    return moment.photos.map((_, index) => moment.photoPetTags[index] || { petIds: [] });
  }
  const ids = momentPetIds(moment);
  return moment.photos.map(() => ({ petIds: ids }));
}

function momentVisiblePhotos(moment: PetMoment, filter: MomentFilter) {
  const tags = momentPhotoTags(moment);
  return moment.photos
    .map((url, index) => ({ url, tag: tags[index] || { petIds: [] } }))
    .filter(({ tag }) => filter === "all" || tag.petIds.includes(filter));
}

function momentMatches(moment: PetMoment, filter: MomentFilter) {
  if (filter === "all") return true;
  // 只展示真正打了这只狗狗标签的照片；一张合影可以同时出现在多只狗狗下面。
  return momentVisiblePhotos(moment, filter).length > 0;
}

function MomentDetailPhotoGrid({
  photos,
  photoPetTags,
  pets,
  altPrefix,
  onOpen,
}: {
  photos: string[];
  photoPetTags: MomentPetTag[];
  pets: PetAlbumPet[];
  altPrefix: string;
  onOpen: (index: number) => void;
}) {
  if (!photos.length) return null;
  if (photos.length === 1) {
    return (
      <button
        type="button"
        onClick={() => onOpen(0)}
        className="relative mt-4 block w-full overflow-hidden rounded-[4px] bg-black"
        aria-label="查看大图"
      >
        <img
          src={photos[0]}
          alt={`${altPrefix || "它"} 相册照片 1`}
          className="max-h-[68vh] w-full object-contain"
        />
        <PhotoPetBadge names={petNamesForIds(pets, photoPetTags[0]?.petIds || [])} tone="dark" />
      </button>
    );
  }
  return (
    <div className={`mt-4 grid gap-1.5 ${photos.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
      {photos.slice(0, 9).map((photo, index) => (
        <button
          key={`${photo}-${index}`}
          type="button"
          onClick={() => onOpen(index)}
          className="relative aspect-square overflow-hidden rounded-[3px] bg-[#F4F1F2]"
          aria-label={`查看第 ${index + 1} 张照片`}
        >
          <img
            src={photo}
            alt={`${altPrefix || "它"} 相册照片 ${index + 1}`}
            className="h-full w-full object-cover"
            loading="lazy"
          />
          <PhotoPetBadge names={petNamesForIds(pets, photoPetTags[index]?.petIds || [])} compact />
        </button>
      ))}
    </div>
  );
}

function MomentPhotoViewer({
  photos,
  photoPetTags,
  pets,
  index,
  onClose,
  onEditTags,
}: {
  photos: string[];
  photoPetTags: MomentPetTag[];
  pets: PetAlbumPet[];
  index: number;
  onClose: () => void;
  onEditTags?: () => void;
}) {
  const initialIndex = Math.min(Math.max(index, 0), Math.max(0, photos.length - 1));
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [sharing, setSharing] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<{ x: number; y: number; dx: number; dy: number; horizontal: boolean } | null>(null);

  const safeIndex = Math.min(Math.max(currentIndex, 0), Math.max(0, photos.length - 1));
  const photo = photos[safeIndex] || "";
  const extension = photoExtension(photo);
  const downloadName = `旺咔相册-${safeIndex + 1}.${extension}`;
  const downloadHref = photo ? photoDownloadHref(photo) : "";

  useEffect(() => {
    if (typeof document === "undefined") return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollLeft = initialIndex * scroller.clientWidth;
  }, [initialIndex]);

  // 原生分享要求在用户点击的同一段激活期内调用 navigator.share。提前把当前
  // 图片取成 File，点击时就能直接打开系统分享面板，不再先 await 网络请求。
  useEffect(() => {
    if (photo) prefetchSharePhoto(photo);
  }, [photo]);

  if (typeof document === "undefined" || !photos.length || !photo) return null;

  const sharePhoto = async () => {
    if (sharing || !photo) return;
    setSharing(true);
    try {
      const shareNavigator = navigator as Navigator & {
        canShare?: (data: { files?: File[] }) => boolean;
        share?: (data: { files?: File[]; title?: string; text?: string; url?: string }) => Promise<void>;
      };
      if (shareNavigator.share) {
        const file = sharePhotoCache.get(photo)?.file;
        if (file && (!shareNavigator.canShare || shareNavigator.canShare({ files: [file] }))) {
          await shareNavigator.share({ files: [file], title: "旺咔相册" });
          return;
        }
        await shareNavigator.share({ title: "旺咔相册", url: photo });
        return;
      }
      await navigator.clipboard.writeText(photo);
      toast.success("图片链接已复制");
    } catch (error: any) {
      if (error?.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(photo);
        toast.success("图片链接已复制，可粘贴分享");
      } catch {
        toast.error("分享失败，请点下载保存后再分享");
      }
    } finally {
      setSharing(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[105] overflow-hidden bg-black"
      style={{ touchAction: "pan-x" }}
    >
      <div
        ref={scrollerRef}
        className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden"
        style={{
          scrollbarWidth: "none",
          WebkitOverflowScrolling: "touch",
          transform: `translate3d(0, ${dragY}px, 0) scale(${Math.max(0.9, 1 - dragY / 1800)})`,
          transition: dragging ? "none" : "transform 180ms ease-out",
        }}
        onScroll={(event) => {
          const scroller = event.currentTarget;
          if (!scroller.clientWidth) return;
          const next = Math.round(scroller.scrollLeft / scroller.clientWidth);
          setCurrentIndex(Math.min(Math.max(next, 0), photos.length - 1));
        }}
        onTouchStart={(event) => {
          if (event.touches.length !== 1) return;
          const touch = event.touches[0];
          gestureRef.current = { x: touch.clientX, y: touch.clientY, dx: 0, dy: 0, horizontal: false };
          setDragging(true);
        }}
        onTouchMove={(event) => {
          const gesture = gestureRef.current;
          if (!gesture || event.touches.length !== 1) return;
          const touch = event.touches[0];
          gesture.dx = touch.clientX - gesture.x;
          gesture.dy = touch.clientY - gesture.y;
          if (Math.abs(gesture.dx) > Math.abs(gesture.dy)) {
            gesture.horizontal = true;
            if (dragY !== 0) setDragY(0);
            return;
          }
          if (!gesture.horizontal && gesture.dy > 0) setDragY(gesture.dy);
        }}
        onTouchEnd={() => {
          const gesture = gestureRef.current;
          gestureRef.current = null;
          setDragging(false);
          if (dragY > 100 || (gesture && gesture.dy > 90 && Math.abs(gesture.dx) < 60)) {
            onClose();
            return;
          }
          setDragY(0);
        }}
        onTouchCancel={() => {
          gestureRef.current = null;
          setDragging(false);
          setDragY(0);
        }}
      >
        {photos.map((url, photoIndex) => (
          <div
            key={`${url}-${photoIndex}`}
            className="relative h-full w-full shrink-0 snap-center snap-always"
          >
            <img
              src={url}
              alt={`相册照片 ${photoIndex + 1}`}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              draggable={false}
              loading={Math.abs(photoIndex - initialIndex) <= 1 ? "eager" : "lazy"}
            />
            <PhotoPetBadge
              names={petNamesForIds(pets, photoPetTags[photoIndex]?.petIds || [])}
              tone="dark"
            />
          </div>
        ))}
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between bg-gradient-to-b from-black/70 via-black/30 to-transparent px-3 pb-12 text-white"
        style={{ paddingTop: "calc(env(safe-area-inset-top) + 10px)" }}
      >
        <span className="pointer-events-auto rounded-full bg-black/25 px-2.5 py-1.5 text-[12px] font-medium tabular-nums backdrop-blur-md">
          {safeIndex + 1} / {photos.length}
        </span>
        <div className="pointer-events-auto flex items-center gap-2">
          {onEditTags ? (
            <button
              type="button"
              onClick={onEditTags}
              className="flex h-10 items-center gap-1 rounded-full bg-black/35 px-3 text-[12px] font-semibold text-white backdrop-blur-md active:scale-95"
              aria-label="修改照片标签"
            >
              <Tags size={15} />
              改标签
            </button>
          ) : null}
          <a
            href={downloadHref}
            download={downloadName}
            className="grid h-10 w-10 place-items-center rounded-full bg-black/35 text-white backdrop-blur-md active:scale-95"
            aria-label="下载照片"
            title="下载照片"
          >
            <Download size={18} />
          </a>
          <button
            type="button"
            onClick={() => void sharePhoto()}
            disabled={sharing}
            className="grid h-10 w-10 place-items-center rounded-full bg-black/35 text-white backdrop-blur-md active:scale-95 disabled:opacity-55"
            aria-label="分享照片"
            title="分享照片"
          >
            {sharing ? <Loader2 size={18} className="animate-spin" /> : <Share2 size={18} />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="grid h-10 w-10 place-items-center rounded-full bg-black/35 text-white backdrop-blur-md active:scale-95"
            aria-label="关闭大图"
          >
            <X size={19} />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function MomentDetailOverlay({
  moment,
  pets,
  onClose,
  onEdit,
  onDelete,
  onTag,
  onPhotoOpen,
}: {
  moment: PetMoment;
  pets: PetAlbumPet[];
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onTag: () => void;
  onPhotoOpen: (index: number) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  if (typeof document === "undefined") return null;
  const petIds = momentPetIds(moment);
  const author = pets.find((pet) => pet.id === petIds[0]);
  const authorNames = petNamesForIds(pets, petIds);
  return createPortal(
    <div className="fixed inset-0 z-[88] overflow-y-auto" style={{ background: WK.paper }}>
      <header
        className="sticky top-0 z-30 flex items-center justify-between px-4 pb-2"
        style={{
          paddingTop: "calc(env(safe-area-inset-top) + 10px)",
          background: "rgba(251,246,248,0.94)",
          backdropFilter: "blur(14px)",
        }}
      >
        <button
          type="button"
          onClick={onClose}
          className="grid h-9 w-9 place-items-center rounded-full"
          style={{ background: "#F4F1F2", color: WK.text }}
          aria-label="返回相册"
        >
          <ChevronLeft size={20} />
        </button>
        <h3 className="text-[16px] font-bold" style={{ color: WK.ink }}>详情</h3>
        <div className="relative z-40">
          <button
            type="button"
            onClick={() => setMenuOpen((current) => !current)}
            className="grid h-9 w-9 place-items-center rounded-full"
            style={{ background: "#F4F1F2", color: WK.text }}
            aria-label="更多操作"
          >
            <MoreHorizontal size={20} />
          </button>
          {menuOpen ? (
            <>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="fixed inset-0 z-30 cursor-default"
                aria-label="关闭菜单"
              />
              <div className="absolute right-0 top-11 z-40 w-40 overflow-hidden rounded-[12px] bg-white p-1 shadow-xl" style={{ boxShadow: "0 12px 40px rgba(70,35,50,0.16)" }}>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit();
                  }}
                  className="flex w-full items-center gap-2 rounded-[9px] px-3 py-2.5 text-left text-[13px] font-medium active:bg-[#FBF6F8]"
                  style={{ color: WK.text }}
                >
                  <PencilLine size={15} /> 编辑
                </button>
                {moment.photos.length ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onTag();
                    }}
                    className="flex w-full items-center gap-2 rounded-[9px] px-3 py-2.5 text-left text-[13px] font-medium active:bg-[#FBF6F8]"
                    style={{ color: WK.text }}
                  >
                    <PawPrint size={15} /> 宠物标记
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete();
                  }}
                  className="flex w-full items-center gap-2 rounded-[9px] px-3 py-2.5 text-left text-[13px] font-medium active:bg-[#FCEBEB]"
                  style={{ color: WK.danger }}
                >
                  <Trash2 size={15} /> 删除
                </button>
              </div>
            </>
          ) : null}
        </div>
      </header>

      <main className="mx-auto w-full max-w-md px-4 pb-32 pt-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-[8px] bg-white" style={{ color: WK.primary }}>
            {author?.avatarUrl ? (
              <img src={author.avatarUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <PawPrint size={18} />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14px] font-semibold" style={{ color: WK.ink }}>
              {authorNames.length ? authorNames.join("、") : "我的相册"}
            </div>
            <div className="mt-0.5 text-[11px]" style={{ color: WK.muted }}>
              {momentFullDate(moment.happenedAt)}
            </div>
          </div>
        </div>

        {moment.content ? (
          <p className="mt-4 whitespace-pre-wrap text-[17px] leading-[1.75]" style={{ color: WK.text }}>
            {moment.content}
          </p>
        ) : null}

        {moment.videoUrl ? (
          <video
            src={moment.videoUrl}
            controls
            playsInline
            className="mt-4 max-h-[68vh] w-full rounded-[4px] bg-black"
          />
        ) : (
          <MomentDetailPhotoGrid
            photos={moment.photos}
            photoPetTags={momentPhotoTags(moment)}
            pets={pets}
            altPrefix={author?.name || "它"}
            onOpen={onPhotoOpen}
          />
        )}

        {moment.location ? (
          <div className="mt-4 flex items-start gap-1.5 text-[12px] leading-relaxed" style={{ color: WK.muted }}>
            <MapPin size={14} className="mt-0.5 shrink-0" />
            <span className="min-w-0 break-words">{moment.location}</span>
          </div>
        ) : null}
      </main>

      <div
        className="fixed bottom-0 left-0 right-0 z-30 border-t bg-white/95 px-4 pt-2 backdrop-blur"
        style={{ borderColor: WK.line, paddingBottom: "calc(env(safe-area-inset-bottom) + 10px)" }}
      >
        <div className="mx-auto flex max-w-md gap-2">
          <button
            type="button"
            onClick={onEdit}
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[10px] text-[14px] font-semibold"
            style={{ background: WK.primarySoft, color: WK.primaryDark }}
          >
            <PencilLine size={16} /> 编辑
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[10px] text-[14px] font-semibold"
            style={{ background: WK.dangerSoft, color: WK.danger }}
          >
            <Trash2 size={16} /> 删除
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function PhotoTagSheet({
  photos,
  pets,
  initialPhotoPetIds,
  activePetId,
  title = "给照片打标签",
  saving = false,
  onClose,
  onSave,
}: {
  photos: string[];
  pets: PetAlbumPet[];
  initialPhotoPetIds: number[][];
  activePetId?: number;
  title?: string;
  saving?: boolean;
  onClose: () => void;
  onSave: (photoPetIds: number[][]) => void;
}) {
  const [draft, setDraft] = useState<number[][]>(() =>
    photos.map((_, index) => [...(initialPhotoPetIds[index] || [])])
  );
  const activePet = pets.find((pet) => pet.id === activePetId);

  if (typeof document === "undefined") return null;

  const toggle = (photoIndex: number, petId: number) => {
    setDraft((current) =>
      current.map((ids, index) =>
        index === photoIndex
          ? ids.includes(petId)
            ? ids.filter((id) => id !== petId)
            : [...ids, petId]
          : ids
      )
    );
  };

  const addActivePetToAll = () => {
    if (!activePet) return;
    setDraft((current) => current.map((ids) => (ids.includes(activePet.id) ? ids : [...ids, activePet.id])));
  };

  const taggedCount = draft.filter((ids) => ids.length).length;

  return createPortal(
    <div
      className="fixed inset-0 z-[96] flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-[88vh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-[24px] bg-white shadow-xl sm:rounded-[24px]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="shrink-0 px-4 pb-3 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[16px] font-bold" style={{ color: WK.ink }}>{title}</div>
              <p className="mt-1 text-[11px] leading-relaxed" style={{ color: WK.muted }}>
                一张照片可以选多只狗狗；合影里出现几只，就都选上。保存后，切换上面的狗狗头像就能筛出这些照片。
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full disabled:opacity-40"
              style={{ background: "#FBF6F8", color: WK.muted }}
              aria-label="关闭标签面板"
            >
              <X size={15} />
            </button>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-[10px]" style={{ color: WK.subtle }}>
              已标记 {taggedCount}/{photos.length} 张
            </span>
            {activePet && photos.length > 1 ? (
              <button
                type="button"
                onClick={addActivePetToAll}
                className="rounded-full px-2.5 py-1 text-[10px] font-semibold"
                style={{ background: WK.primarySoft, color: WK.primaryDark }}
              >
                全部加上{activePet.name || "当前狗狗"}
              </button>
            ) : null}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">
          {pets.length ? (
            <div className="space-y-2.5">
              {photos.map((url, index) => (
                <div
                  key={`${url}-${index}`}
                  className="rounded-[16px] p-2.5"
                  style={{ background: "#FBF6F8" }}
                >
                  <div className="flex items-start gap-2.5">
                    <div className="relative h-[62px] w-[62px] shrink-0 overflow-hidden rounded-[10px] bg-[#F4F1F2]">
                      <img src={url} alt={`照片 ${index + 1}`} className="h-full w-full object-cover" />
                      <span className="absolute left-1 top-1 rounded-[3px] bg-black/45 px-1 py-0.5 text-[8px] font-semibold text-white">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold" style={{ color: WK.text }}>照片 {index + 1}</div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {pets.map((pet) => {
                          const selected = draft[index]?.includes(pet.id);
                          return (
                            <button
                              key={pet.id}
                              type="button"
                              onClick={() => toggle(index, pet.id)}
                              className="flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-semibold transition-colors"
                              style={{
                                background: selected ? WK.primary : "#FFFFFF",
                                borderColor: selected ? WK.primary : WK.line,
                                color: selected ? "#FFFFFF" : WK.text,
                              }}
                              aria-pressed={selected}
                            >
                              {selected ? <Check size={10} /> : null}
                              <span className="max-w-[88px] truncate">{pet.name || "未命名"}</span>
                            </button>
                          );
                        })}
                      </div>
                      {!draft[index]?.length ? (
                        <div className="mt-1 text-[9px]" style={{ color: WK.subtle }}>
                          未标记的照片不会出现在某只狗狗的筛选里
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-[16px] px-3 py-6 text-center text-[11px] leading-relaxed" style={{ background: "#FBF6F8", color: WK.muted }}>
              还没有宠物档案。先到「档案」里添加狗狗，再回来给照片打标签。
            </div>
          )}
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-2 border-t px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3" style={{ borderColor: WK.line }}>
          <Button kind="ghost" onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button onClick={() => onSave(draft)} loading={saving} disabled={!photos.length}>
            保存标签
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function PetMomentsSection({ pets, activePetId }: { pets: PetAlbumPet[]; activePetId: number }) {
  const utils = trpc.useUtils();
  const momentMediaRef = useRef<HTMLInputElement>(null);
  const moments = trpc.wangka.pets.moments.all.useQuery(undefined, { retry: 1 });
  const albumViewPreference = trpc.wangka.pets.preferences.get.useQuery(undefined, {
    retry: 1,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const albumViewTouchedRef = useRef(false);
  const albumColumnsTouchedRef = useRef(false);
  const [content, setContent] = useState("");
  const [happenedAt, setHappenedAt] = useState(todayText());
  const [location, setLocation] = useState("");
  const [photos, setPhotos] = useState<DraftPhoto[]>([]);
  const [uploading, setUploading] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoPoster, setVideoPoster] = useState("");
  const [videoDurationSeconds, setVideoDurationSeconds] = useState(0);
  const [videoUploading, setVideoUploading] = useState(false);
  const [activeVideo, setActiveVideo] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingMomentId, setEditingMomentId] = useState<number | null>(null);
  const [detailMoment, setDetailMoment] = useState<PetMoment | null>(null);
  const [photoViewer, setPhotoViewer] = useState<{
    photos: string[];
    index: number;
    photoPetTags: MomentPetTag[];
    moment: PetMoment;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PetMoment | null>(null);
  const [viewMode, setViewMode] = useState<"date" | "album">(() => {
    if (typeof window === "undefined") return "date";
    try {
      return window.localStorage.getItem("wangka-album-view") === "album" ? "album" : "date";
    } catch {
      return "date";
    }
  });
  const [albumColumns, setAlbumColumns] = useState<1 | 2 | 3 | 4>(() => {
    if (typeof window === "undefined") return 3;
    try {
      const stored = Number(window.localStorage.getItem("wangka-album-columns"));
      return stored === 1 || stored === 2 || stored === 3 || stored === 4 ? stored : 3;
    } catch {
      return 3;
    }
  });
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [columnsMenuOpen, setColumnsMenuOpen] = useState(false);
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [tagMoment, setTagMoment] = useState<PetMoment | null>(null);
  const [draftTagSheetOpen, setDraftTagSheetOpen] = useState(false);

  const saveAlbumView = trpc.wangka.pets.preferences.setAlbumView.useMutation({
    onError: () => toast.error("显示方式已保存在本机，账号同步失败"),
  });
  const saveAlbumColumns = trpc.wangka.pets.preferences.setAlbumColumns.useMutation({
    onError: () => toast.error("每行张数已保存在本机，账号同步失败"),
  });

  useEffect(() => {
    if (!albumViewPreference.data || albumViewTouchedRef.current) return;
    const saved = albumViewPreference.data.albumView === "album" ? "album" : "date";
    setViewMode((current) => (current === saved ? current : saved));
    try {
      window.localStorage.setItem("wangka-album-view", saved);
    } catch {
      // 忽略隐私模式下的存储限制。
    }
  }, [albumViewPreference.data]);

  useEffect(() => {
    if (!albumViewPreference.data || albumColumnsTouchedRef.current) return;
    const saved = albumViewPreference.data.albumColumns;
    setAlbumColumns((current) => (current === saved ? current : saved));
    try {
      window.localStorage.setItem("wangka-album-columns", String(saved));
    } catch {
      // 忽略隐私模式下的存储限制。
    }
  }, [albumViewPreference.data]);

  const chooseViewMode = (mode: "date" | "album") => {
    albumViewTouchedRef.current = true;
    setViewMode(mode);
    setViewMenuOpen(false);
    setColumnsMenuOpen(false);
    try {
      window.localStorage.setItem("wangka-album-view", mode);
    } catch {
      // 忽略隐私模式下的存储限制。
    }
    saveAlbumView.mutate({ view: mode });
  };

  const chooseAlbumColumns = (columns: 1 | 2 | 3 | 4) => {
    albumColumnsTouchedRef.current = true;
    setAlbumColumns(columns);
    setColumnsMenuOpen(false);
    try {
      window.localStorage.setItem("wangka-album-columns", String(columns));
    } catch {
      // 忽略隐私模式下的存储限制。
    }
    saveAlbumColumns.mutate({ columns });
  };

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } })
  );

  const handlePhotoDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setPhotos((items) => {
      const oldIndex = items.findIndex((item) => item.id === active.id);
      const newIndex = items.findIndex((item) => item.id === over.id);
      if (oldIndex < 0 || newIndex < 0) return items;
      return arrayMove(items, oldIndex, newIndex);
    });
  };

  useEffect(() => {
    if (!composerOpen && !activeVideo && !detailMoment) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [composerOpen, activeVideo, detailMoment]);

  const uploadPhoto = trpc.wangka.pets.uploadPhoto.useMutation();

  const resetComposer = () => {
    setEditingMomentId(null);
    setContent("");
    setPhotos([]);
    setDraftTagSheetOpen(false);
    setVideoUrl("");
    setVideoPoster("");
    setVideoDurationSeconds(0);
    setLocation("");
    setHappenedAt(todayText());
  };

  const add = trpc.wangka.pets.moments.add.useMutation({
    onSuccess: () => {
      toast.success("已记下这一刻");
      resetComposer();
      setComposerOpen(false);
      utils.wangka.pets.moments.all.invalidate();
    },
    onError: (error) => toast.error(error.message || "记录失败"),
  });

  const update = trpc.wangka.pets.moments.update.useMutation({
    onSuccess: () => {
      const savedContent = content.trim();
      const savedPhotos = photos.map((photo) => photo.url);
      const savedPhotoPetIds = photos.map((photo) => photo.petIds);
      const savedPetIds = uniquePetIds(savedPhotoPetIds.flat());
      const savedLocation = location.trim();
      if (detailMoment) {
        setDetailMoment({
          ...detailMoment,
          content: savedContent,
          photos: savedPhotos,
          videoUrl,
          videoDurationSeconds,
          happenedAt,
          location: savedLocation,
          petId: savedPetIds[0] || 0,
          petIds: savedPetIds,
          photoPetTags: savedPhotoPetIds.map((ids) => ({ petIds: ids })),
        });
      }
      toast.success("已保存");
      resetComposer();
      setComposerOpen(false);
      utils.wangka.pets.moments.all.invalidate();
    },
    onError: (error) => toast.error(error.message || "保存失败"),
  });

  const remove = trpc.wangka.pets.moments.remove.useMutation({
    onSuccess: (_result, variables) => {
      toast.success("记录已删除");
      setDeleteTarget(null);
      setDetailMoment((current) => (current?.id === variables.id ? null : current));
      utils.wangka.pets.moments.all.setData(undefined, (current) => {
        const rows = (current || []) as PetMoment[];
        return rows.filter((moment) => moment.id !== variables.id);
      });
      utils.wangka.pets.moments.all.invalidate();
    },
    onError: (error) => {
      toast.error(error.message || "删除失败");
      utils.wangka.pets.moments.all.invalidate();
    },
  });

  const deleteMomentNow = (moment: PetMoment) => {
    // 先关详情、从列表移除，删除请求在后台完成；失败时 invalidate 恢复。
    setDeleteTarget(null);
    setDetailMoment((current) => (current?.id === moment.id ? null : current));
    utils.wangka.pets.moments.all.setData(undefined, (current) => {
      const rows = (current || []) as PetMoment[];
      return rows.filter((row) => row.id !== moment.id);
    });
    remove.mutate({ id: moment.id });
  };

  const setPets = trpc.wangka.pets.moments.setPets.useMutation({
    onSuccess: (_data, variables) => {
      const nextPhotoPetIds = variables.photoPetIds || [];
      const nextPetIds = uniquePetIds(nextPhotoPetIds.flat());
      setDetailMoment((current) =>
        current?.id === variables.id
          ? {
              ...current,
              petId: nextPetIds[0] || 0,
              petIds: nextPetIds,
              photoPetTags: nextPhotoPetIds.map((ids) => ({ petIds: ids })),
            }
          : current
      );
      toast.success("照片标签已更新");
      setTagMoment(null);
      utils.wangka.pets.moments.all.invalidate();
    },
    onError: (error) => toast.error(error.message || "标签保存失败"),
  });

  const uploadMomentPhotos = async (files: File[]) => {
    if (videoUploading) return toast.error("视频还在上传，请稍候");
    if (uploading) return;
    const available = 9 - photos.length;
    if (available <= 0) return toast.error("每条记录最多 9 张照片");
    const accepted = files.slice(0, available);
    if (files.length > available) toast.error(`每条记录最多 9 张照片，已添加 ${available} 张`);
    if (!accepted.length) return;
    const stamp = Date.now();
    const drafts: DraftPhoto[] = accepted.map((file, index) => ({
      id: `${stamp}-${index}-${Math.random().toString(36).slice(2, 8)}`,
      url: URL.createObjectURL(file),
      petIds: activePetId ? [activePetId] : [],
    }));
    const fileById = new Map(drafts.map((draft, index) => [draft.id, accepted[index]]));
    setUploading(true);
    setPhotos((current) => [...current, ...drafts].slice(0, 9));
    setVideoUrl("");
    setVideoPoster("");
    setVideoDurationSeconds(0);
    let failed = 0;
    let uploaded = 0;
    let firstError = "";
    const prepared: { draft: DraftPhoto; imageData: string; file: File }[] = [];
    try {
      // 先逐张压缩：手机上同时处理多张大图容易触发内存上限。缩略图先全部展示。
      for (const draft of drafts) {
        const file = fileById.get(draft.id);
        if (!file) {
          failed += 1;
          firstError = firstError || "照片读取失败";
          setPhotos((current) => current.filter((item) => item.id !== draft.id));
          URL.revokeObjectURL(draft.url);
          continue;
        }
        let imageData = "";
        try {
          imageData = await compressPetImage(file, 1280, 0.84);
        } catch (error: any) {
          // iPhone 原图常为 HEIC，浏览器无法用 canvas 解码；不在这里判失败，
          // 稍后把原文件交给服务端 sharp 转码上传。
          console.warn("[旺咔相册] 本地压缩失败，改由服务端处理原图", { type: file.type, size: file.size }, error);
        }
        prepared.push({ draft, imageData, file });
      }
      // 压缩完成后再上传，两张并发：避免 9 张 base64 合并成一个过大的 tRPC 请求。
      const queue = [...prepared];
      const uploadWithRetry = async <T,>(task: () => Promise<T>): Promise<T> => {
        try {
          return await task();
        } catch (firstError) {
          console.warn("[旺咔相册] 上传中断，1.2 秒后重试", firstError);
          await new Promise((resolve) => setTimeout(resolve, 1200));
          return task();
        }
      };
      const uploadOriginalFile = async (file: File) => {
        const form = new FormData();
        form.append("photo", file);
        form.append("purpose", "moment");
        const response = await fetch(new URL("/api/wangka/upload-photo", window.location.origin), {
          method: "POST",
          credentials: "include",
          headers: { "x-d07-csrf": await getD07Csrf() },
          body: form,
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data?.url) throw new Error(data?.error || "照片上传失败");
        return data.url as string;
      };
      const worker = async () => {
        while (queue.length) {
          const item = queue.shift();
          if (!item) continue;
          try {
            let url = "";
            if (item.imageData) {
              try {
                const result = await uploadWithRetry(() => uploadPhoto.mutateAsync({ imageData: item.imageData, purpose: "moment" }));
                url = result.url;
              } catch (mutationError) {
                // 正式服发布重启、网关中断或旧版本缺少接口时，原图通道兜底。
                console.warn("[旺咔相册] 压缩图上传失败，改用原图通道", mutationError);
              }
            }
            if (!url) url = await uploadWithRetry(() => uploadOriginalFile(item.file));
            setPhotos((current) => current.map((photo) => (photo.id === item.draft.id ? { ...photo, url } : photo)));
            uploaded += 1;
            setTimeout(() => URL.revokeObjectURL(item.draft.url), 1000);
          } catch (error: any) {
            failed += 1;
            firstError = firstError || error?.message || "照片上传失败";
            console.error("[旺咔相册] 照片上传失败", error);
            setPhotos((current) => current.filter((photo) => photo.id !== item.draft.id));
            URL.revokeObjectURL(item.draft.url);
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(2, prepared.length) }, worker));
    } finally {
      setUploading(false);
      if (failed) toast.error(failed === 1 ? firstError : `${failed} 张照片上传失败，请重试`);
      if (uploaded > 0) setDraftTagSheetOpen(true);
    }
  };

  const uploadVideoFile = async (file: File) => {
    if (videoUploading || uploading) return toast.error("上一段内容还在上传，请稍候");
    if (!file.type.startsWith("video/")) {
      toast.error("请选择视频文件");
      return;
    }
    if (file.size > 200 * 1024 * 1024) {
      toast.error("视频不能超过 200MB");
      return;
    }
    setVideoUploading(true);
    let preview = "";
    try {
      const [duration, poster] = await Promise.all([
        readVideoDuration(file),
        createVideoPoster(file).catch(() => ""),
      ]);
      if (!duration) throw new Error("无法读取视频时长，请换一个视频");
      if (duration > 300.5) {
        toast.error("视频最长 5 分钟");
        return;
      }
      preview = URL.createObjectURL(file);
      setPhotos([]);
      setVideoUrl(preview);
      setVideoPoster(poster);
      setVideoDurationSeconds(Math.round(duration));
      const form = new FormData();
      form.append("video", file);
      form.append("durationSeconds", String(duration));
      const response = await fetch(new URL("/api/wangka/upload-video", window.location.origin), {
        method: "POST",
        credentials: "include",
        headers: { "x-d07-csrf": await getD07Csrf() },
        body: form,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "视频上传失败");
      setVideoUrl(data.url);
      setVideoDurationSeconds(Number(data.durationSeconds) || Math.round(duration));
      setTimeout(() => URL.revokeObjectURL(preview), 1000);
      toast.success("视频已添加");
    } catch (error: any) {
      if (preview) {
        setVideoUrl("");
        setVideoPoster("");
        setVideoDurationSeconds(0);
        URL.revokeObjectURL(preview);
      }
      toast.error(error?.message || "视频上传失败");
    } finally {
      setVideoUploading(false);
    }
  };

  const handleMomentFiles = (files: File[]) => {
    if (!files.length) return;
    setComposerOpen(true);
    const video = files.find((file) => file.type.startsWith("video/"));
    if (video) {
      if (files.length > 1) toast.error("视频一次只能选一个，照片可以一次多选");
      void uploadVideoFile(video);
      return;
    }
    const images = files.filter((file) => file.type.startsWith("image/"));
    if (images.length) {
      void uploadMomentPhotos(images);
      return;
    }
    toast.error("请选择照片或视频");
  };

  const submit = () => {
    if (!content.trim() && photos.length === 0 && !videoUrl) return toast.error("写点什么或放张照片、视频吧");
    const payload = {
      content: content.trim(),
      photos: photos.map((photo) => photo.url),
      photoPetIds: photos.map((photo) => photo.petIds),
      videoUrl,
      videoDurationSeconds,
      happenedAt,
      location: location.trim(),
    };
    if (editingMomentId) {
      update.mutate({ id: editingMomentId, ...payload });
    } else {
      add.mutate(payload);
    }
  };

  const startEdit = (moment: PetMoment) => {
    setEditingMomentId(moment.id);
    setContent(moment.content);
    const tags = momentPhotoTags(moment);
    setPhotos(moment.photos.map((url, index) => ({
      id: `saved-${moment.id}-${index}`,
      url,
      petIds: tags[index]?.petIds || [],
    })));
    setVideoUrl(moment.videoUrl);
    setVideoPoster("");
    setVideoDurationSeconds(moment.videoDurationSeconds);
    setLocation(moment.location);
    setHappenedAt(moment.happenedAt || todayText());
    setComposerOpen(true);
  };

  const closeComposer = () => {
    if (uploading || videoUploading || add.isPending || update.isPending) return;
    resetComposer();
    setComposerOpen(false);
  };

  const composerSaving = add.isPending || update.isPending;

  const openTagSheet = (moment: PetMoment) => {
    setTagMoment(moment);
  };

  const saveMomentTags = (photoPetIds: number[][]) => {
    if (!tagMoment) return;
    setPets.mutate({ id: tagMoment.id, photoPetIds });
  };

  const filter: MomentFilter = activePetId;
  const allMoments = (moments.data || []) as PetMoment[];
  const list = allMoments.filter((moment) => momentMatches(moment, filter));
  const albumPhotos: string[] = [];
  const albumPhotoTags: MomentPetTag[] = [];
  let albumPhotoIndex = 0;
  const albumItems: AlbumItem[] = [];
  for (const moment of list) {
    if (moment.videoUrl) {
      albumItems.push({
        key: `video-${moment.id}`,
        kind: "video",
        url: moment.videoUrl,
        moment,
        photoIndex: -1,
        momentPhotoIndex: -1,
      });
    }
    moment.photos.forEach((url, index) => {
      const tag = momentPhotoTags(moment)[index] || { petIds: [] };
      if (filter !== "all" && !tag.petIds.includes(filter)) return;
      albumPhotos.push(url);
      albumPhotoTags.push(tag);
      albumItems.push({
        key: `photo-${moment.id}-${index}`,
        kind: "photo",
        url,
        moment,
        photoIndex: albumPhotoIndex++,
        momentPhotoIndex: index,
      });
    });
  }
  const albumPhotoKey = albumItems
    .filter((item) => item.kind === "photo")
    .map((item) => item.url)
    .join("|");

  useEffect(() => {
    if (viewMode !== "album") return;
    albumItems
      .filter((item) => item.kind === "photo")
      .slice(0, 3)
      .forEach((item) => prefetchSharePhoto(item.url));
  }, [albumPhotoKey, viewMode]);

  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const hasToday = list.some((moment) => String(moment.happenedAt || "").slice(0, 10) === todayKey);
  const groups: { year: string; items: PetMoment[] }[] = [];
  for (const moment of list) {
    const year = momentYearText(moment.happenedAt);
    const last = groups[groups.length - 1];
    if (last?.year === year) last.items.push(moment);
    else groups.push({ year, items: [moment] });
  }

  return (
    <div id="pet-moments" className="scroll-mt-4">
      <div>
        <div className="flex items-center gap-2">
          <div className="relative z-40">
            <button
              type="button"
              onClick={() => {
                setColumnsMenuOpen(false);
                setViewMenuOpen((open) => !open);
              }}
              className="flex items-center gap-1.5"
              aria-label="切换相册显示方式"
              aria-haspopup="menu"
              aria-expanded={viewMenuOpen}
            >
              <h3 className="text-[17px] font-bold" style={{ color: WK.ink }}>旺咔相册</h3>
              <ChevronDown
                size={14}
                style={{ color: WK.muted }}
                className={`transition-transform duration-150 ${viewMenuOpen ? "rotate-180" : ""}`}
              />
            </button>
          {viewMenuOpen ? (
            <>
              <button
                type="button"
                onClick={() => setViewMenuOpen(false)}
                className="fixed inset-0 z-30 cursor-default"
                aria-label="关闭相册显示方式菜单"
              />
              <div
                role="menu"
                className="absolute left-0 top-8 z-40 w-[136px] overflow-hidden rounded-[12px] bg-white p-1 shadow-xl"
                style={{ boxShadow: "0 12px 36px rgba(70,35,50,0.16)" }}
              >
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={viewMode === "date"}
                  onClick={() => chooseViewMode("date")}
                  className="flex w-full items-center gap-2 rounded-[9px] px-2.5 py-2.5 text-left text-[13px] font-medium active:bg-[#FBF6F8]"
                  style={{ color: WK.text }}
                >
                  <CalendarDays size={15} style={{ color: viewMode === "date" ? WK.primary : WK.muted }} />
                  <span className="flex-1">按日期</span>
                  {viewMode === "date" ? <Check size={14} style={{ color: WK.primary }} /> : null}
                </button>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={viewMode === "album"}
                  onClick={() => chooseViewMode("album")}
                  className="flex w-full items-center gap-2 rounded-[9px] px-2.5 py-2.5 text-left text-[13px] font-medium active:bg-[#FBF6F8]"
                  style={{ color: WK.text }}
                >
                  <LayoutGrid size={15} style={{ color: viewMode === "album" ? WK.primary : WK.muted }} />
                  <span className="flex-1">按相册</span>
                  {viewMode === "album" ? <Check size={14} style={{ color: WK.primary }} /> : null}
                </button>
              </div>
            </>
          ) : null}
          </div>
          {viewMode === "album" ? (
            <button
              type="button"
              onClick={() => {
                setViewMenuOpen(false);
                setColumnsMenuOpen(false);
                momentMediaRef.current?.click();
              }}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full"
              style={{ background: WK.primarySoft, color: WK.primary }}
              aria-label="发表相册"
              title="发表相册"
            >
              <Plus size={16} strokeWidth={1.7} />
            </button>
          ) : null}
          {viewMode === "album" ? (
            <div className="relative z-40">
              <button
                type="button"
                onClick={() => {
                  setViewMenuOpen(false);
                  setColumnsMenuOpen((open) => !open);
                }}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full"
                style={{ background: WK.primarySoft, color: WK.primary }}
                aria-label={`选择每行照片张数，当前 ${albumColumns} 张`}
                aria-haspopup="menu"
                aria-expanded={columnsMenuOpen}
              >
                <span
                  className="grid h-4 w-4 gap-[1px] rounded-[2px] border p-[1.5px]"
                  style={{
                    gridTemplateColumns: `repeat(${albumColumns}, minmax(0, 1fr))`,
                    borderColor: WK.primary,
                  }}
                  aria-hidden="true"
                >
                  {Array.from({ length: albumColumns * (albumColumns === 1 ? 3 : 2) }).map((_, index) => (
                    <span
                      key={index}
                      className="rounded-[0.5px]"
                      style={{ background: WK.primary }}
                    />
                  ))}
                </span>
              </button>
              {columnsMenuOpen ? (
                <>
                  <button
                    type="button"
                    onClick={() => setColumnsMenuOpen(false)}
                    className="fixed inset-0 z-30 cursor-default"
                    aria-label="关闭每行张数菜单"
                  />
                  <div
                    role="menu"
                    className="absolute left-0 top-9 z-40 w-[132px] overflow-hidden rounded-[12px] bg-white p-1 shadow-xl"
                    style={{ boxShadow: "0 12px 36px rgba(70,35,50,0.16)" }}
                  >
                    {([1, 2, 3, 4] as const).map((columns) => (
                      <button
                        key={columns}
                        type="button"
                        role="menuitemradio"
                        aria-checked={albumColumns === columns}
                        onClick={() => chooseAlbumColumns(columns)}
                        className="flex w-full items-center gap-2 rounded-[9px] px-2.5 py-2.5 text-left text-[13px] font-medium active:bg-[#FBF6F8]"
                        style={{ color: WK.text }}
                      >
                        <span className="flex-1">一行{["", "一", "两", "三", "四"][columns]}张</span>
                        {albumColumns === columns ? <Check size={14} style={{ color: WK.primary }} /> : null}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {viewMode === "date" ? (
        <div className="mt-4 flex items-center gap-3">
          <div className="w-[64px] shrink-0">
            {hasToday || list.length === 0 ? (
              <span className="text-[22px] font-bold" style={{ color: WK.ink }}>今天</span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => momentMediaRef.current?.click()}
            className="grid aspect-square shrink-0 place-items-center rounded-[3px]"
            style={{ width: "calc(clamp(128px, 40vw, 158px) / 2)", background: WK.primarySoft, color: WK.primary }}
            aria-label="发表相册"
            title="发表相册"
          >
            <Plus size={20} strokeWidth={1.4} />
          </button>
        </div>
      ) : null}

      {viewMode === "album" ? (
        <div className="mt-4">
          {moments.isLoading ? (
            <Loading text="正在读取相册…" />
          ) : albumItems.length ? (
            <div
              className="grid gap-[2px]"
              style={{ gridTemplateColumns: `repeat(${albumColumns}, minmax(0, 1fr))` }}
            >
              {albumItems.map((item) => (
                item.kind === "video" ? (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setActiveVideo(item.url)}
                    className="relative aspect-square overflow-hidden bg-black"
                    aria-label="播放视频"
                  >
                    <video
                      src={item.url}
                      muted
                      playsInline
                      preload="metadata"
                      onLoadedMetadata={(event) => {
                        const video = event.currentTarget;
                        if (video.duration > 0.2) video.currentTime = 0.1;
                      }}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute inset-0 grid place-items-center bg-black/10">
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-black/45 text-white">
                        <Play size={13} fill="currentColor" />
                      </span>
                    </span>
                    {item.moment.videoDurationSeconds > 0 ? (
                      <span className="absolute bottom-1 right-1 rounded bg-black/55 px-1 py-0.5 text-[8px] font-medium text-white">
                        {formatDuration(item.moment.videoDurationSeconds)}
                      </span>
                    ) : null}
                  </button>
                ) : (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setPhotoViewer({
                      photos: albumPhotos,
                      index: item.photoIndex,
                      photoPetTags: albumPhotoTags,
                      moment: item.moment,
                    })}
                    className="relative aspect-square overflow-hidden bg-[#F4F1F2]"
                    aria-label="查看照片"
                  >
                    <img
                      src={item.url}
                      alt=""
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                    <PhotoPetBadge
                      names={petNamesForIds(
                        pets,
                        momentPhotoTags(item.moment)[item.momentPhotoIndex]?.petIds || []
                      )}
                      compact
                    />
                  </button>
                )
              ))}
            </div>
          ) : (
            <div className="px-4 py-8 text-center text-[11px]" style={{ color: WK.muted }}>
              {allMoments.length ? "这只宠物还没有照片。" : "还没有照片，点右上角加号发表。"}
            </div>
          )}
        </div>
      ) : (
      <div className="mt-4">
        {moments.isLoading ? (
          <Loading text="正在读取相册…" />
        ) : list.length === 0 ? (
          <div className="px-4 py-8 text-center text-[11px]" style={{ color: WK.muted }}>
            {allMoments.length ? "这只宠物还没有相册记录。" : "还没有相册记录，点上面的加号发表第一条。"}
          </div>
        ) : (
          groups.map((group) => (
            <section key={group.year} className="mt-7 first:mt-0">
              <div className="flex items-baseline gap-2">
                <h4 className="text-[20px] font-bold" style={{ color: WK.ink }}>
                  {group.year === "未写日期" ? group.year : `${group.year}年`}
                </h4>
              </div>
              <div className="mt-2">
                {group.items.map((moment) => {
                  const visiblePhotos = momentVisiblePhotos(moment, filter);
                  return (
                    <div
                      key={moment.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setDetailMoment(moment)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setDetailMoment(moment);
                        }
                      }}
                      className="flex cursor-pointer gap-3 rounded-[10px] py-4 outline-none active:bg-black/[0.02] focus-visible:bg-black/[0.03]"
                      aria-label="查看这条相册记录"
                    >
                      <div className="w-[64px] shrink-0 pt-0.5">
                        <div className="flex items-baseline gap-1">
                          <span className="text-[24px] font-bold leading-none" style={{ color: WK.ink }}>{momentDayText(moment.happenedAt)}</span>
                          <span className="shrink-0 whitespace-nowrap text-[11px] font-semibold" style={{ color: WK.muted }}>{momentMonthText(moment.happenedAt)}</span>
                        </div>
                        {moment.location ? (
                          <div className="mt-1.5 text-[10px] leading-[1.4]" style={{ color: WK.muted }}>
                            <span className="line-clamp-3">{moment.location}</span>
                          </div>
                        ) : null}
                      </div>
                      {moment.videoUrl ? (
                        <button
                          type="button"
                          onClick={() => setActiveVideo(moment.videoUrl)}
                          className="relative aspect-square shrink-0 overflow-hidden rounded-[2px] bg-black"
                          style={{ width: "clamp(88px, 28vw, 108px)" }}
                          aria-label="播放视频"
                        >
                          <video
                            src={moment.videoUrl}
                            muted
                            playsInline
                            preload="metadata"
                            onLoadedMetadata={(event) => {
                              const video = event.currentTarget;
                              if (video.duration > 0.2) video.currentTime = 0.1;
                            }}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-0 grid place-items-center bg-black/10">
                            <span className="grid h-7 w-7 place-items-center rounded-full bg-black/45 text-white">
                              <Play size={13} fill="currentColor" />
                            </span>
                          </span>
                          {moment.videoDurationSeconds > 0 ? (
                            <span className="absolute bottom-1 right-1 rounded bg-black/55 px-1 py-0.5 text-[8px] font-medium text-white">
                              {formatDuration(moment.videoDurationSeconds)}
                            </span>
                          ) : null}
                        </button>
                      ) : visiblePhotos.length ? (
                        <MomentPhotoCollage
                          photos={visiblePhotos.map((photo) => photo.url)}
                          photoPetTags={visiblePhotos.map((photo) => photo.tag)}
                          pets={pets}
                          altPrefix={moment.petName || "它"}
                        />
                      ) : null}
                      <div className="min-w-0 flex-1">
                        {moment.content ? (
                          <p className="whitespace-pre-wrap text-[15px] leading-[1.6]" style={{ color: WK.text }}>{moment.content}</p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>
      )}
      <input
        ref={momentMediaRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(event) => {
          handleMomentFiles(Array.from(event.target.files || []));
          event.currentTarget.value = "";
        }}
      />

      {composerOpen && typeof document !== "undefined" ? createPortal(
        <div className="fixed inset-0 z-[95] overflow-hidden" style={{ background: WK.paper }}>
          <div className="mx-auto flex h-full w-full max-w-md flex-col">
            <header
              className="flex shrink-0 items-center justify-between px-4 pb-2"
              style={{ paddingTop: "calc(env(safe-area-inset-top) + 10px)" }}
            >
              <button
                type="button"
                onClick={closeComposer}
                className="py-1 text-[15px] font-medium disabled:opacity-40"
                style={{ color: WK.text }}
                disabled={composerSaving || uploading || videoUploading}
              >
                取消
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={composerSaving || uploading || videoUploading || (!content.trim() && photos.length === 0 && !videoUrl)}
                className="rounded-[6px] px-4 py-1.5 text-[14px] font-semibold text-white disabled:opacity-40"
                style={{ background: WK.primary }}
              >
                {update.isPending ? "保存中…" : add.isPending ? "发表中…" : editingMomentId ? "保存" : "发表"}
              </button>
            </header>

            <div className="flex-1 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+28px)]">
              <textarea
                autoFocus
                value={content}
                onChange={(event) => setContent(event.target.value)}
                placeholder="这一刻的记录…"
                rows={5}
                maxLength={1000}
                className="mt-3 w-full resize-none border-0 bg-transparent p-0 text-[16px] outline-none placeholder:text-[#B4969E]"
                style={{ color: WK.text, lineHeight: 1.65 }}
              />

              {videoUrl ? (
                <div className="mt-4 flex items-start gap-3">
                  <div className="relative h-[88px] w-[88px] shrink-0 overflow-hidden rounded-[3px] bg-black">
                    {videoPoster ? (
                      <img src={videoPoster} alt="视频封面" className="h-full w-full object-cover" />
                    ) : (
                      <video
                        src={videoUrl}
                        muted
                        playsInline
                        preload="metadata"
                        onLoadedMetadata={(event) => {
                          const video = event.currentTarget;
                          if (video.duration > 0.2) video.currentTime = 0.1;
                        }}
                        className="h-full w-full object-cover"
                      />
                    )}
                    {videoUploading ? (
                      <span className="absolute inset-0 grid place-items-center bg-black/35 text-white">
                        <Loader2 size={22} className="animate-spin" />
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        setVideoUrl("");
                        setVideoPoster("");
                        setVideoDurationSeconds(0);
                      }}
                      disabled={videoUploading}
                      className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/55 text-white disabled:opacity-40"
                      aria-label="删除视频"
                    >
                      <X size={11} />
                    </button>
                    <span className="absolute bottom-1 left-1 rounded bg-black/55 px-1 py-0.5 text-[8px] font-medium text-white">
                      {formatDuration(videoDurationSeconds)}
                    </span>
                  </div>
                  <div className="pt-1 text-[11px] leading-relaxed" style={{ color: WK.muted }}>
                    视频已添加
                    <span className="mt-0.5 block text-[9px]" style={{ color: WK.subtle }}>发布后可点开播放</span>
                  </div>
                </div>
              ) : (
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handlePhotoDragEnd}>
                  <SortableContext items={photos.map((photo) => photo.id)} strategy={rectSortingStrategy}>
                    <div className="mt-4 grid grid-cols-3 gap-1.5">
                      {photos.map((photo, index) => (
                        <SortableDraftPhoto
                          key={photo.id}
                          photo={photo}
                          index={index}
                          uploading={uploading}
                          pets={pets}
                          onTag={() => setDraftTagSheetOpen(true)}
                          onRemove={() => setPhotos((current) => current.filter((item) => item.id !== photo.id))}
                        />
                      ))}
                      {photos.length < 9 ? (
                        <button
                          type="button"
                          onClick={() => momentMediaRef.current?.click()}
                          disabled={uploading || videoUploading}
                          className="grid aspect-square place-items-center rounded-[3px] disabled:opacity-60"
                          style={{ background: "#F4F1F2", color: "#B4969E" }}
                          aria-label="添加照片或视频"
                        >
                          <Plus size={30} strokeWidth={1.4} />
                        </button>
                      ) : null}
                    </div>
                  </SortableContext>
                </DndContext>
              )}
              <p className="mt-2 text-[9px] leading-relaxed" style={{ color: WK.subtle }}>
                {uploading
                  ? `正在上传照片 ${photos.filter((photo) => !photo.url.startsWith("blob:")).length}/${photos.length}…`
                  : "点照片右下角的标签，可给这张照片选一只或多只狗狗；照片最多 9 张，长按拖动可调整顺序。"}
              </p>
              {photos.length ? (
                <button
                  type="button"
                  onClick={() => setDraftTagSheetOpen(true)}
                  className="mt-2 flex w-full items-center justify-between gap-2 rounded-[10px] px-3 py-2 text-left"
                  style={{ background: WK.primarySoft, color: WK.primaryDark }}
                >
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                    <Tags size={13} />
                    给照片打标签
                  </span>
                  <span className="text-[10px] font-medium" style={{ color: WK.primary }}>
                    {photos.filter((photo) => photo.petIds.length).length}/{photos.length} 张已标记
                  </span>
                </button>
              ) : null}

              <div className="mt-4 border-t" style={{ borderColor: WK.line }}>
                <div className="flex h-[52px] items-center gap-2.5 border-b" style={{ borderColor: WK.line }}>
                  <MapPin size={20} strokeWidth={1.6} style={{ color: WK.text }} className="shrink-0" />
                  <button
                    type="button"
                    onClick={() => setLocationPickerOpen(true)}
                    className="min-w-0 flex-1 truncate text-left text-[14px]"
                    style={{ color: location ? WK.text : "#B4969E" }}
                  >
                    {location || "所在位置"}
                  </button>
                  <ChevronRight size={17} style={{ color: WK.subtle }} className="shrink-0" />
                </div>
                <div className="flex h-[52px] items-center gap-2.5">
                  <CalendarDays size={20} strokeWidth={1.6} style={{ color: WK.text }} className="shrink-0" />
                  <span className="shrink-0 text-[14px]" style={{ color: WK.text }}>日期</span>
                  <input
                    type="date"
                    value={happenedAt}
                    onChange={(event) => setHappenedAt(event.target.value)}
                    className="min-w-0 flex-1 border-0 bg-transparent text-right text-[13px] outline-none"
                    style={{ color: WK.muted }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      ) : null}

      {activeVideo && typeof document !== "undefined" ? createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-4"
          onClick={() => setActiveVideo(null)}
        >
          <button
            type="button"
            onClick={() => setActiveVideo(null)}
            className="absolute right-4 grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white"
            style={{ top: "calc(env(safe-area-inset-top) + 16px)" }}
            aria-label="关闭视频"
          >
            <X size={18} />
          </button>
          <video
            src={activeVideo}
            controls
            autoPlay
            playsInline
            className="max-h-[82vh] w-full max-w-[430px] rounded-[8px] bg-black"
            onClick={(event) => event.stopPropagation()}
          />
        </div>,
        document.body
      ) : null}

      {detailMoment ? (
        <MomentDetailOverlay
          moment={detailMoment}
          pets={pets}
          onClose={() => setDetailMoment(null)}
          onEdit={() => startEdit(detailMoment)}
          onDelete={() => setDeleteTarget(detailMoment)}
          onTag={() => openTagSheet(detailMoment)}
          onPhotoOpen={(index) => setPhotoViewer({
            photos: detailMoment.photos,
            index,
            photoPetTags: momentPhotoTags(detailMoment),
            moment: detailMoment,
          })}
        />
      ) : null}

      {photoViewer ? (
        <MomentPhotoViewer
          photos={photoViewer.photos}
          photoPetTags={photoViewer.photoPetTags}
          pets={pets}
          index={photoViewer.index}
          onClose={() => setPhotoViewer(null)}
          onEditTags={() => {
            const moment = photoViewer.moment;
            setPhotoViewer(null);
            setTagMoment(moment);
          }}
        />
      ) : null}

      {deleteTarget && typeof document !== "undefined" ? createPortal(
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/45 px-6"
          onClick={() => {
            if (!remove.isPending) setDeleteTarget(null);
          }}
        >
          <div
            className="w-full max-w-[320px] rounded-[18px] bg-white p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="text-[16px] font-bold" style={{ color: WK.ink }}>删除这条记录？</div>
            <p className="mt-1.5 text-[12px] leading-relaxed" style={{ color: WK.muted }}>
              照片和视频也会一起删除，删除后不能恢复。
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={remove.isPending}
                className="h-10 rounded-[9px] text-[13px] font-semibold disabled:opacity-40"
                style={{ background: "#F4F1F2", color: WK.text }}
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => deleteMomentNow(deleteTarget)}
                disabled={remove.isPending}
                className="h-10 rounded-[9px] text-[13px] font-semibold text-white disabled:opacity-40"
                style={{ background: WK.danger }}
              >
                {remove.isPending ? "删除中…" : "删除"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      ) : null}

      {draftTagSheetOpen && photos.length ? (
        <PhotoTagSheet
          photos={photos.map((photo) => photo.url)}
          pets={pets}
          initialPhotoPetIds={photos.map((photo) => photo.petIds)}
          activePetId={activePetId}
          title="给照片打标签"
          onClose={() => setDraftTagSheetOpen(false)}
          onSave={(photoPetIds) => {
            setPhotos((current) =>
              current.map((photo, index) => ({ ...photo, petIds: photoPetIds[index] || [] }))
            );
            setDraftTagSheetOpen(false);
          }}
        />
      ) : null}

      {tagMoment ? (
        <PhotoTagSheet
          photos={tagMoment.photos}
          pets={pets}
          initialPhotoPetIds={momentPhotoTags(tagMoment).map((tag) => tag.petIds)}
          activePetId={activePetId}
          title="修改照片标签"
          saving={setPets.isPending}
          onClose={() => {
            if (!setPets.isPending) setTagMoment(null);
          }}
          onSave={saveMomentTags}
        />
      ) : null}
      <WangkaLocationPicker
        open={locationPickerOpen}
        value={location}
        onClose={() => setLocationPickerOpen(false)}
        onSelect={setLocation}
      />
    </div>
  );
}
