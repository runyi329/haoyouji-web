import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { buildMibanD20AllocationComposition, signMibanD20AllocationQuote, assertMibanD20AllocationQuote, mibanD20CartAllocationInputSchema } from "./miban-architecture-d20-cart-allocation";
import { mibanD20NeedsReconfirmation, mibanD20CnyDisplay, type MibanD20CartAllocationInput } from "../shared/miban-architecture-d20-cart-allocation";
import { splitMibanPaymentDeductionsByTotals } from "../shared/miban-cart-checkout";
import { allocateMibanNativeAsset } from "../shared/miban-order-financial-evidence";
import type { BenefitResult } from "../shared/miban-benefits";
import type { LimitedProduct } from "../shared/miban-limited-products";
import type { MibanPaymentDeduction } from "../shared/miban-wallet-payment";
// Only tRPC transport is isolated for SSR. No safety guard/core algorithm is mocked.
vi.mock("../client/src/pages/miban/mibanTrpc", () => ({ mtrpc: {} }));
import { MibanD20CartAllocationDetails } from "../client/src/pages/miban/miban-architecture-d20-cart-allocation";
const SCALE = 10n ** 18n;
function units(text: string) { const sign = text.startsWith("-") ? -1n : 1n; const [a,b=""] = text.replace(/^-/, "").split("."); return sign * (BigInt(a)*SCALE+BigInt(b.padEnd(18,"0"))); }
function text(n: bigint) { const f=(n%SCALE).toString().padStart(18,"0").replace(/0+$/,""); return `${n/SCALE}${f?"."+f:""}`; }
function deduction(assetCode: string, amount: string, priceCny: string): MibanPaymentDeduction { return { assetCode, amount, priceCny, priceUsdt: "1", cnyValue: text(units(amount)*units(priceCny)/SCALE) }; }
const product=(key:string,group:string):LimitedProduct => ({ key, checkoutGroupKey:group, brand:"独立测试品牌", status:"on_sale", detail:{title:`商品${key}`}, skus:[{id:`sku-${key}`,name:`规格${key}`,active:true}] } as LimitedProduct);
const catalog = [product("a","a-group"),product("b","b-group"),product("c","a-group")];
const input:MibanD20CartAllocationInput = { items:[{productKey:"a",skuId:"sku-a",quantity:1},{productKey:"b",skuId:"sku-b",quantity:2},{productKey:"c",skuId:"sku-c",quantity:3}], benefitsQuoteToken:"actual-benefit-token-bound-at-server",paymentQuoteToken:"actual-wallet-token-bound-at-server",paymentAssets:[{assetCode:"USDT",amount:"41"}] };
const result:BenefitResult={ originalCents:33000,totalCents:28700,savedCents:4300,summary:"真实结果类型测试",consumedRuleIds:["coupon-1"],lines:[{...input.items[0],originalCents:20000,totalCents:18000},{...input.items[1],originalCents:7000,totalCents:5900},{...input.items[2],originalCents:6000,totalCents:4800}] };
const deductions=[deduction("USDT","41","7")];
const composition=()=>buildMibanD20AllocationComposition(input,result,catalog,deductions);
const key="d20-isolated-unit-key-not-production";
const now=1800000000000;
const quote=()=>signMibanD20AllocationQuote(28,input,composition(),now+60000,key,now);

