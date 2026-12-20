import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import {
  createInventoryInbound,
  createInventoryOutbound,
  deleteLedgerInventoryItem,
  ensureInventoryItemScanCode,
  getLedgerInventory,
  resolveInventoryScanCode,
  revokeInventoryMove,
  saveLedgerInventoryItem,
} from "./ledger-inventory";

const ledgerIdSchema = z.number().int().positive();
const itemIdSchema = z.number().int().positive();
const qtySchema = z.number().min(-99999999).max(99999999);
const modeSchema = z.enum(["manual", "tag", "scan"]);

export const ledgerInventoryRouter = router({
  get: protectedProcedure
    .input(z.object({ ledgerId: ledgerIdSchema }))
    .query(async ({ ctx, input }) => {
      return getLedgerInventory(input.ledgerId, { id: ctx.user.id, role: ctx.user.role });
    }),

  saveItem: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      itemId: itemIdSchema.optional(),
      name: z.string().trim().min(1, "请填写物品名称").max(80, "名称不能超过80个字"),
      spec: z.string().trim().max(120).nullable().optional(),
      unit: z.string().trim().max(20).nullable().optional(),
      price: z.number().min(0).max(999999999).optional(),
      warnQty: z.number().min(0).max(99999999).nullable().optional(),
      tag: z.string().trim().max(40).nullable().optional(),
      categoryId: z.number().int().positive().nullable().optional(),
      categoryPath: z.string().trim().max(300).nullable().optional(),
      inMode: modeSchema,
      barcodes: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
      openingQty: qtySchema.nullable().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      return saveLedgerInventoryItem({ ...input, actor: { id: ctx.user.id, role: ctx.user.role } });
    }),

  deleteItem: protectedProcedure
    .input(z.object({ ledgerId: ledgerIdSchema, itemId: itemIdSchema }))
    .mutation(async ({ ctx, input }) => {
      return deleteLedgerInventoryItem({ ...input, actor: { id: ctx.user.id, role: ctx.user.role } });
    }),

  ensureScanCode: protectedProcedure
    .input(z.object({ ledgerId: ledgerIdSchema, itemId: itemIdSchema }))
    .mutation(async ({ ctx, input }) => {
      const code = await ensureInventoryItemScanCode({ ...input, actor: { id: ctx.user.id, role: ctx.user.role } });
      return { code };
    }),

  resolveScan: protectedProcedure
    .input(z.object({ ledgerId: ledgerIdSchema, code: z.string().trim().min(1).max(200) }))
    .mutation(async ({ ctx, input }) => {
      return resolveInventoryScanCode({ ...input, actor: { id: ctx.user.id, role: ctx.user.role } });
    }),

  inbound: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      items: z.array(z.object({
        itemId: itemIdSchema,
        qty: z.number().gt(0).max(99999999),
        unitPrice: z.number().min(0).max(999999999).nullable().optional(),
      })).min(1).max(100),
      source: modeSchema,
      tag: z.string().trim().max(40).nullable().optional(),
      supplier: z.string().trim().max(80).nullable().optional(),
      note: z.string().trim().max(300).nullable().optional(),
      expense: z.object({
        enabled: z.boolean(),
        categoryId: z.number().int().positive().nullable().optional(),
        amount: z.number().min(0).max(999999999).nullable().optional(),
        description: z.string().trim().max(200).nullable().optional(),
      }).nullable().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      return createInventoryInbound({ ...input, actor: { id: ctx.user.id, role: ctx.user.role } });
    }),

  outbound: protectedProcedure
    .input(z.object({
      ledgerId: ledgerIdSchema,
      items: z.array(z.object({
        itemId: itemIdSchema,
        qty: z.number().gt(0).max(99999999),
      })).min(1).max(100),
      note: z.string().trim().max(300).nullable().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      return createInventoryOutbound({ ...input, actor: { id: ctx.user.id, role: ctx.user.role } });
    }),

  revokeMove: protectedProcedure
    .input(z.object({ ledgerId: ledgerIdSchema, moveId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      return revokeInventoryMove({ ...input, actor: { id: ctx.user.id, role: ctx.user.role } });
    }),
});
