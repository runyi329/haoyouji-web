import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import {
  createGalleryCategory,
  createGalleryImage,
  deleteGalleryCategory,
  deleteGalleryImage,
  getGallery,
  getVenueCover,
  reorderGalleryCategories,
  reorderGalleryImages,
  updateGalleryCategory,
  updateGalleryImage,
  updateVenueCover,
  updateGalleryView,
} from "./ledger-gallery";

const ledgerIdSchema = z.number().int().positive();
const idSchema = z.number().int().positive();

function actorOf(ctx: any) {
  return { id: ctx.user.id, role: ctx.user.role };
}

export const ledgerGalleryRouter = router({
  get: protectedProcedure
    .input(z.object({ ledgerId: ledgerIdSchema }))
    .query(async ({ ctx, input }) => getGallery(input.ledgerId, actorOf(ctx))),

  createCategory: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      name: z.string().trim().min(1, "请填写分类名称").max(40, "分类名称不能超过40个字"),
      sortOrder: z.number().int().min(0).max(100000).optional(),
    }))
    .mutation(async ({ ctx, input }) => createGalleryCategory({ ...input, actor: actorOf(ctx) })),

  updateCategory: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      categoryId: idSchema,
      name: z.string().trim().min(1).max(40).optional(),
      sortOrder: z.number().int().min(0).max(100000).optional(),
      coverUrl: z.string().max(1000).optional().nullable(),
    }))
    .mutation(async ({ ctx, input }) => updateGalleryCategory({ ...input, actor: actorOf(ctx) })),

  deleteCategory: protectedProcedure
    .input(z.object({ ledgerId: ledgerIdSchema, categoryId: idSchema }))
    .mutation(async ({ ctx, input }) => deleteGalleryCategory({ ...input, actor: actorOf(ctx) })),

  reorderCategories: protectedProcedure
    .input(z.object({ ledgerId: ledgerIdSchema, orderedIds: z.array(idSchema).max(200) }))
    .mutation(async ({ ctx, input }) => reorderGalleryCategories({ ...input, actor: actorOf(ctx) })),

  updateView: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      viewMode: z.enum(["album", "list"]).optional(),
      albumColumns: z.union([z.literal(1), z.literal(2)]).optional(),
      listColumns: z.union([z.literal(1), z.literal(2)]).optional(),
    }))
    .mutation(async ({ ctx, input }) => updateGalleryView({ ...input, actor: actorOf(ctx) })),

  createImage: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      categoryId: idSchema.nullable().optional(),
      title: z.string().trim().min(1, "请填写照片标题").max(80),
      caption: z.string().max(160).optional().nullable(),
      imageUrl: z.string().max(1000, "图片地址过长"),
      isActive: z.boolean().optional(),
      sortOrder: z.number().int().min(0).max(100000).optional(),
    }))
    .mutation(async ({ ctx, input }) => createGalleryImage({ ...input, actor: actorOf(ctx) })),

  updateImage: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      imageId: idSchema,
      categoryId: idSchema.nullable().optional(),
      title: z.string().trim().min(1).max(80).optional(),
      caption: z.string().max(160).optional().nullable(),
      imageUrl: z.string().max(1000).optional().nullable(),
      isActive: z.boolean().optional(),
      sortOrder: z.number().int().min(0).max(100000).optional(),
    }))
    .mutation(async ({ ctx, input }) => updateGalleryImage({ ...input, actor: actorOf(ctx) })),

  deleteImage: protectedProcedure
    .input(z.object({ ledgerId: ledgerIdSchema, imageId: idSchema }))
    .mutation(async ({ ctx, input }) => deleteGalleryImage({ ...input, actor: actorOf(ctx) })),

  reorderImages: protectedProcedure
    .input(z.object({ ledgerId: ledgerIdSchema, categoryId: idSchema, orderedIds: z.array(idSchema).max(500) }))
    .mutation(async ({ ctx, input }) => reorderGalleryImages({ ...input, actor: actorOf(ctx) })),

  getCover: protectedProcedure
    .input(z.object({ ledgerId: ledgerIdSchema }))
    .query(async ({ ctx, input }) => getVenueCover(input.ledgerId, actorOf(ctx))),

  updateCover: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      cardUrl: z.string().max(1000).optional().nullable(),
      headerUrl: z.string().max(1000).optional().nullable(),
      subtitle: z.string().max(160).optional().nullable(),
    }))
    .mutation(async ({ ctx, input }) => updateVenueCover({ ...input, actor: actorOf(ctx) })),
});