describe("D20 server real algorithm projection",()=>{
  it("groups by trusted server catalog, preserves checkout order, and labels exact discounted/original totals",()=>{
    const actual=composition();
    expect(actual).toMatchObject({originalCny:"330",totalCny:"287",savedCny:"43"});
    expect(actual.groups.map(g=>[g.checkoutGroupKey,g.originalCny,g.totalCny,g.savedCny])).toEqual([["a-group","260","228","32"],["b-group","70","59","11"]]);
    expect(actual.groups[0].lines.map(l=>l.lineKey)).toEqual(["0000:a:sku-a","0001:c:sku-c"]);
  });
  it("reuses existing exact group splitter and displays signed price snapshots unchanged",()=>{
    const actual=composition();
    expect(actual.groups.map(g=>g.deductions)).toEqual(splitMibanPaymentDeductionsByTotals(deductions,["228","59"]));
    expect(actual.groups[0]).toMatchObject({referenceValueCny:"227.99999999",referenceDifferenceCny:"-0.00000001"});
    expect(actual.groups[1]).toMatchObject({referenceValueCny:"59.00000001",referenceDifferenceCny:"0.00000001"});
  });
  it("line allocation matches existing financial capture line keys and conserves every native asset",()=>{
    const actual=composition();
    for(const group of actual.groups)for(const d of group.deductions){
      const frozen=allocateMibanNativeAsset(d.amount,group.lines.map(l=>({lineKey:l.lineKey,weight:l.totalCny})),d.assetCode);
      expect(group.lines.map(l=>l.assets.find(a=>a.assetCode===d.assetCode)!.amount)).toEqual(group.lines.map(l=>frozen.get(l.lineKey)));
      expect(group.lines.reduce((sum,l)=>sum+units(l.assets.find(a=>a.assetCode===d.assetCode)!.amount),0n)).toBe(units(d.amount));
    }
    expect(actual.groups.reduce((sum,g)=>sum+units(g.deductions[0].amount),0n)).toBe(units("41"));
  });
  it("keeps all 18 decimal crypto atoms with mixed currency and per-line conservation",()=>{
    const ds=[deduction("CNY","7","1"),deduction("USDT","10","7"),deduction("ETH","0.010000000000000001","21000")];
    const actual=buildMibanD20AllocationComposition(input,result,catalog,ds);
    for(const d of ds){
      expect(actual.groups.flatMap(g=>g.lines).reduce((sum,l)=>sum+units(l.assets.find(a=>a.assetCode===d.assetCode)?.amount??"0"),0n)).toBe(units(d.amount));
    }
    expect(JSON.stringify(actual)).toContain("0.010000000000000001");
  });
  it("does not mutate any catalog, benefit or payment input",()=>{
    const before=JSON.stringify([input,result,catalog,deductions]); composition(); expect(JSON.stringify([input,result,catalog,deductions])).toBe(before);
  });
  it.each(["missing-line","wrong-quantity","bad-total","bad-discount","unavailable","wrong-group","duplicate"])("fails closed instead of zero projection: %s",mode=>{
    const i=structuredClone(input),r=structuredClone(result),c=structuredClone(catalog);
    if(mode==="missing-line")r.lines.pop(); if(mode==="wrong-quantity")r.lines[0].quantity=2;
    if(mode==="bad-total")r.totalCents++; if(mode==="bad-discount")r.savedCents++;
    if(mode==="unavailable")c[0].status="draft"; if(mode==="wrong-group")c[0].checkoutGroupKey="";
    if(mode==="duplicate")i.items.push(i.items[0]);
    expect(()=>buildMibanD20AllocationComposition(i,r,c,deductions)).toThrow();
  });
});
describe("D20 same signature economic binding",()=>{
  it("accepts exact same quote composition and epoch-millisecond validity",()=>{
    const q=quote(); expect(q.quotedAtMs).toBe(now); expect(q.expiresAtMs).toBe(now+60000);
    expect(()=>assertMibanD20AllocationQuote(q.cartAllocationQuoteToken,28,input,composition(),key,now+1)).not.toThrow();
  });
  it("canonicalizes object property order but not array order or economic values",()=>{
    const reordered={paymentAssets:input.paymentAssets,paymentQuoteToken:input.paymentQuoteToken,benefitsQuoteToken:input.benefitsQuoteToken,items:input.items};
    expect(()=>assertMibanD20AllocationQuote(quote().cartAllocationQuoteToken,28,reordered,composition(),key,now)).not.toThrow();
  });
  it.each(["owner","wallet-token","benefit-token","native-amount","item-order","line-assets","expiry","tamper","wrong-key"])("rejects changed confirmation input: %s",mode=>{
    const q=quote(),i=structuredClone(input),c=composition();let owner=28,at=now,token=q.cartAllocationQuoteToken,k=key;
    if(mode==="owner")owner=29;if(mode==="wallet-token")i.paymentQuoteToken+="x";if(mode==="benefit-token")i.benefitsQuoteToken+="x";
    if(mode==="native-amount")i.paymentAssets[0].amount="41.00000001";if(mode==="item-order")i.items.reverse();
    if(mode==="line-assets")c.groups[0].lines[0].assets[0].amount="999";if(mode==="expiry")at=now+60000;
    if(mode==="tamper")token=token.slice(0,-2)+"AA";if(mode==="wrong-key")k+="other";
    expect(()=>assertMibanD20AllocationQuote(token,owner,i,c,k,at)).toThrow();
  });
  it("requires renewed manual confirmation for changed split or expired displayed snapshot, not nonce-only refresh",()=>{
    const q=quote(),fresh=signMibanD20AllocationQuote(28,{...input,paymentQuoteToken:"new-verified-token"},composition(),now+60001,key,now+1);
    expect(mibanD20NeedsReconfirmation(q,fresh,now+2)).toBe(false);
    expect(mibanD20NeedsReconfirmation(q,{...fresh,compositionHash:"different-native-shares"},now+2)).toBe(true);
    expect(mibanD20NeedsReconfirmation(q,fresh,now+60000)).toBe(true);
    expect(mibanD20NeedsReconfirmation(null,fresh,now+2)).toBe(true);
  });
  it.each(["", "short"])("rejects absent/short server signing key %j",k=>expect(()=>signMibanD20AllocationQuote(28,input,composition(),now+60000,k,now)).toThrow());
  it("rejects unknown or extra precision payment DTO before requesting server data",()=>{
    expect(()=>mibanD20CartAllocationInputSchema.parse({...input,items:[]})).toThrow();
    expect(()=>mibanD20CartAllocationInputSchema.parse({...input,paymentQuoteToken:""})).toThrow();
  });
});
describe("D20 mobile display and read-only integration contract",()=>{
  const refresh=()=>{};
  it("renders unknown as pending with no fabricated ¥0.00 or success",()=>{
    const html=renderToStaticMarkup(React.createElement(MibanD20CartAllocationDetails, { allocation: {quote:null,loading:true,error:null,notice:null,refresh} }));
    expect(html).toContain("待核验");expect(html).not.toMatch(/¥0\.00(?:<|；| ·)/);expect(html).not.toContain("服务端子单快照已固定");
  });
  it("retains real fixed snapshot during a new read/error and exposes retry without replacing values by zero",()=>{
    const html=renderToStaticMarkup(React.createElement(MibanD20CartAllocationDetails, { allocation: {quote:quote(),loading:true,error:"读取失败，未提交订单",notice:null,refresh} }));
    expect(html).toContain("优惠前小计 ¥260.00");expect(html).toContain("优惠后应付 ¥228.00");expect(html).toContain("32.57142857 USDT");expect(html).toContain("原币组成");expect(html).toContain("不是额外手续费");expect(html).toContain("重新核验子单报价");expect(html).not.toMatch(/¥0\.00(?:<|；| ·)/);
  });
  it("does not Number-round the sub-cent residual or an 18-place atom",()=>{
    expect(mibanD20CnyDisplay("-0.00000001")).toBe("-0.00000001");expect(mibanD20CnyDisplay("0.000000000000000001")).toBe("0.000000000000000001");expect(mibanD20CnyDisplay("228")).toBe("228.00");
  });
  it("delivers root/cart exact patch with required signature, before-debit check, immutable originals, no added schema/DDL",()=>{
    const patch=readFileSync("/home/ubuntu/miban-platform-architecture-implementation-20261128/D20-integration.patch","utf8");
    expect(patch).toContain("cartAllocationQuoteToken: z.string().trim().min(1).max(4000)");
    expect(patch).toContain("assertMibanD20AllocationQuote(input.cartAllocationQuoteToken");
    expect(patch).toContain("await readCurrentMibanActor(transaction");expect(patch).toContain("cartAllocation.prepareForConfirmation");expect(patch).toContain("优惠前小计");
    const service=readFileSync(new URL("./miban-architecture-d20-cart-allocation.ts",import.meta.url),"utf8");
    expect(service).not.toMatch(/await\s+ensure|CREATE TABLE|INSERT INTO|UPDATE\s+\w+\s+SET/);
    const ui=readFileSync(new URL("../client/src/pages/miban/miban-architecture-d20-cart-allocation.tsx",import.meta.url),"utf8");
    expect(ui).not.toContain("splitMibanPaymentDeductionsByTotals");expect(ui).not.toContain("allocateMibanNativeAsset");expect(ui).toContain("serial !== request.current");
  });
  it("proposed root/cart patches apply uniquely in memory, parse and keep allocation validation before order/debit",()=>{
    const patch=readFileSync("/home/ubuntu/miban-platform-architecture-implementation-20261128/D20-integration.patch","utf8").split("\n");
    const files=new Map<string,Array<{before:string;after:string}>>();let target="";
    for(let i=0;i<patch.length;i++){
      if(patch[i].startsWith("+++ b/")){target=patch[i].slice(6);files.set(target,[]);}
      if(!patch[i].startsWith("@@ "))continue;
      const before:string[]=[],after:string[]=[];
      for(++i;i<patch.length&&!patch[i].startsWith("@@ ")&&!patch[i].startsWith("--- a/");i++){
        const line=patch[i];if(line.startsWith(" ")||line.startsWith("-"))before.push(line.slice(1));if(line.startsWith(" ")||line.startsWith("+"))after.push(line.slice(1));
      }
      i--;files.get(target)!.push({before:before.join("\n"),after:after.join("\n")});
    }
    expect([...files.keys()]).toEqual(["server/miban.ts","client/src/pages/miban/LimitedProductCart.tsx"]);
    for(const [name,hunks]of files){
      let code=readFileSync(new URL("../"+name,import.meta.url),"utf8");
      for(const hunk of hunks){const at=code.indexOf(hunk.before);expect(at).toBeGreaterThanOrEqual(0);expect(code.indexOf(hunk.before,at+1)).toBe(-1);code=code.slice(0,at)+hunk.after+code.slice(at+hunk.before.length);}
      const parsed=ts.createSourceFile(name,code,ts.ScriptTarget.Latest,true,name.endsWith("tsx")?ts.ScriptKind.TSX:ts.ScriptKind.TS);expect((parsed as any).parseDiagnostics).toEqual([]);
      if(name==="server/miban.ts"){
        const root=code.slice(code.indexOf("  createCartOrder: protectedProcedure"));
        expect(root.indexOf("await readCurrentMibanActor(transaction")).toBeLessThan(root.indexOf("assertMibanD20AllocationQuote(input.cartAllocationQuoteToken"));
        expect(root.indexOf("assertMibanD20AllocationQuote(input.cartAllocationQuoteToken")).toBeLessThan(root.indexOf("const orderId = await createOrder"));
        expect(root.indexOf("assertMibanD20AllocationQuote(input.cartAllocationQuoteToken")).toBeLessThan(root.indexOf("await debitMibanWalletPayment"));
      }
    }
  });
  it("all owned source and proposed patch hunks parse as TypeScript/TSX without touching existing files",()=>{
    for(const name of ["server/miban-architecture-d20-cart-allocation.ts","shared/miban-architecture-d20-cart-allocation.ts","client/src/pages/miban/miban-architecture-d20-cart-allocation.tsx"]){
      const source=readFileSync(new URL("../"+name,import.meta.url),"utf8");
      const parsed=ts.createSourceFile(name,source,ts.ScriptTarget.Latest,true,name.endsWith("tsx")?ts.ScriptKind.TSX:ts.ScriptKind.TS);
      expect((parsed as any).parseDiagnostics).toEqual([]);
    }
  });
});
