declare module "d39-patched-cart" {
  export const LimitedProductCartProvider: typeof import("./LimitedProductCart").LimitedProductCartProvider;
  export function useLimitedProductCart(): ReturnType<typeof import("./LimitedProductCart").useLimitedProductCart> & {
    replaceWithD39Draft: (draft: import("@shared/miban-architecture-d39-reorder").MibanD39ReorderDraft, ownerId: string) => boolean;
    d39ReorderEpoch: number;
  };
}
declare module "d39-patched-image" {
  export const OrderCardImageDownload: import("react").ComponentType<
    import("react").ComponentProps<typeof import("../../components/OrderCardImageDownload").OrderCardImageDownload> & {
      prepareExportClone?: (root: HTMLElement) => void;
      downloadOnly?: boolean;
      onPreviewClosed?: () => void;
    }
  >;
}
