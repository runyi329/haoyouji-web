import { describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MIBAN_D21_DEFAULT_POLICY } from "../shared/miban-architecture-d21";
const state = vi.hoisted(() => ({ query: { data: undefined as any, error: null as any, isFetching: false, isFetchedAfterMount: true } }));
vi.mock("@/lib/trpc", () => ({ trpc: { mibanD21: { detail: { useQuery: () => state.query } } } }));
import { MibanD21PolicyNotice, MibanD21Progress } from "../client/src/pages/miban/miban-architecture-d21";
const fixture = () => ({ orderId:"3",orderNo:"fixture-order",orderStatus:"pending",policy:MIBAN_D21_DEFAULT_POLICY,cases:[],benefits:[],benefitEvidence:"available",notice:"",benefitNotice:"" });
describe("D21手机取消说明与真实进度渲染", () => {
  it("明确已付待发货、审核及部分取消不返券，没有假待支付倒计时", () => {
    const html=renderToStaticMarkup(<MibanD21PolicyNotice/>);
    expect(html).toContain("pending是已付待发货，不是待支付");
    expect(html).toContain("不设待支付倒计时");
    expect(html).toContain("只取消部分未来月份不会返券");
  });
  it("身份未核验不执行私有进度读取", () => {
    state.query.error = new Error("must not display");
    const html=renderToStaticMarkup(<MibanD21Progress ready={false} orderId="3" actorId={1}/>);
    expect(html).toContain("请核对本人身份");expect(html).not.toContain("must not display");
  });
  it("进度读取失败不能冒充空记录或已退款", () => {
    state.query.error=new Error("fixture denied");
    const html=renderToStaticMarkup(<MibanD21Progress ready orderId="3" actorId={1}/>);
    expect(html).toContain("fixture denied");expect(html).toContain("不会当作无申请或已退券");
  });
  it("后台返券缺表明确待核对，而非没有优惠", () => {
    state.query.error=null;state.query.data={...fixture(),benefitEvidence:"unknown"};
    const html=renderToStaticMarkup(<MibanD21Progress ready orderId="3" actorId={1}/>);
    expect(html).toContain("不能显示为“无优惠”");expect(html).not.toContain("本单未找到优惠核销关联记录");
  });
  it("超时提示引向原申请平台介入，不显示资金已自动退款", () => {
    state.query.data={...fixture(),cases:[{id:"2",version:1,status:"pending",refundStatus:"pending",requestedAtMs:1795840000000,assistanceAtMs:1795843600000,overdue:true,policy:MIBAN_D21_DEFAULT_POLICY,reply:null,timeReason:null,events:[{id:"2",action:"submit",atMs:null}]}]};
    const html=renderToStaticMarkup(<MibanD21Progress ready orderId="3" actorId={1}/>);
    expect(html).toContain("已达协助阈值");expect(html).toContain("原申请的“申请平台介入”按钮");expect(html).toContain("钱不会自动退回");
    expect(html).toContain("提出申请");expect(html).toContain("等待商家审核");
  });
});
