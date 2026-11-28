import { describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Router } from "wouter";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const boundary = vi.hoisted(() => ({ search: {isPending:false,isFetching:false,isError:false,data:undefined as any,refetch:vi.fn()}, auth: {isError:false,isFetching:false,data:null as any}, subscription: {isPending:false,isFetching:false,isError:false,data:undefined as any,refetch:vi.fn()}, messages: {isPending:false,isFetching:false,isError:false,data:[] as any[],refetch:vi.fn()} }));
// UI-only query boundary; no real/new server guard, catalog, roles or SQL mocked here.
vi.mock("../client/src/pages/miban/mibanTrpc", () => ({ mtrpc: { auth:{me:{useQuery:()=>boundary.auth}},useUtils:()=>({}),mibanDiscoveryD38:{search:{useQuery:()=>boundary.search},subscription:{useQuery:()=>boundary.subscription},setSubscription:{useMutation:()=>({isPending:false})},messages:{useQuery:()=>boundary.messages},markRead:{useMutation:()=>({isPending:false})}}} }));
import MibanDiscoveryD38 from "../client/src/pages/miban/MibanDiscovery-d38";
import { MibanSubscriptionD38 } from "../client/src/pages/miban/MibanSubscription-d38";
import { MIBAN_D38_SORTS } from "../shared/miban-architecture-d38-discovery";
function render() {return renderToStaticMarkup(<Router ssrPath="/p/proj_hzxm2t/discover"><MibanDiscoveryD38/></Router>);}
describe("D38 phone-first real-query presentation contracts", () => {
  it("loading, true empty and failure are distinct with accessible search label and compact sort", () => {
    boundary.search.data=undefined;boundary.search.isPending=true;boundary.search.isError=false;
    let html=render();expect(html).toContain("正在读取公开商品目录");expect(html).toContain("商品名称、品牌或类别");expect(html).toContain("max-w-[480px]");expect(html).not.toContain("没有匹配");
    boundary.search.isPending=false;boundary.search.isError=true;
    html=render();expect(html).toContain("商品目录读取失败");expect(html).toContain('role="alert"');expect(html).not.toContain("没有匹配");
    boundary.search.isError=false;boundary.search.data={products:[],result:"empty",total:0,sortExplanation:MIBAN_D38_SORTS.catalog};
    html=render();expect(html).toContain("没有匹配的公开商品");expect(html).toContain("目录顺序（所有人相同）");expect(html).not.toContain("商品目录读取失败");
    expect((html.match(/<select /g)||[]).length).toBe(1);
  });
  it("attention original small copy is preserved; exact integration only adds explanation and search link", () => {
    const limited=readFileSync(resolve("client/src/pages/miban/LimitedSale.tsx"),"utf8");
    const wangka=readFileSync(resolve("client/src/pages/miban/WangkaBrandCard.tsx"),"utf8");
    expect(limited).toContain('关注 {viewCount === undefined ? "--" : `+${viewCount}`}');expect(wangka).toContain('关注 {viewCount === undefined ? "--" : `+${viewCount}`}');
  });
  it("no anonymous enrolment; subscription errors are not disguised as unsubscribed", () => {
    expect(renderToStaticMarkup(<MibanSubscriptionD38 productKey="real-key" actorId={null}/>)).toContain("登录本人账户");
    boundary.subscription.isError=true;
    const html=renderToStaticMarkup(<MibanSubscriptionD38 productKey="real-key" actorId={20}/>);
    expect(html).toContain("并非未订阅");expect(html).not.toContain("订阅该商家上新</button>");
  });
});
