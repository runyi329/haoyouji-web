import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { CalendarDays, Camera, Check, Download, PawPrint, PencilLine, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { BottomNav, Button, EmptyState, Field, Loading, PageShell, TopBar, inputStyle } from "./WangkaUi";
import { WangkaPhotoCropper } from "./WangkaPhotoCropper";
import {
  GENDER_LABEL,
  petAgeFromBirthYear,
  SPECIES_LABEL,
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
  weightRange: string;
  coatColor: string;
  sterilized: boolean;
  sterilizedDate: string;
  hadOffspring: boolean;
  offspringDate: string;
  offspringYears: string;
  offspringCount: string;
  medicalHistory: string;
  vaccineDate: string;
  dewormDate: string;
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
  weightRange: "",
  coatColor: "",
  sterilized: false,
  sterilizedDate: "",
  hadOffspring: false,
  offspringDate: "",
  offspringYears: "",
  offspringCount: "",
  medicalHistory: "",
  vaccineDate: "",
  dewormDate: "",
  photos: [],
  notes: "",
};

function formatDate(value: string) {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  return `${year}.${month}.${day}`;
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
  const petCount = (pets.data || []).length;

  return (
    <PageShell className="pb-[86px]">
      <TopBar
        title={`档案${petCount ? ` · ${petCount}` : ""}`}
        back={() => navigate(wkPath())}
        right={
          <button
            type="button"
            onClick={() => navigate(wkPath("/pets/new"))}
            className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-[12px] font-bold text-white"
            style={{ background: WK.primary }}
          >
            <Plus size={14} /> 添加档案
          </button>
        }
      />
      <main className="px-4 pt-3">
        {pets.isLoading ? (
          <Loading text="正在读取档案…" />
        ) : (pets.data || []).length === 0 ? (
          <EmptyState
            title="还没有档案"
            description="给家里的每只猫咪或狗狗单独建档。名字、品种、出生年份等都可以先空着，之后再慢慢补充。"
            action={<Button onClick={() => navigate(wkPath("/pets/new"))}>添加第一份档案</Button>}
          />
        ) : (
          <div className="space-y-2.5">
            {(pets.data || []).map((pet) => (
              <button
                key={pet.id}
                type="button"
                onClick={() => navigate(wkPath(`/pets/${pet.id}`))}
                className="flex w-full items-stretch gap-3 overflow-hidden rounded-[22px] p-2.5 text-left active:scale-[0.99]"
                style={{ background: WK.paper }}
              >
                <div className="h-[92px] w-[92px] shrink-0 overflow-hidden rounded-[16px]" style={{ background: WK.primarySoft }}>
                  {pet.avatarUrl || pet.photos[0] ? (
                    <img src={pet.avatarUrl || pet.photos[0]} alt={pet.name || "宠物照片"} className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center" style={{ color: WK.primary }}>
                      <PawPrint size={34} strokeWidth={1.6} />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 py-0.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="truncate text-[16px] font-bold" style={{ color: WK.ink }}>{pet.name || "未命名"}</span>
                    <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium" style={{ background: WK.primarySoft, color: WK.primaryDark }}>
                      {SPECIES_LABEL[pet.species] || "其他"}
                    </span>
                  </div>
                  <div className="mt-1.5 line-clamp-2 text-[11px] leading-5" style={{ color: WK.muted }}>
                    {[
                      pet.breed,
                      pet.gender ? GENDER_LABEL[pet.gender] : "",
                      petAgeFromBirthYear(pet.birthday),
                      pet.weightRange,
                      pet.coatColor,
                      pet.birthplace ? `出生地 ${pet.birthplace}` : "",
                      pet.sterilized ? "已绝育" : "",
                      pet.hadOffspring ? "生过仔" : "",
                    ].filter(Boolean).join(" · ") || "资料待补充"}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </main>
      <BottomNav active="pets" />
    </PageShell>
  );
}

function InfoRow({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <div
      className="flex items-start justify-between gap-4 py-2.5"
      style={last ? undefined : { borderBottom: `1px solid ${WK.line}` }}
    >
      <span className="shrink-0 text-[11px]" style={{ color: WK.muted }}>{label}</span>
      <span className="max-w-[64%] break-words text-right text-[12px] font-medium" style={{ color: value ? WK.text : WK.subtle }}>
        {value || "未填写"}
      </span>
    </div>
  );
}

export function WangkaPetDetailPage({ petId }: { petId: number }) {
  const [, navigate] = useLocation();
  const pets = trpc.wangka.pets.list.useQuery(undefined, { retry: 1 });
  const pet = (pets.data || []).find((item) => item.id === petId);

  if (pets.isLoading) {
    return (
      <PageShell className="pb-10">
        <TopBar title="档案" back={() => navigate(wkPath("/pets"))} />
        <Loading text="正在读取档案…" />
      </PageShell>
    );
  }

  if (!pet) {
    return (
      <PageShell className="pb-10">
        <TopBar title="档案" back={() => navigate(wkPath("/pets"))} />
        <EmptyState
          title="没有找到这份档案"
          description="它可能已经被删除，回档案列表看看吧。"
          action={<Button onClick={() => navigate(wkPath("/pets"))}>返回档案列表</Button>}
        />
      </PageShell>
    );
  }

  const name = pet.name || "未命名";
  const cover = pet.avatarUrl || pet.photos[0] || "";
  const speciesText = SPECIES_LABEL[pet.species] || "其他";
  const chips = [
    pet.gender ? GENDER_LABEL[pet.gender] : "",
    pet.weightRange,
    pet.coatColor,
    pet.birthplace ? `出生地 ${pet.birthplace}` : "",
    pet.sterilized ? "已绝育" : "",
    pet.hadOffspring ? "生过仔" : "",
  ].filter(Boolean);
  const hasHealth = Boolean(pet.vaccineDate || pet.dewormDate || pet.medicalHistory || pet.notes);

  return (
    <PageShell className="pb-10">
      <TopBar
        title={name}
        back={() => navigate(wkPath("/pets"))}
        right={
          <button
            type="button"
            onClick={() => navigate(wkPath(`/pets/${pet.id}/edit`))}
            className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-[12px] font-bold text-white"
            style={{ background: WK.primary }}
          >
            <PencilLine size={13} /> 编辑
          </button>
        }
      />
      <main className="space-y-3 px-4 pt-3">
        <div className="overflow-hidden rounded-[24px]" style={{ background: WK.paper }}>
          <div className="relative aspect-[4/3] w-full overflow-hidden" style={{ background: WK.primarySoft }}>
            {cover ? (
              <img src={cover} alt={name} className="h-full w-full object-cover" />
            ) : (
              <div className="grid h-full w-full place-items-center" style={{ color: WK.primary }}>
                <PawPrint size={54} strokeWidth={1.4} />
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 px-4 pb-3 pt-12" style={{ background: "linear-gradient(180deg, rgba(101,58,73,0) 0%, rgba(101,58,73,0.72) 100%)" }}>
              <div className="text-[22px] font-bold text-white">{name}</div>
              <div className="mt-0.5 text-[11px] text-white/85">
                {[speciesText, pet.breed, petAgeFromBirthYear(pet.birthday)].filter(Boolean).join(" · ")}
              </div>
            </div>
          </div>
          {pet.photos.length > 1 ? (
            <div className="flex gap-2 overflow-x-auto px-4 pt-3">
              {pet.photos.map((photo, index) => (
                <a key={`${photo}-${index}`} href={photo} target="_blank" rel="noreferrer" className="h-16 w-16 shrink-0 overflow-hidden rounded-xl">
                  <img src={photo} alt={`${name} 照片 ${index + 1}`} className="h-full w-full object-cover" loading="lazy" />
                </a>
              ))}
            </div>
          ) : null}
          {chips.length ? (
            <div className="flex flex-wrap gap-1.5 px-4 py-3">
              {chips.map((chip) => (
                <span key={chip} className="rounded-full px-2.5 py-1 text-[10px] font-medium" style={{ background: WK.primarySoft, color: WK.primaryDark }}>
                  {chip}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <div className="rounded-[22px] px-4 py-3" style={{ background: WK.paper }}>
          <div className="mb-1 text-[13px] font-bold" style={{ color: WK.ink }}>档案信息</div>
          <InfoRow label="种类" value={speciesText} />
          <InfoRow label="品种" value={pet.breed} />
          <InfoRow label="性别" value={pet.gender ? GENDER_LABEL[pet.gender] : ""} />
          <InfoRow label="出生年份" value={pet.birthday ? `${birthYearText(pet.birthday)}${petAgeFromBirthYear(pet.birthday) ? `（${petAgeFromBirthYear(pet.birthday)}）` : ""}` : ""} />
          <InfoRow label="体重范围" value={pet.weightRange} />
          <InfoRow label="出生地" value={pet.birthplace} />
          <InfoRow label="毛发颜色" value={pet.coatColor} />
          <InfoRow label="绝育" value={pet.sterilized ? `已绝育${pet.sterilizedDate ? ` · ${formatDate(pet.sterilizedDate)}` : ""}` : "未绝育"} />
          <InfoRow label="生育" value={pet.hadOffspring ? `生过仔${pet.offspringYears ? ` · ${pet.offspringYears}` : ""}${pet.offspringCount ? ` · ${pet.offspringCount} 只` : ""}${!pet.offspringYears && !pet.offspringCount && pet.offspringDate ? ` · ${formatDate(pet.offspringDate)}` : ""}` : "未生过仔"} last />
        </div>

        <div className="rounded-[22px] px-4 py-3" style={{ background: WK.paper }}>
          <div className="mb-1 text-[13px] font-bold" style={{ color: WK.ink }}>健康记录</div>
          {hasHealth ? (
            <>
              <InfoRow label="最近疫苗" value={pet.vaccineDate ? formatDate(pet.vaccineDate) : ""} />
              <InfoRow label="最近驱虫" value={pet.dewormDate ? formatDate(pet.dewormDate) : ""} last={!pet.medicalHistory && !pet.notes} />
              {pet.medicalHistory ? (
                <div className="py-2.5" style={pet.notes ? { borderBottom: `1px solid ${WK.line}` } : undefined}>
                  <div className="text-[11px]" style={{ color: WK.muted }}>疾病史</div>
                  <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed" style={{ color: WK.text }}>{pet.medicalHistory}</p>
                </div>
              ) : null}
              {pet.notes ? (
                <div className="py-2.5">
                  <div className="text-[11px]" style={{ color: WK.muted }}>备注</div>
                  <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed" style={{ color: WK.text }}>{pet.notes}</p>
                </div>
              ) : null}
            </>
          ) : (
            <div className="py-3 text-[11px]" style={{ color: WK.subtle }}>还没有填写疫苗、驱虫、疾病史或备注，点右上角「编辑」补充。</div>
          )}
        </div>

        <PetMomentsSection petId={pet.id} petName={name} />

        <Button kind="quiet" onClick={() => navigate(wkPath(`/pets/${pet.id}/edit`))} className="w-full">
          <PencilLine size={15} /> 编辑档案
        </Button>
      </main>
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
        weightRange: pet.weightRange,
        coatColor: pet.coatColor,
        sterilized: pet.sterilized,
        sterilizedDate: pet.sterilizedDate,
        hadOffspring: pet.hadOffspring,
        offspringDate: pet.offspringDate,
        offspringYears: pet.offspringYears || "",
        offspringCount: pet.offspringCount || "",
        medicalHistory: pet.medicalHistory,
        vaccineDate: pet.vaccineDate,
        dewormDate: pet.dewormDate,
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
    onSuccess: (result) => {
      toast.success("档案已保存");
      utils.wangka.pets.list.invalidate();
      utils.wangka.myContext.invalidate();
      navigate(wkPath(`/pets/${result.id}`));
    },
    onError: (error) => toast.error(error.message || "保存失败"),
  });

  const remove = trpc.wangka.pets.remove.useMutation({
    onSuccess: () => {
      toast.success("档案已删除");
      utils.wangka.pets.list.invalidate();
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

  const submit = () => {
    const birthYear = Number(form.birthYear);
    if (form.birthYear && (!/^\d{4}$/.test(form.birthYear) || birthYear < 1900 || birthYear > new Date().getFullYear())) {
      toast.error("出生年份请填写 1900 到今年的四位数字");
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
      weightKg: null,
      weightRange: form.weightRange,
      coatColor: form.coatColor.trim(),
      sterilized: form.sterilized,
      sterilizedDate: form.sterilized ? form.sterilizedDate : "",
      hadOffspring: form.hadOffspring,
      offspringDate: form.hadOffspring ? form.offspringDate : "",
      offspringYears: form.hadOffspring ? form.offspringYears.trim() : "",
      offspringCount: form.hadOffspring ? form.offspringCount.trim() : "",
      medicalHistory: form.medicalHistory.trim(),
      vaccineDate: form.vaccineDate,
      dewormDate: form.dewormDate,
      avatarUrl: form.photos[0] || "",
      photos: form.photos,
      notes: form.notes.trim(),
    });
  };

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
                  <span className="absolute bottom-1 left-1 rounded-full bg-black/50 px-1.5 py-0.5 text-[8px] text-white">封面</span>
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
          <p className="mt-2 text-[10px]" style={{ color: WK.subtle }}>第一张作为封面，最多 6 张。选好照片后可拖动、缩放裁剪，确认后再上传。</p>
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
                <select style={inputStyle} value={form.gender} onChange={(event) => setForm({ ...form, gender: event.target.value as PetForm["gender"] })}>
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
            <Field label="体重范围">
              <select style={inputStyle} value={form.weightRange} onChange={(event) => setForm({ ...form, weightRange: event.target.value })}>
                <option value="">未填写</option>
                <option value="3kg 以下">3kg 以下</option>
                <option value="3–5kg">3–5kg</option>
                <option value="5–10kg">5–10kg</option>
                <option value="10–20kg">10–20kg</option>
                <option value="20kg 以上">20kg 以上</option>
              </select>
            </Field>
            <Field label="出生地">
              <input style={inputStyle} value={form.birthplace} onChange={(event) => setForm({ ...form, birthplace: event.target.value })} placeholder="例如：上海 / 德国" maxLength={60} />
            </Field>
            <Field label="毛发颜色">
              <input style={inputStyle} value={form.coatColor} onChange={(event) => setForm({ ...form, coatColor: event.target.value })} placeholder="例如：橘白 / 银渐层 / 黑色" maxLength={30} />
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
            <div className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: form.hadOffspring ? WK.successSoft : "#F8F3F5" }}>
              <button
                type="button"
                onClick={() => setForm({ ...form, hadOffspring: !form.hadOffspring })}
                className="flex shrink-0 items-center gap-2"
                aria-pressed={form.hadOffspring}
              >
                <span className="text-[12px] font-semibold" style={{ color: WK.text }}>是否生过仔</span>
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
          </div>
        </div>

        <div className="rounded-[22px] p-4" style={{ background: WK.paper }}>
          <div className="mb-3 text-[13px] font-bold" style={{ color: WK.ink }}>健康记录</div>
          <div className="space-y-3">
            <Field label="最近疫苗">
              <input className="date-centered" style={inputStyle} type="date" value={form.vaccineDate} onChange={(event) => setForm({ ...form, vaccineDate: event.target.value })} />
            </Field>
            <Field label="最近驱虫">
              <input className="date-centered" style={inputStyle} type="date" value={form.dewormDate} onChange={(event) => setForm({ ...form, dewormDate: event.target.value })} />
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

      {pendingPhoto ? (
        <WangkaPhotoCropper
          file={pendingPhoto}
          uploading={uploading}
          aspect={4 / 3}
          title="裁剪档案照片"
          note="照片会按 4:3 裁剪并压缩后上传，第一张作为封面。服务端再统一压缩存储到腾讯云 COS。"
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

function momentDateText(value: string) {
  if (!value) return "未写日期";
  const [year, month, day] = value.split("-");
  return `${year} 年 ${Number(month)} 月 ${Number(day)} 日`;
}

function PetMomentsSection({ petId, petName }: { petId: number; petName: string }) {
  const utils = trpc.useUtils();
  const fileRef = useRef<HTMLInputElement>(null);
  const moments = trpc.wangka.pets.moments.list.useQuery({ petId }, { retry: 1 });
  const [content, setContent] = useState("");
  const [happenedAt, setHappenedAt] = useState(todayText());
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);

  const uploadPhoto = trpc.wangka.pets.uploadPhoto.useMutation({
    onError: (error) => toast.error(error.message || "照片上传失败"),
  });

  const add = trpc.wangka.pets.moments.add.useMutation({
    onSuccess: () => {
      toast.success("已记下这一刻");
      setContent("");
      setPhotos([]);
      setHappenedAt(todayText());
      utils.wangka.pets.moments.list.invalidate({ petId });
    },
    onError: (error) => toast.error(error.message || "记录失败"),
  });

  const remove = trpc.wangka.pets.moments.remove.useMutation({
    onSuccess: () => {
      toast.success("记录已删除");
      utils.wangka.pets.moments.list.invalidate({ petId });
    },
    onError: (error) => toast.error(error.message || "删除失败"),
  });

  const pickPhoto = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("请选择图片文件");
    if (photos.length >= 6) return toast.error("每条记录最多 6 张照片");
    setPendingPhoto(file);
  };

  const uploadCroppedPhoto = async (imageData: string) => {
    if (uploading) return;
    try {
      setUploading(true);
      const result = await uploadPhoto.mutateAsync({ imageData, purpose: "moment" });
      setPhotos((current) => [...current, result.url].slice(0, 6));
      setPendingPhoto(null);
    } catch (error: any) {
      toast.error(error?.message || "照片处理失败");
    } finally {
      setUploading(false);
    }
  };

  const submit = () => {
    if (!content.trim() && photos.length === 0) return toast.error("写点什么或放张照片吧");
    add.mutate({ petId, content: content.trim(), photos, happenedAt });
  };

  const list = moments.data || [];

  return (
    <div id="pet-moments" className="scroll-mt-4 rounded-[22px] p-4" style={{ background: WK.paper }}>
      <div className="text-[13px] font-bold" style={{ color: WK.ink }}>时光相册</div>
      <p className="mt-1 text-[10px]" style={{ color: WK.subtle }}>
        记录{petName || "它"}的日常，按日期倒序排列。照片可拖动、缩放裁剪，仅自己可见。
      </p>

      <div className="mt-3 rounded-2xl p-3" style={{ background: "#FBF6F8" }}>
        <div className="flex items-center gap-2">
          <CalendarDays size={14} color={WK.primary} />
          <input
            type="date"
            value={happenedAt}
            onChange={(event) => setHappenedAt(event.target.value)}
            className="h-9 min-w-0 flex-1 rounded-xl border-0 bg-white px-3 text-[12px] outline-none"
            style={{ color: WK.text }}
          />
        </div>
        <textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          placeholder="今天它做了什么？吃了什么、去了哪里、有什么小进步…"
          rows={3}
          maxLength={1000}
          className="mt-2 w-full rounded-xl border-0 bg-white px-3 py-2.5 text-[12px] outline-none"
          style={{ color: WK.text, lineHeight: 1.6 }}
        />
        <div className="mt-2 flex flex-wrap gap-2">
          {photos.map((photo, index) => (
            <div key={`${photo}-${index}`} className="relative h-[68px] w-[68px] overflow-hidden rounded-xl">
              <img src={photo} alt={`记录照片 ${index + 1}`} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => setPhotos((current) => current.filter((_, i) => i !== index))}
                className="absolute right-0.5 top-0.5 grid h-4 w-4 place-items-center rounded-full bg-black/50 text-white"
                aria-label="删除照片"
              >
                <X size={9} />
              </button>
            </div>
          ))}
          {photos.length < 6 ? (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="grid h-[68px] w-[68px] place-items-center rounded-xl text-[9px]"
              style={{ background: "#FFFFFF", color: WK.primary, border: `1px dashed ${WK.primary}` }}
            >
              {uploading ? <Camera size={16} className="animate-pulse" /> : <><Camera size={16} /><span className="mt-0.5">照片</span></>}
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
        <Button onClick={submit} loading={add.isPending} className="mt-3 w-full" disabled={uploading}>
          记下这一刻
        </Button>
      </div>

      <div className="mt-4 space-y-3">
        {moments.isLoading ? (
          <Loading text="正在读取时光相册…" />
        ) : list.length === 0 ? (
          <div className="rounded-2xl px-4 py-6 text-center text-[11px]" style={{ background: "#FBF6F8", color: WK.muted }}>
            还没有照片和记录。第一条，就从今天开始吧。
          </div>
        ) : (
          list.map((moment) => (
            <div key={moment.id} className="relative rounded-2xl p-3 pl-5" style={{ background: "#FBF6F8" }}>
              <span className="absolute bottom-3 left-2 top-3 w-[2px] rounded-full" style={{ background: WK.primarySoft }} />
              <span className="absolute left-[5px] top-4 h-[6px] w-[6px] rounded-full" style={{ background: WK.primary }} />
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: WK.primarySoft, color: WK.primary }}>
                  {momentDateText(moment.happenedAt)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("删除这条时光记录？照片也会一起删除。")) remove.mutate({ id: moment.id });
                  }}
                  className="grid h-7 w-7 place-items-center rounded-full"
                  style={{ background: "#FFFFFF", color: WK.muted }}
                  aria-label="删除记录"
                >
                  <Trash2 size={13} />
                </button>
              </div>
              {moment.content ? (
                <p className="mt-2 whitespace-pre-wrap text-[12px] leading-relaxed" style={{ color: WK.text }}>{moment.content}</p>
              ) : null}
              {moment.photos.length ? (
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {moment.photos.map((photo, index) => (
                    <a
                      key={`${photo}-${index}`}
                      href={photo}
                      target="_blank"
                      rel="noreferrer"
                      download={`${petName || "pet"}-${moment.happenedAt || moment.id}-${index + 1}.webp`}
                      className="group relative block aspect-square overflow-hidden rounded-xl"
                    >
                      <img src={photo} alt={`${petName || "宠物"} 时光照片 ${index + 1}`} className="h-full w-full object-cover" loading="lazy" />
                      <span className="absolute bottom-1 right-1 grid h-5 w-5 place-items-center rounded-full bg-black/45 text-white">
                        <Download size={11} />
                      </span>
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>
      <p className="mt-2 text-[9px]" style={{ color: WK.subtle }}>点照片可查看原图，长按或点右下角图标保存到手机。</p>

      {pendingPhoto ? (
        <WangkaPhotoCropper
          file={pendingPhoto}
          uploading={uploading}
          aspect={1}
          title="裁剪时光照片"
          note="照片会按 1:1 裁剪并压缩后上传，仅自己可见。服务端再统一压缩存储到腾讯云 COS。"
          onCancel={() => {
            if (!uploading) setPendingPhoto(null);
          }}
          onConfirm={uploadCroppedPhoto}
        />
      ) : null}
    </div>
  );
}
