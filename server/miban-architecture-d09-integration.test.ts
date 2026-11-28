import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
const source = (name: string) => readFileSync(fileURLToPath(new URL(name, import.meta.url)), "utf8");

/** Run by unified integrator AFTER D09-integration.patch. Deliberately not mocked,
 * skipped, or claimed executed while existing files are read-only in parallel. */
describe("D09 actual root and existing-page integration", () => {
  it("root mounts real channels router and retains existing product/supplier routers", () => {
    const root = source("./routers.ts");
    expect(root).toContain('import { mibanD09ChannelsRouter } from "./miban-architecture-d09-router"');
    expect(root).toContain("mibanChannelsD09: mibanD09ChannelsRouter");
    expect(root).toContain("productBasics: mibanProductBasicsRouter");
    expect(root).toContain("supplier: mibanSupplierRouter");
  });
  it("original identity and authentication checks surround the raw scope pre-parser", () => {
    const identity = source("./miban-execution-identity.ts");
    expect(identity).toContain("assertMibanExecutionIdentity(ctx)");
    expect(identity).toContain(".concat(mibanD09ScopeProcedure)");
    expect(identity).toContain(".concat(protectedProcedure)");
    expect(identity.indexOf("assertMibanExecutionIdentity(ctx);")).toBeLessThan(identity.indexOf(".concat(mibanD09ScopeProcedure)"));
    expect(identity.indexOf(".concat(mibanD09ScopeProcedure)")).toBeLessThan(identity.indexOf(".concat(protectedProcedure)"));
  });
  it.each(["./miban.ts", "./miban-product-basics-router.ts", "./miban-merchant.ts"])("existing public surface %s uses the same raw selection boundary", name => {
    expect(source(name)).toContain("const publicProcedure = unscopedPublicProcedure.concat(mibanD09ScopeProcedure)");
  });
  it("existing brand page waits for server channel validation, without another mall route", () => {
    const brand = source("../client/src/pages/miban/LimitedBrandProducts.tsx");
    expect(brand).toContain("useMibanChannelD09(`${MIBAN_D09_OPERATING_SPACE_ID}:brand:${brandSlug}`)");
    expect(brand).toContain("!channel.ready");
    expect(brand).toContain("<MibanChannelNoticeD09 />");
    expect(source("../client/src/pages/miban/LimitedSale.tsx")).toContain("<MibanChannelNoticeD09 />");
  });
});
