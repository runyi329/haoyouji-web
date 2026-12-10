import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { MallFavoriteHeart } from "@/components/mall/MallFavoriteHeart";
import { mtrpc } from "./mibanTrpc";

/**
 * 米伴及其他商城通用的商品收藏按钮。
 *
 * 复用米伴现有收藏表；牙伴、美妆、紫鼎、江商城等通过 productKey 前缀区分，
 * 避免不同商城的同名商品互相覆盖。米伴商品使用原始 productKey。
 */
export function MibanFavoriteButton({
  productKey,
  productName,
  productImage,
  productUrl,
  size = 14,
  className = "",
  emptyColor = "#9CA3AF",
  onChanged,
}: {
  productKey: string;
  productName: string;
  productImage?: string;
  productUrl?: string;
  size?: number;
  className?: string;
  emptyColor?: string;
  onChanged?: (favorited: boolean) => void;
}) {
  const { isAuthenticated } = useAuth();
  const utils = mtrpc.useUtils();
  const favorites = mtrpc.favorite.myList.useQuery(undefined, {
    enabled: isAuthenticated,
    staleTime: 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
  const current = useMemo(
    () =>
      Boolean(
        (favorites.data || []).some(
          (item: any) => item.productKey === productKey
        )
      ),
    [favorites.data, productKey]
  );
  const [lit, setLit] = useState(current);

  useEffect(() => {
    setLit(current);
  }, [current, productKey]);

  const toggle = mtrpc.favorite.toggle.useMutation({
    onMutate: () => {
      setLit((value) => !value);
    },
    onSuccess: (data: any) => {
      setLit(Boolean(data?.favorited));
      onChanged?.(Boolean(data?.favorited));
      toast.success(data?.favorited ? "已收藏" : "已取消收藏");
    },
    onError: (error: any) => {
      setLit(current);
      toast.error(error?.message || "收藏失败，请稍后重试");
    },
    onSettled: () => {
      utils.favorite.myList.invalidate();
    },
  });

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (toggle.isPending) return;
    if (!isAuthenticated) {
      toast.info("请先登录后收藏");
      return;
    }
    toggle.mutate({
      productKey,
      productName,
      productImg: productImage || "",
      productUrl: productUrl || "",
    });
  };

  return (
    <MallFavoriteHeart
      lit={lit}
      pending={toggle.isPending}
      onClick={handleClick}
      size={size}
      className={className}
      emptyColor={emptyColor}
    />
  );
}
