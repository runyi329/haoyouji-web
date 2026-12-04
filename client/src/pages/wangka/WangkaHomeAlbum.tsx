import { useRef, useState } from "react";
import { useLocation } from "wouter";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  PawPrint,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Loading, PageShell, TopBar } from "./WangkaUi";
import { WangkaPhotoCropper } from "./WangkaPhotoCropper";
import { WK, WK_BANNER_ASPECT, wkPath } from "./wangka-theme";

const ALBUM_LIMIT = 6;

export function WangkaHomeAlbumPage() {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const album = trpc.wangka.homeAlbum.list.useQuery(undefined, { retry: 1 });
  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const addPhoto = trpc.wangka.homeAlbum.add.useMutation();
  const setSlideshow = trpc.wangka.homeAlbum.setSlideshow.useMutation({
    onSuccess: (_data, variables) => {
      utils.wangka.homeAlbum.list.invalidate();
      toast.success(
        variables.enabled ? "已开启幻灯模式，首页每 3 秒切换一张" : "已关闭幻灯模式，首页只展示选中的照片"
      );
    },
    onError: (error) => toast.error(error.message || "设置失败"),
  });
  const selectPhoto = trpc.wangka.homeAlbum.selectPhoto.useMutation({
    onSuccess: () => {
      utils.wangka.homeAlbum.list.invalidate();
      toast.success("已设为当前展示，幻灯模式已关闭");
    },
    onError: (error) => toast.error(error.message || "设置失败"),
  });
  const removePhoto = trpc.wangka.homeAlbum.remove.useMutation({
    onSuccess: () => {
      toast.success("已从首页相册移除");
      utils.wangka.homeAlbum.list.invalidate();
    },
    onError: (error) => toast.error(error.message || "删除失败"),
  });
  const reorderPhotos = trpc.wangka.homeAlbum.reorder.useMutation({
    onSuccess: () => utils.wangka.homeAlbum.list.invalidate(),
    onError: (error) => toast.error(error.message || "调整顺序失败"),
  });

  const photos = album.data?.photos ?? [];
  const slideshowEnabled = album.data?.slideshowEnabled ?? true;
  const selectedPhotoId = album.data?.selectedPhotoId ?? photos[0]?.id ?? null;
  const selectedPhoto = photos.find((photo) => photo.id === selectedPhotoId) ?? photos[0];
  const previewPhoto = slideshowEnabled ? photos[0] : selectedPhoto;

  const pickFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("请选择图片文件");
      return;
    }
    if (photos.length >= ALBUM_LIMIT) {
      toast.error(`首页相册最多保存 ${ALBUM_LIMIT} 张照片`);
      return;
    }
    setPendingFile(file);
  };

  const uploadCroppedPhoto = async (imageData: string) => {
    if (uploading) return;
    try {
      setUploading(true);
      await addPhoto.mutateAsync({ imageData });
      await utils.wangka.homeAlbum.list.invalidate();
      setPendingFile(null);
      toast.success("已添加到首页相册");
    } catch (error: any) {
      const message = error?.message === "Load failed"
        ? "照片上传失败，请检查网络后重试"
        : error?.message || "照片上传失败，请重试";
      toast.error(message);
    } finally {
      setUploading(false);
    }
  };

  const remove = (id: number) => {
    if (!window.confirm("从首页相册移除这张照片？")) return;
    removePhoto.mutate({ id });
  };

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= photos.length) return;
    const ids = photos.map((photo) => photo.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorderPhotos.mutate({ ids });
  };

  return (
    <PageShell className="pb-10">
      <TopBar title="首页相册" back={() => navigate(wkPath("/me"))} />
      <main className="space-y-3 px-4 pt-3">
        <section className="rounded-[22px] p-4" style={{ background: WK.paper }}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[14px] font-bold" style={{ color: WK.ink }}>毛孩子的首页相册</h2>
              <p className="mt-1 text-[11px] leading-5" style={{ color: WK.muted }}>
                首页横幅固定为 16:9，上传时会按这个比例裁剪。开启幻灯模式后，首页每 3 秒轮播一张；也可以关闭幻灯模式，只展示选中的照片。
              </p>
            </div>
            <span className="shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold" style={{ background: WK.primarySoft, color: WK.primary }}>
              {photos.length}/{ALBUM_LIMIT}
            </span>
          </div>

          <div
            className="relative mt-3 overflow-hidden rounded-[18px]"
            style={{ aspectRatio: `${WK_BANNER_ASPECT}`, background: WK.primarySoft }}
          >
            {previewPhoto ? (
              <img src={previewPhoto.photoUrl} alt="首页相册预览" className="h-full w-full object-cover" />
            ) : (
              <div className="grid h-full w-full place-items-center text-center" style={{ color: WK.primary }}>
                <div>
                  <PawPrint size={26} className="mx-auto" />
                  <div className="mt-1.5 text-[11px] font-semibold">还没有首页照片</div>
                </div>
              </div>
            )}
            <div
              className="absolute inset-x-0 bottom-0 px-3 pb-2.5 pt-7"
              style={{ background: "linear-gradient(180deg, rgba(35,18,24,0) 0%, rgba(35,18,24,0.58) 100%)" }}
            >
              <span className="text-[10px] font-medium text-white/90">首页效果预览</span>
            </div>
          </div>
          <p className="mt-2 text-[10px] leading-4" style={{ color: WK.subtle }}>
            照片会在浏览器内按 16:9 裁剪、压缩，再上传到腾讯云 COS。
          </p>
          <button
            type="button"
            onClick={() => navigate(wkPath("/pets"))}
            className="mt-2 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[10px] leading-4"
            style={{ background: "#FFF4F7", color: WK.primary }}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <PawPrint size={12} className="shrink-0" />
              <span className="min-w-0">照片可以是多只宠物的合影；名字、品种、出生年份、出生地请到「档案」里填写</span>
            </span>
            <ChevronRight size={13} className="shrink-0" />
          </button>
        </section>

        <section className="rounded-[22px] p-4" style={{ background: WK.paper }}>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[13px] font-bold" style={{ color: WK.ink }}>幻灯模式</h2>
              <p className="mt-1 text-[10.5px] leading-4" style={{ color: WK.muted }}>
                {slideshowEnabled
                  ? photos.length > 1
                    ? `已开启，首页每 3 秒在 ${photos.length} 张照片之间切换`
                    : "已开启，添加第二张照片后首页会自动切换"
                  : "已关闭，首页只展示选中的那一张照片"}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={slideshowEnabled}
              aria-label="幻灯模式"
              disabled={setSlideshow.isPending}
              onClick={() => setSlideshow.mutate({ enabled: !slideshowEnabled })}
              className="relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50"
              style={{ background: slideshowEnabled ? WK.primary : "#E9DDE2" }}
            >
              <span
                className="absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all"
                style={{ left: slideshowEnabled ? 26 : 4 }}
              />
            </button>
          </div>
          {!slideshowEnabled ? (
            <p className="mt-2 rounded-xl px-3 py-2 text-[10px] leading-4" style={{ background: "#FFF4F7", color: WK.primary }}>
              点下方任意一张照片，即可设为首页当前展示的那一张。
            </p>
          ) : null}
        </section>

        <section className="rounded-[22px] p-4" style={{ background: WK.paper }}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[13px] font-bold" style={{ color: WK.ink }}>相册照片</h2>
            <span className="text-[10px]" style={{ color: WK.subtle }}>
              {slideshowEnabled ? "按顺序自动轮播" : "点选一张作为当前展示"}
            </span>
          </div>

          {album.isLoading ? (
            <Loading text="正在读取相册…" />
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {photos.map((photo, index) => {
                const isCurrent = !slideshowEnabled && photo.id === selectedPhotoId;
                return (
                <div
                  key={photo.id}
                  className="overflow-hidden rounded-[16px]"
                  style={{ background: WK.canvas, boxShadow: isCurrent ? `0 0 0 2px ${WK.primary}` : undefined }}
                >
                  <div className="relative" style={{ aspectRatio: `${WK_BANNER_ASPECT}` }}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!slideshowEnabled) selectPhoto.mutate({ id: photo.id });
                      }}
                      disabled={selectPhoto.isPending}
                      className="block h-full w-full disabled:opacity-70"
                      aria-label={slideshowEnabled ? `第 ${index + 1} 张照片` : `将第 ${index + 1} 张设为首页当前展示`}
                    >
                      <img src={photo.photoUrl} alt={`首页照片 ${index + 1}`} className="h-full w-full object-cover" />
                    </button>
                    <span className="absolute left-1.5 top-1.5 z-10 rounded-full bg-black/45 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    {isCurrent ? (
                      <span
                        className="absolute left-1/2 top-1.5 z-10 -translate-x-1/2 rounded-full px-1.5 py-0.5 text-[9px] font-semibold text-white"
                        style={{ background: WK.primary }}
                      >
                        当前展示
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => remove(photo.id)}
                      disabled={removePhoto.isPending}
                      className="absolute right-1.5 top-1.5 z-10 grid h-6 w-6 place-items-center rounded-full bg-black/45 text-white disabled:opacity-40"
                      aria-label="删除照片"
                    >
                      <Trash2 size={12} />
                    </button>
                    <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between px-1.5 pb-1.5 pt-5" style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.38) 100%)" }}>
                      <button
                        type="button"
                        onClick={() => move(index, -1)}
                        disabled={index === 0 || reorderPhotos.isPending}
                        className="grid h-6 w-6 place-items-center rounded-full bg-white/85 disabled:opacity-30"
                        style={{ color: WK.ink }}
                        aria-label="前移"
                      >
                        <ChevronLeft size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => move(index, 1)}
                        disabled={index === photos.length - 1 || reorderPhotos.isPending}
                        className="grid h-6 w-6 place-items-center rounded-full bg-white/85 disabled:opacity-30"
                        style={{ color: WK.ink }}
                        aria-label="后移"
                      >
                        <ChevronRight size={13} />
                      </button>
                    </div>
                  </div>
                </div>
                );
              })}

              {photos.length < ALBUM_LIMIT ? (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="grid place-items-center rounded-[16px] border border-dashed text-center disabled:opacity-60"
                  style={{ aspectRatio: `${WK_BANNER_ASPECT}`, borderColor: WK.line, background: "#FFF4F7", color: WK.primary }}
                >
                  <div>
                    <ImagePlus size={20} className="mx-auto" />
                    <span className="mt-1 block text-[10px] font-semibold">添加照片</span>
                  </div>
                </button>
              ) : null}
            </div>
          )}

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              pickFile(event.target.files?.[0]);
              event.currentTarget.value = "";
            }}
          />

          <div className="mt-3 flex items-center gap-1.5 text-[10px]" style={{ color: WK.subtle }}>
            <Camera size={12} />
            首页固定 16:9；建议使用横向宠物照片，竖图也可以拖动、双指缩放选择要显示的部分。
          </div>
        </section>
      </main>

      {pendingFile ? (
        <WangkaPhotoCropper
          file={pendingFile}
          uploading={uploading}
          aspect={WK_BANNER_ASPECT}
          title="裁剪首页封面"
          note="首页固定为 16:9 横幅；照片会在浏览器内按此比例裁剪并压缩后上传，服务端再统一压缩存储到腾讯云 COS。"
          onCancel={() => {
            if (!uploading) setPendingFile(null);
          }}
          onConfirm={uploadCroppedPhoto}
        />
      ) : null}
    </PageShell>
  );
}
