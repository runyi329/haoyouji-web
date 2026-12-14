/**
 * 链上安利独立门面 API。
 * 商品只读 shared/amway-products.ts；下单与钱包扣款在 amway-commerce.ts 内完成。
 */
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { amwayProducts } from "../shared/amway-products";
import { createAmwayOrder, listAmwayOrders } from "./amway-commerce";

const orderItemSchema = z.object({
  skuCode: z.string().trim().min(1).max(40),
  skuId: z.string().trim().min(1).max(80),
  qty: z.number().int().min(1).max(99),
});

export const amwayRouter = router({
  products: publicProcedure.query(() => {
    return amwayProducts.map((product) => ({
      key: product.key,
      skuCode: product.skuCode,
      status: product.status,
      brand: product.brand,
      brandEn: product.brandEn,
      category: product.category,
      name: product.name,
      shortName: product.shortName,
      subtitle: product.subtitle,
      priceCny: product.priceCny,
      cardImage: product.cardImage,
      listImage: product.listImage ?? product.cardImage,
      badges: product.badges,
      skus: product.skus
        .filter((sku) => sku.active)
        .map((sku) => ({
          id: sku.id,
          name: sku.name,
          subtitle: sku.subtitle,
          priceCny: sku.priceCny,
          netContentText: sku.netContentText,
          unitLabel: sku.unitLabel,
          maxPurchaseQty: sku.maxPurchaseQty,
        })),
    }));
  }),

  orders: router({
    create: protectedProcedure
      .input(
        z.object({
          items: z.array(orderItemSchema).min(1).max(20),
          receiverName: z.string().trim().min(1).max(60),
          receiverPhone: z.string().trim().min(5).max(30),
          receiverAddress: z.string().trim().min(5).max(500),
          buyerNote: z.string().trim().max(500).optional().default(""),
          paymentAssets: z
            .array(z.object({ assetCode: z.string().trim().min(1).max(16), amount: z.string().trim().min(1).max(80) }))
            .min(1)
            .max(36),
          paymentQuoteToken: z.string().trim().min(1).max(16000),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const userId = Number((ctx.user as any)?.id);
        if (!Number.isSafeInteger(userId) || userId <= 0) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "请先登录安利账户" });
        }
        try {
          return await createAmwayOrder({ userId, ...input });
        } catch (error: any) {
          if (error instanceof TRPCError) throw error;
          throw new TRPCError({ code: "BAD_REQUEST", message: error?.message || "安利订单创建失败" });
        }
      }),
    my: protectedProcedure.query(async ({ ctx }) => {
      const userId = Number((ctx.user as any)?.id);
      if (!Number.isSafeInteger(userId) || userId <= 0) return [];
      return listAmwayOrders(userId);
    }),
  }),
});
