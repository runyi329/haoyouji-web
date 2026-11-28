import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { createElement } from "react";
const state=vi.hoisted(()=>({ list:{isPending:false,error:null,data:undefined} as any, targets:{isPending:false,error:null,data:undefined} as any, historical:{isPending:false,error:null,data:undefined} as any, auth:{isAuthenticated:true,user:{id:1}} as any }));
vi.mock("../client/src/pages/miban/mibanTrpc",()=>({mtrpc:{review:{
  list:{useQuery:()=>({...state.list,refetch:async()=>({})})}, historical:{useQuery:()=>state.historical}, targets:{useQuery:()=>({...state.targets,refetch:async()=>({})})},
  result:{useQuery:()=>({isFetching:false,refetch:async()=>({})})}, submit:{useMutation:()=>({isPending:false,mutate:()=>{}})}, buyerFollowup:{useMutation:()=>({isPending:false,mutate:()=>{}})}, merchantReply:{useMutation:()=>({isPending:false,mutate:()=>{}})},
}}}));
vi.mock("@/_core/hooks/useAuth",()=>({useAuth:()=>state.auth}));
vi.mock("wouter",()=>({useSearch:()=>"?orderId=10",useLocation:()=>["",()=>{}]}));
import { D33PublicReviews, D33ReviewPage, D33ReviewCard } from "../client/src/pages/miban/miban-architecture-d33-reviews";
beforeEach(()=>{state.list={isPending:false,error:null,data:undefined};state.targets={isPending:false,error:null,data:undefined};state.auth={isAuthenticated:true,user:{id:1}};});
const render=(component:any,props:any={})=>renderToStaticMarkup(createElement(component,props));
describe("D33手机前端真实字段契约隔离渲染",()=>{
  it("读失败显示不可用，不能显示暂无评价或0评分",()=>{
    state.list.error=new Error("SQL unavailable");const html=render(D33PublicReviews,{productKey:"fiction-product"});expect(html).toContain("评价暂不可用，不代表零评价");expect(html).not.toContain("0条可信");expect(html).not.toContain("尚无完整证据商品行评价");
  });
  it("加载中不显示零，成功空列表明确可信范围",()=>{
    state.list.isPending=true;expect(render(D33PublicReviews,{productKey:"fiction"})).toContain("正在读取评价");
    state.list={isPending:false,error:null,data:{status:"available",reviews:[],total:0,avgRating:null}};
    const html=render(D33PublicReviews,{productKey:"fiction"});expect(html).toContain("暂无可信商品评分");expect(html).not.toContain("0.0星");
  });
  it("本人真实商品名规格由冻结行展示，无写死梨和旧图片",()=>{
    state.targets.data={eligibility:"eligible",targets:[{lineKey:"0000:fiction:sku",productKey:"fiction",skuId:"sku",name:"非梨商品",skuName:"冻结包装规格",quantity:1}],reviews:[]};
    const html=render(D33ReviewPage);expect(html).toContain("非梨商品");expect(html).toContain("冻结包装规格");expect(html).not.toContain("天桂梨");expect(html).not.toContain("<img");expect(html).toContain("max-w-[480px]");expect(html).toContain("min-h-11");
  });
  it("旧无可信归属展示历史待核对而不提供评价表单",()=>{
    state.targets.data={eligibility:"historical_unverified",reason:"归属待核对",targets:[],reviews:[]};const html=render(D33ReviewPage);expect(html).toContain("归属待核对");expect(html).not.toContain("提交此商品评价");
  });
  it("原低星与追加/商家回复独立显示，无修改删除按钮",()=>{
    const html=render(D33ReviewCard,{review:{id:"1",rating:1,content:"低星原文",isAnonymous:true,userName:"匿名用户",createdAtMs:123,attribution:"verified_order_line",target:{name:"商品",skuName:"规格"},entries:[{id:"a",kind:"merchant_reply",content:"商家回复文本",createdAtMs:456},{id:"b",kind:"buyer_followup",content:"追加体验",createdAtMs:789}]}});
    expect(html).toContain("低星原文");expect(html).toContain("商家回复文本");expect(html).toContain("追加体验");expect(html).not.toContain("删除");expect(html).not.toContain("修改");
  });
  it("新命令先可靠保存原UUID再发送，失败保留并仅核对；源码不读任何商品图片",()=>{
    const source=readFileSync(new URL("../client/src/pages/miban/miban-architecture-d33-reviews.tsx",import.meta.url),"utf8");
    expect(source.indexOf("sessionStorage.setItem")).toBeLessThan(source.indexOf("mutation.mutate(next)"));expect(source).toContain("if (locked || mutation.isPending) return");expect(source).toContain("不允许新请求");expect(source).not.toMatch(/pear-img|MibanImage|<img|\bfetch\(|axios/);
  });
});
