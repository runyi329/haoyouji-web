import { TRPCError } from "@trpc/server";
import { publicProcedure as unscopedPublicProcedure, router } from "./_core/trpc";
import { mibanD09ScopeProcedure } from "./miban-architecture-d09-procedure";
const publicProcedure = unscopedPublicProcedure.concat(mibanD09ScopeProcedure);
import { mibanProtectedProcedure as protectedProcedure } from "./miban-execution-identity";
import { productBasicsStorefrontSchema, productBasicsSaveSchema } from "../shared/miban-product-basics";
import { getMibanProductBasicsCatalog, getMibanProductBasicsAdminCatalog, saveMibanProductBasics } from "./miban-product-basics";
import {
  productManagementCatalogSchema, productListingInputSchema,
  getMibanProductManagementCatalog, setMibanProductListing,
} from "./miban-product-management";

const admin = protectedProcedure.use(({ ctx, next }) => {
  // Full administrator catalog remains restricted; product grants never promote account roles.
  if ((ctx.user.role as string) !== "super_admin") throw new TRPCError({ code: "FORBIDDEN", message: "仅系统超级管理员可读取完整商品管理目录" });
  return next({ ctx });
});
/** Parent wires this router as root productBasics. */
export const mibanProductBasicsRouter = router({
  catalog: publicProcedure.input(productBasicsStorefrontSchema).query(({ input }) => getMibanProductBasicsCatalog(input.storefront)),
  adminCatalog: admin.input(productBasicsStorefrontSchema).query(({ ctx, input }) => getMibanProductBasicsAdminCatalog(ctx.user, input.storefront)),
  managementCatalog: protectedProcedure.input(productManagementCatalogSchema).query(({ ctx, input }) => getMibanProductManagementCatalog(ctx.user, input)),
  save: protectedProcedure.input(productBasicsSaveSchema).mutation(({ ctx, input }) => saveMibanProductBasics(ctx.user, input)),
  setListing: protectedProcedure.input(productListingInputSchema).mutation(({ ctx, input }) => setMibanProductListing(ctx.user, input)),
});
