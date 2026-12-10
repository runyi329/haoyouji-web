import { useEffect, useState, type MouseEvent } from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { MallFavoriteHeart } from "@/components/mall/MallFavoriteHeart";
import { WK } from "./wangka-theme";

/**
 * 旺咔商品收藏按钮。
 *
 * 点击后先在本地立即点亮/熄灭，再提交收藏切换；失败时恢复原状态并提示。
 * 列表、详情和收藏页共用这个按钮，保证三处收藏状态一致。
 */
export function WangkaFavoriteButton({
  productKey,
  isFavorite,
  size = 14,
  className = "",
  onChanged,
}: {
  productKey: string;
  isFavorite: boolean;
  size?: number;
  className?: string;
  onChanged?: (favorited: boolean) => void;
}) {
  const utils = trpc.useUtils();
  const [lit, setLit] = useState(isFavorite);

  useEffect(() => {
    setLit(isFavorite);
  }, [isFavorite, productKey]);

  const toggle = trpc.wangka.favorites.toggle.useMutation({
    onMutate: () => {
      setLit((current) => !current);
    },
    onSuccess: (data) => {
      setLit(data.favorited);
      onChanged?.(data.favorited);
      toast.success(data.favorited ? "已收藏" : "已取消收藏");
    },
    onError: (error) => {
      setLit(isFavorite);
      toast.error(error.message || "收藏失败，请稍后重试");
    },
    onSettled: () => {
      utils.wangka.products.list.invalidate();
      utils.wangka.products.get.invalidate({ key: productKey });
      utils.wangka.favorites.list.invalidate();
    },
  });

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (toggle.isPending) return;
    toggle.mutate({ productKey });
  };

  return (
    <MallFavoriteHeart
      lit={lit}
      pending={toggle.isPending}
      onClick={handleClick}
      size={size}
      className={className}
      activeColor={WK.danger}
      emptyColor={WK.muted}
    />
  );
}
