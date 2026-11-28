import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
const fixture = vi.hoisted(() => ({ q: { data: null as any, error: null as any, isFetching: false, dataUpdatedAt: 1, refetch: vi.fn() } }));
vi.mock("@/lib/trpc", () => ({ trpc: { mibanSettlementStatements: {
  adminWorklist: { useQuery: () => fixture.q }, myWorklist: { useQuery: () => fixture.q },
  adminWorkCommand: { useMutation: () => ({ mutateAsync: vi.fn() }) }, myWorkCommand: { useMutation: () => ({ mutateAsync: vi.fn() }) },
} } }));
import Worklist, { D25PolicyNotice } from "../client/src/pages/miban/miban-architecture-d25-worklist";
const statement = { id: "9007199254740993", supplierId: 1, revision: 2, version: 3, contentHash: "a".repeat(64) } as any;
const render = (readOnly = true) => renderToStaticMarkup(<Worklist statement={statement} mode="platform" readOnly={readOnly} onChanged={() => {}} />);
beforeEach(() => { fixture.q.error = null; fixture.q.isFetching = false; fixture.q.data = { statementId: statement.id, revision: 2, version: 3, contentHash: statement.contentHash, sourceCurrent: true, items: [] }; });
describe("D25 内部手机清单展示契约", () => {
  it("明示仅原期修订、双方重确认及禁止自动释放追回结转", () => { const h = renderToStaticMarkup(<D25PolicyNotice />); for (const text of ["仅原期修订", "双方重确认", "不自动释放", "不自动解除", "不自动追商家钱包", "自动结转未启用", "冻结原期不覆盖"]) expect(h).toContain(text); });
  it("空清单不暗示可释放或零余额", () => { expect(render()).toContain("不代表资金可释放"); });
  it("权限失效立即不渲染旧任务", () => { fixture.q.error = { data: { code: "FORBIDDEN" }, message: "无此权限" }; fixture.q.data.items = [{ orderNo: "不得泄露旧缓存" }]; const h = render(); expect(h).toContain("已清屏"); expect(h).not.toContain("不得泄露旧缓存"); });
  it("读取错误不是空清单且不渲染旧缓存", () => { fixture.q.error = new Error("表待准备"); fixture.q.data.items = [{ orderNo: "旧敏感订单" }]; const h = render(); expect(h).toContain("不是空清单"); expect(h).not.toContain("旧敏感订单"); });
  it("版本变化停止旧清单展示", () => { fixture.q.data.revision = 3; expect(render()).toContain("请先刷新原期详情"); });
  it("逐币18位差额和未批准目标修订可追溯，展示不是已追回", () => {
    fixture.q.data.items = [{ orderId: "100", orderNo: "D25_TEST_ONLY", kind: "recovery", classification: "external_payment_recorded", sourceCurrent: false, eligibleAt: null, dueForReview: true,
      recoveryAssets: [{ assetCode: "CNY", amount: "0.000000000000000001" }],
      task: { version: 1, platformOwnerId: "99", supplierOwnerId: "10", reviewAt: 1795856400000, reviewCondition: "真实退款凭证核对", status: "open" },
      events: [{ createdAt: 1795856400000, revision: 1, actorId: "99", note: "待批测试", evidenceReference: "SYNTHETIC", adjustment: { targetStatementId: "9007199254740994", targetRevision: 2, assetCode: "CNY", delta: "-0.000000000000000001" } }] }];
    const h = render(); expect(h).toContain("0.000000000000000001"); expect(h).toContain("非已追回"); expect(h).toContain("9007199254740994"); expect(h).toContain("未结转"); expect(h).not.toContain("保存责任人与复核条件");
  });
});
