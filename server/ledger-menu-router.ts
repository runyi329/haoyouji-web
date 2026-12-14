import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import {
  createLedgerMenuCategory,
  createLedgerMenuItem,
  deleteLedgerMenuCategory,
  deleteLedgerMenuItem,
  getLedgerMenu,
  reorderLedgerMenuCategories,
  reorderLedgerMenuItems,
  updateLedgerMenuCategory,
  updateLedgerMenuItem,
} from "./ledger-menu";

const ledgerIdSchema = z.number().int().positive();
const itemIdSchema = z.number().int().positive();

export const ledgerMenuRouter = router({
  get: protectedProcedure
    .input(z.object({ ledgerId: ledgerIdSchema }))
    .query(async ({ ctx, input }) => {
      return getLedgerMenu(input.ledgerId, { id: ctx.user.id, role: ctx.user.role });
    }),

  createCategory: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      name: z.string().trim().min(1, "请填写分类名称").max(40, "分类名称不能超过40个字"),
      sortOrder: z.number().int().min(0).max(100000).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      return createLedgerMenuCategory({
        ...input,
        actor: { id: ctx.user.id, role: ctx.user.role },
      });
    }),

  updateCategory: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      categoryId: z.number().int().positive(),
      name: z.string().trim().min(1, "请填写分类名称").max(40, "分类名称不能超过40个字").optional(),
      sortOrder: z.number().int().min(0).max(100000).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      return updateLedgerMenuCategory({
        ...input,
        actor: { id: ctx.user.id, role: ctx.user.role },
      });
    }),

  deleteCategory: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      categoryId: z.number().int().positive(),
    }))
    .mutation(async ({ ctx, input }) => {
      return deleteLedgerMenuCategory({
        ...input,
        actor: { id: ctx.user.id, role: ctx.user.role },
      });
    }),

  createItem: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      categoryId: z.number().int().positive(),
      name: z.string().trim().min(1, "请填写菜品名称").max(80, "菜品名称不能超过80个字"),
      subtitle: z.string().max(160, "副标题不能超过160个字").optional().nullable(),
      description: z.string().max(2000, "介绍不能超过2000个字").optional().nullable(),
      priceText: z.string().max(40, "价格文字不能超过40个字").optional().nullable(),
      imageUrl: z.string().max(1000, "图片地址过长").optional().nullable(),
      isActive: z.boolean().optional(),
      sortOrder: z.number().int().min(0).max(100000).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      return createLedgerMenuItem({
        ...input,
        actor: { id: ctx.user.id, role: ctx.user.role },
      });
    }),

  updateItem: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      itemId: itemIdSchema,
      categoryId: z.number().int().positive().optional(),
      name: z.string().trim().min(1, "请填写菜品名称").max(80, "菜品名称不能超过80个字").optional(),
      subtitle: z.string().max(160, "副标题不能超过160个字").optional().nullable(),
      description: z.string().max(2000, "介绍不能超过2000个字").optional().nullable(),
      priceText: z.string().max(40, "价格文字不能超过40个字").optional().nullable(),
      imageUrl: z.string().max(1000, "图片地址过长").optional().nullable(),
      isActive: z.boolean().optional(),
      sortOrder: z.number().int().min(0).max(100000).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      return updateLedgerMenuItem({
        ...input,
        actor: { id: ctx.user.id, role: ctx.user.role },
      });
    }),

  deleteItem: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      itemId: itemIdSchema,
    }))
    .mutation(async ({ ctx, input }) => {
      return deleteLedgerMenuItem({
        ...input,
        actor: { id: ctx.user.id, role: ctx.user.role },
      });
    }),

  reorderItems: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      categoryId: z.number().int().positive(),
      orderedIds: z.array(z.number().int().positive()).max(500),
    }))
    .mutation(async ({ ctx, input }) => {
      return reorderLedgerMenuItems({
        ...input,
        actor: { id: ctx.user.id, role: ctx.user.role },
      });
    }),

  reorderCategories: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      orderedIds: z.array(z.number().int().positive()).max(200),
    }))
    .mutation(async ({ ctx, input }) => {
      return reorderLedgerMenuCategories({
        ...input,
        actor: { id: ctx.user.id, role: ctx.user.role },
      });
    }),
});
