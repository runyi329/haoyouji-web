import { useRef, useState, type ChangeEvent } from "react";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { compressAvatar } from "@/utils/imageUtils";
import { ImageCropDialog } from "@/components/ImageCropDialog";

/**
 * 安利头像入口：裁剪后走全局 auth.uploadAvatar 上传 COS，头像与米伴/麦动共用。
 */
export function AmwayAvatarUploader({
  avatarUrl,
  name,
  size = 72,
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
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  const utils = trpc.useUtils();
  const upload = trpc.auth.uploadAvatar.useMutation({
    onSuccess: async (data) => {
      setSelectedImage(null);
      setCropOpen(false);
      utils.auth.me.setData(undefined, (current) =>
        current ? { ...current, avatar: data.avatarUrl } : current
      );
      await utils.auth.me.invalidate();
      toast.success("头像已更新，全站同步");
      onUploaded?.(data.avatarUrl);
    },
    onError: (error) => toast.error(error.message || "头像上传失败，请稍后再试"),
  });

  const badgeSize = Math.max(20, Math.round(size * 0.32));
  const cameraSize = Math.max(11, Math.round(badgeSize * 0.54));
  const initial = String(name || "").trim().slice(0, 1) || "安";

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("请选择图片文件");
    if (file.size > 8 * 1024 * 1024) return toast.error("图片大小不能超过 8MB");
    const reader = new FileReader();
    reader.onload = () => {
      setSelectedImage(String(reader.result || ""));
      setCropOpen(true);
    };
    reader.readAsDataURL(file);
  };

  const handleCropComplete = async (blob: Blob) => {
    try {
      const compressed = await compressAvatar(blob, 512, 0.85);
      upload.mutate({ imageData: compressed });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "头像处理失败");
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={`amway-avatar-uploader ${className}`}
        style={{ width: size, height: size }}
        aria-label="更换头像"
      >
        {avatarUrl ? (
          <img src={avatarUrl} alt={name || "头像"} />
        ) : (
          <span className="amway-avatar-initial">{initial}</span>
        )}
        <span className="amway-avatar-camera" style={{ width: badgeSize, height: badgeSize }}>
          {upload.isPending ? <Loader2 size={cameraSize} className="animate-spin" /> : <Camera size={cameraSize} />}
        </span>
      </button>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
      {selectedImage ? (
        <ImageCropDialog
          open={cropOpen}
          onClose={() => { if (!upload.isPending) setCropOpen(false); }}
          imageSrc={selectedImage}
          onCropComplete={handleCropComplete}
        />
      ) : null}
    </>
  );
}
