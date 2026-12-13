import { useRef, useState, type ChangeEvent } from "react";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { WK } from "./wangka-theme";
import { WangkaPhotoCropper } from "./WangkaPhotoCropper";

/**
 * 旺咔头像上传入口。
 *
 * 头像仍然写入全局 users.avatar，因此旺咔、麦动和其他版本看到的是同一张头像。
 * 选择图片后先在本地按 1:1 裁剪，再走全局 auth.uploadAvatar 上传到腾讯云 COS。
 */
export function WangkaAvatarUploader({
  avatarUrl,
  name,
  size = 56,
  className = "",
  onUploaded,
}: {
  avatarUrl?: string | null;
  name?: string | null;
  size?: number;
  className?: string;
  onUploaded?: (avatarUrl: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const utils = trpc.useUtils();
  const upload = trpc.auth.uploadAvatar.useMutation({
    onSuccess: async (data) => {
      setFile(null);
      // 先同步写入全局资料缓存，旺咔与麦动等页面无需等待重新查询即可换上新头像。
      utils.auth.me.setData(undefined, (current) =>
        current ? { ...current, avatar: data.avatarUrl } : current
      );
      await Promise.all([
        utils.auth.me.invalidate(),
        utils.wangka.myContext.invalidate(),
      ]);
      toast.success("头像已更新，全站同步");
      onUploaded?.(data.avatarUrl);
    },
    onError: (error) => toast.error(error.message || "头像上传失败，请稍后再试"),
  });

  const badgeSize = Math.max(20, Math.round(size * 0.34));
  const cameraSize = Math.max(11, Math.round(badgeSize * 0.54));
  const initial = String(name || "").trim().slice(0, 1) || "宠";

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    event.target.value = "";
    if (!selected) return;
    if (!selected.type.startsWith("image/")) {
      toast.error("请选择图片文件");
      return;
    }
    if (selected.size > 8 * 1024 * 1024) {
      toast.error("图片大小不能超过 8MB");
      return;
    }
    setFile(selected);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={`relative shrink-0 overflow-visible rounded-full ${className}`}
        style={{ width: size, height: size }}
        aria-label="更换头像"
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={name || "头像"}
            className="h-full w-full rounded-full object-cover"
          />
        ) : (
          <span
            className="grid h-full w-full place-items-center rounded-full text-[20px] font-semibold text-white"
            style={{ background: `linear-gradient(135deg, ${WK.primary} 0%, #8E2B57 100%)` }}
          >
            {initial}
          </span>
        )}
        <span
          className="absolute -bottom-0.5 -right-0.5 grid place-items-center rounded-full text-white shadow-sm"
          style={{
            width: badgeSize,
            height: badgeSize,
            background: WK.primary,
            border: "2px solid #FFFFFF",
          }}
        >
          {upload.isPending ? (
            <Loader2 size={cameraSize} className="animate-spin" />
          ) : (
            <Camera size={cameraSize} strokeWidth={2.2} />
          )}
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />
      {file ? (
        <WangkaPhotoCropper
          file={file}
          uploading={upload.isPending}
          aspect={1}
          outputWidth={512}
          title="设置头像"
          note="头像全站通用：旺咔、麦动和其他版本都会同步显示。拖动照片调整位置，双指捏合缩放。"
          onCancel={() => {
            if (!upload.isPending) setFile(null);
          }}
          onConfirm={(imageData) => upload.mutate({ imageData })}
        />
      ) : null}
    </>
  );
}
