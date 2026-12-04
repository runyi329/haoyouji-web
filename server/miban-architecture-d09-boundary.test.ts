import { describe, expect, it, vi } from "vitest";
import { initTRPC } from "@trpc/server";
import { z } from "zod";
import {
  MIBAN_D09_CHANNELS, MIBAN_D09_OPERATING_SPACE_ID, MIBAN_D09_INDEPENDENT_SPACE_GATE,
  resolveMibanD09Channel, mibanD09ChannelProductKeys, assertMibanD09IndependentSpaceDisabled,
} from "../shared/miban-architecture-d09-channels";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import { assertMibanD09RawRequestScope } from "./miban-architecture-d09-boundary";

describe("D09 registered display channels are not independent tenants", () => {
  it("all existing channels have unique stable IDs and the sole real storefront", () => {
    expect(new Set(MIBAN_D09_CHANNELS.map(channel => channel.id)).size).toBe(MIBAN_D09_CHANNELS.length);
    expect(MIBAN_D09_CHANNELS.every(channel => channel.storefront === MIBAN_D09_OPERATING_SPACE_ID &&
      channel.operatingSpaceId === channel.storefront && channel.kind === "display_channel" &&
      channel.independentSellerPricingEnabled === false)).toBe(true);
    expect(MIBAN_D09_CHANNELS.some(channel => channel.id.includes("second"))).toBe(false);
  });
  it("channel identity does not depend on an editable title or a forged seriesKey", () => {
    const channel = MIBAN_D09_CHANNELS.find(channel => channel.seriesKey === "herbalife")!;
    const forged = { ...channel, title: "另一个名字", seriesKey: "tuoquetang" };
    expect(mibanD09ChannelProductKeys(forged)).toEqual(mibanD09ChannelProductKeys(channel));
    expect(mibanD09ChannelProductKeys(channel)).toEqual(supplierProductPermissionIdentities()
      .filter(identity => identity.seriesKey === "herbalife").map(identity => identity.productKey));
  });
  it("channels without a registered brand still resolve their explicit product collection", () => {
    const jianghai = MIBAN_D09_CHANNELS.find(channel => channel.seriesKey === "jianghai")!;
    expect(mibanD09ChannelProductKeys(jianghai)).toContain("jianghai-ganbei-yaozhu");
  });
  it.each(["second-mall", "tenant-a", "miban-limited:brand:unknown", "__proto__"])("unknown channel %s fails closed", channelId => {
    expect(() => resolveMibanD09Channel({ channelId })).toThrow();
    expect(() => assertMibanD09RawRequestScope({ channelId })).toThrow();
  });
  it("unknown spaces are rejected even when the channel exists", () => {
    expect(() => resolveMibanD09Channel({ channelId: MIBAN_D09_OPERATING_SPACE_ID, operatingSpaceId: "other" as any })).toThrow();
    expect(() => resolveMibanD09Channel({ channelId: MIBAN_D09_OPERATING_SPACE_ID, storefront: "other" as any })).toThrow();
  });
  it("independent seller pricing is an actual closed gate, not a requested enable flag", () => {
    expect(MIBAN_D09_INDEPENDENT_SPACE_GATE.enabled).toBe(false);
    expect(MIBAN_D09_INDEPENDENT_SPACE_GATE.prerequisites).toHaveLength(5);
    expect(() => assertMibanD09IndependentSpaceDisabled()).toThrow("尚未启用");
    expect(() => assertMibanD09RawRequestScope({ independentSellerPricingEnabled: true })).toThrow("尚未启用");
    expect(() => assertMibanD09RawRequestScope({ operatingSpaceMode: "independent_seller_space" })).toThrow("尚未启用");
  });
  it.each(["tenantId", "tenant_id", "tenant", "mallId", "mall_id", "shopId", "shop_id", "storeId", "store_id", "operating_space_id", "spaceId", "space_id"])("client %s is never a permission shortcut", key => {
    expect(() => assertMibanD09RawRequestScope({ [key]: MIBAN_D09_OPERATING_SPACE_ID })).toThrow();
    expect(() => assertMibanD09RawRequestScope({ items: [{ [key]: "other" }] })).toThrow();
    expect(() => assertMibanD09RawRequestScope({ [key]: null })).toThrow();
  });
  it.each([null, 1, "other", "", {}, ["miban-limited"]])("invalid storefront %j fails closed", storefront => {
    expect(() => assertMibanD09RawRequestScope({ storefront })).toThrow();
    expect(() => assertMibanD09RawRequestScope({ operatingSpaceId: storefront })).toThrow();
  });
  it("existing requests without selection retain single-space compatibility", () => {
    expect(() => assertMibanD09RawRequestScope(undefined)).not.toThrow();
    expect(() => assertMibanD09RawRequestScope({ supplierId: 3, orderId: "9007199254740993", requestId: "original-uuid" })).not.toThrow();
    expect(() => assertMibanD09RawRequestScope({ storefront: MIBAN_D09_OPERATING_SPACE_ID })).not.toThrow();
  });
  it("selection can only restrict product keys; it does not rename/reassign them", () => {
    const channel = MIBAN_D09_CHANNELS.find(channel => channel.seriesKey === "herbalife")!;
    const key = mibanD09ChannelProductKeys(channel)![0];
    expect(() => assertMibanD09RawRequestScope({ channelId: channel.id, items: [{ productKey: key }] })).not.toThrow();
    expect(() => assertMibanD09RawRequestScope({ channelId: channel.id, items: [{ productKey: "unknown-product" }] })).toThrow("不属于");
    expect(() => assertMibanD09RawRequestScope({ items: [{ channelId: channel.id, productKey: key }] })).toThrow("顶层");
  });
  it("bounded traversal rejects excessive depth without network or side effects", () => {
    let raw: any = {}; for (let i = 0; i < 34; i++) raw = { items: raw };
    expect(() => assertMibanD09RawRequestScope(raw)).toThrow("过深");
  });
  it("real tRPC middleware rejects tenant BEFORE an old Zod object can strip it", async () => {
    const t = initTRPC.create(); const mutation = vi.fn(() => ({ success: true }));
    const api = t.router({ order: t.procedure
      .use(async ({ getRawInput, next }) => { assertMibanD09RawRequestScope(await getRawInput()); return next(); })
      .input(z.object({ orderId: z.string() }))
      .mutation(({ input }) => mutation(input)) });
    const caller = api.createCaller({});
    await expect(caller.order({ orderId: "9007199254740993", tenantId: "other" } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mutation).not.toHaveBeenCalled();
    await expect(caller.order({ orderId: "9007199254740993" })).resolves.toEqual({ success: true });
    expect(mutation).toHaveBeenCalledWith({ orderId: "9007199254740993" });
  });
});
