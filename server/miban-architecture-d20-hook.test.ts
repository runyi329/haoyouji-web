import { beforeEach, describe, expect, it, vi } from "vitest";
import { signMibanD20AllocationQuote } from "./miban-architecture-d20-cart-allocation";
import type { MibanD20CartAllocationInput, MibanD20AllocationComposition } from "../shared/miban-architecture-d20-cart-allocation";
const boundary=vi.hoisted(()=>({active:null as any,fetch:vi.fn(),utils:null as any}));
vi.mock("react",async()=>{
  const actual=await vi.importActual<typeof import("react")>("react");
  return {...actual,useState:(v:any)=>boundary.active.useState(v),useRef:(v:any)=>boundary.active.useRef(v),useCallback:(f:any,d:any[])=>boundary.active.useMemo(()=>f,d),useEffect:(f:any,d:any[])=>boundary.active.useEffect(f,d)};
});
vi.mock("../client/src/pages/miban/mibanTrpc",()=>({mtrpc:{useUtils:()=>boundary.utils}}));
import { useMibanD20CartAllocation } from "../client/src/pages/miban/miban-architecture-d20-cart-allocation";
class Harness {
  slots:any[]=[]; index=0; effects:Array<()=>void>=[];
  same(a:any[],b:any[]){return a?.length===b?.length&&a.every((v,i)=>Object.is(v,b[i]));}
  useState(v:any){const i=this.index++;if(!(i in this.slots))this.slots[i]=typeof v==="function"?v():v;return [this.slots[i],(n:any)=>{this.slots[i]=typeof n==="function"?n(this.slots[i]):n;}];}
  useRef(v:any){const i=this.index++;return this.slots[i]??(this.slots[i]={current:v});}
  useMemo(f:any,d:any[]){const i=this.index++;if(!this.slots[i]||!this.same(this.slots[i].deps,d))this.slots[i]={deps:d,value:f()};return this.slots[i].value;}
  useEffect(f:any,d:any[]){const i=this.index++;if(!this.slots[i]||!this.same(this.slots[i].deps,d)){const old=this.slots[i];this.slots[i]={deps:d};this.effects.push(()=>{old?.cleanup?.();this.slots[i].cleanup=f();});}}
  render(input:MibanD20CartAllocationInput|null,owner="28",enabled=true,economic="same",scope="cart-a"){this.index=0;boundary.active=this;const result=useMibanD20CartAllocation(input,owner,enabled,economic,scope);boundary.active=null;while(this.effects.length)this.effects.shift()!();return result;}
  unmount(){for(const s of this.slots)s?.cleanup?.();}
}
const input:MibanD20CartAllocationInput={items:[{productKey:"a",skuId:"sku-a",quantity:1}],benefitsQuoteToken:"benefit-token",paymentQuoteToken:"wallet-token",paymentAssets:[{assetCode:"CNY",amount:"1"}]};
const composition:MibanD20AllocationComposition={originalCny:"2",totalCny:"1",savedCny:"1",deductions:[{assetCode:"CNY",amount:"1",priceCny:"1",priceUsdt:"1",cnyValue:"1"}],groups:[{checkoutGroupKey:"a",groupLabel:"甲",originalCny:"2",totalCny:"1",savedCny:"1",referenceValueCny:"1",referenceDifferenceCny:"0",deductions:[{assetCode:"CNY",amount:"1",priceCny:"1",priceUsdt:"1",cnyValue:"1"}],lines:[{...input.items[0],lineKey:"0000:a:sku-a",productName:"商品",skuName:"规格",originalCny:"2",totalCny:"1",assets:[{assetCode:"CNY",amount:"1"}]}]}]};
function q(changed=false){const c=structuredClone(composition);if(changed)c.groups[0].groupLabel="已更新卖场";const now=Date.now();return signMibanD20AllocationQuote(28,input,c,now+60000,"d20-hook-test-signing-key",now);}
const flush=async()=>{await Promise.resolve();await Promise.resolve();await Promise.resolve();await Promise.resolve();};
function deferred<T>(){let resolve!:(v:T)=>void;let reject!:(e:Error)=>void;const promise=new Promise<T>((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};}
beforeEach(()=>{vi.clearAllMocks();boundary.utils={limitedProduct:{cartAllocationQuote:{fetch:boundary.fetch}}};});
describe("D20 fixed server snapshot hook, transport-only isolation",()=>{
  it("starts unknown then renders one exact server quote with no automatic polling",async()=>{
    const expected=q();boundary.fetch.mockResolvedValue(expected);const h=new Harness();let state=h.render(input);expect(state.quote).toBeNull();expect(state.ready).toBe(false);await flush();state=h.render(input);expect(state.quote).toEqual(expected);expect(state.ready).toBe(true);h.render(input);expect(boundary.fetch).toHaveBeenCalledTimes(1);h.unmount();
  });
  it("keeps fixed snapshot when token nonce alone changes, and explicit final read binds fresh tokens",async()=>{
    const expected=q();boundary.fetch.mockResolvedValue(expected);const h=new Harness();h.render(input);await flush();let state=h.render(input);
    const fresh={...input,paymentQuoteToken:"fresh-wallet-token",benefitsQuoteToken:"fresh-benefit-token"};state=h.render(fresh);expect(state.quote).toEqual(expected);expect(boundary.fetch).toHaveBeenCalledTimes(1);
    const approved=await state.prepareForConfirmation(fresh);expect(approved).toEqual(expected);expect(boundary.fetch).toHaveBeenLastCalledWith(fresh,{staleTime:0,retry:false});h.unmount();
  });
  it("changed composition stops submission and requires a later explicit confirmation",async()=>{
    boundary.fetch.mockResolvedValueOnce(q()).mockResolvedValue(q(true));const h=new Harness();h.render(input);await flush();let state=h.render(input);
    expect(await state.prepareForConfirmation(input)).toBeNull();state=h.render(input);expect(state.notice).toContain("再次确认支付");expect(state.quote?.groups[0].groupLabel).toBe("已更新卖场");
    expect(await state.prepareForConfirmation(input)).not.toBeNull();h.unmount();
  });
  it("does not flash held values to zero while reading or when refreshed quote fails",async()=>{
    boundary.fetch.mockResolvedValueOnce(q());const h=new Harness();h.render(input);await flush();let state=h.render(input);const saved=state.quote;
    const d=deferred<ReturnType<typeof q>>();boundary.fetch.mockReturnValueOnce(d.promise);const pending=state.prepareForConfirmation(input);state=h.render(input);expect(state.quote).toEqual(saved);expect(state.ready).toBe(false);d.reject(new Error("SQL read failed"));expect(await pending).toBeNull();state=h.render(input);expect(state.quote).toEqual(saved);expect(state.error).toBe("SQL read failed");expect(state.ready).toBe(false);h.unmount();
  });
  it("hides prior owner/scope immediately and refuses old async response",async()=>{
    const d=deferred<ReturnType<typeof q>>();boundary.fetch.mockReturnValueOnce(d.promise).mockResolvedValue(q(true));const h=new Harness();h.render(input);let state=h.render(input,"29",true,"new-user","cart-b");expect(state.quote).toBeNull();d.resolve(q());await flush();state=h.render(input,"29",true,"new-user","cart-b");expect(state.quote?.groups[0].groupLabel).toBe("已更新卖场");h.unmount();
  });
  it("wallet refresh without current token holds data but cannot approve payment",async()=>{
    boundary.fetch.mockResolvedValue(q());const h=new Harness();h.render(input);await flush();const saved=h.render(input).quote;const state=h.render(null);expect(state.quote).toEqual(saved);expect(state.ready).toBe(false);h.unmount();
  });
  it("unmount prevents response adoption and submission",async()=>{
    boundary.fetch.mockResolvedValueOnce(q());const h=new Harness();h.render(input);await flush();const state=h.render(input);const d=deferred<ReturnType<typeof q>>();boundary.fetch.mockReturnValueOnce(d.promise);const pending=state.prepareForConfirmation(input);h.unmount();d.resolve(q());expect(await pending).toBeNull();
  });
});
