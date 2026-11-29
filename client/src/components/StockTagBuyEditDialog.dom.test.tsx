import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
import React, { act } from "react";
import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as instruments from "../../../shared/portfolio-instruments";

// Real React hooks and ReactDOM events; only API calls are offline fixtures.
// jsdom lives outside the shared project, so no lockfile/dependency/service/DB change.
const require = createRequire(import.meta.url);
const domModule = process.env.STOCK_BUY_EDIT_JSDOM_MODULE || "jsdom";
const { JSDOM } = require(domModule);
const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
for (const key of ["window", "document", "navigator", "HTMLElement", "HTMLInputElement", "HTMLTextAreaElement", "Node", "NodeFilter", "Event", "MouseEvent", "MutationObserver", "CustomEvent", "DocumentFragment", "Element"] as const) {
  Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: dom.window[key] });
}
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, getComputedStyle: dom.window.getComputedStyle.bind(dom.window), requestAnimationFrame: (fn: FrameRequestCallback) => setTimeout(fn, 0), cancelAnimationFrame: clearTimeout });
const { createRoot } = await import("react-dom/client");
const { Button } = await import("./ui/button");
const { Input } = await import("./ui/input");
const { Label } = await import("./ui/label");
const { Dialog, DialogContent, DialogHeader, DialogTitle } = await import("./ui/dialog");

const source = readFileSync(new URL("./StockTagBuyEditDialog.tsx", import.meta.url), "utf8");
const tradeSource = readFileSync(new URL("./StockTagTradeDialog.tsx", import.meta.url), "utf8");
const options = { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React };
const ast = ts.createSourceFile("StockTagBuyEditDialog.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const tradeAst = ts.createSourceFile("StockTagTradeDialog.tsx", tradeSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const tradeHelpers = tradeAst.statements.filter(node => ts.isFunctionDeclaration(node) && ["beijingTradeInputTime", "parseTradeInputTime"].includes(node.name?.text || "")).map(node => node.getText(tradeAst)).join("\n");
const helpers: any = {};
new Function("exports", ts.transpileModule(tradeHelpers, { compilerOptions: options }).outputText)(helpers);
const moduleSource = ast.statements.filter(node => !ts.isImportDeclaration(node)).map(node => node.getText(ast)).join("\n");
const queries = ["getStockTagPortfolio", "getStockLotParticipationMatrix", "getMyStockTagParticipantPortfolio", "getStockTagPublicPortfolio", "getStockTagDailySnapshots", "getMyLedger37AiStockPool"] as const;
let root: ReturnType<typeof createRoot>;
let props: any;
let component: React.ComponentType<any>;
let matrixQuery: any;
let mutation: any;
let mutationOptions: any;
let querySpy: ReturnType<typeof vi.fn>;
let invalidates: Record<string, ReturnType<typeof vi.fn>>;
let reset: ReturnType<typeof vi.fn>;
let toasts: { success: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

const openedAt = "2026-10-31T16:04:37.456Z";
function single(userId = 101, patch: any = {}) {
  return { id: userId + 1000, userId, entryPrice: 70.39, allocatedQuantity: 10, remainingQuantity: 10, closedQuantity: 0, startDate: "2026-11-01", storedStartDate: "", pauseDate: "", downsideRule: null, downsideRuleVersion: 0, ...patch };
}
function fixture() {
  const a = single();
  return { canEdit: true, members: [{ userId: 101, name: "成员甲" }, { userId: 102, name: "成员乙" }], lots: [
    { id: 11, status: "active", globallySoldQuantity: 0, downsideRule: null, participations: [
      // Deliberately different display aggregate: the real payload must take the single stored segment.
      { ...a, entryPrice: 70.38999999999999, segments: [a] }, single(102, { entryPrice: 61.23456789, remainingQuantity: 4, storedStartDate: "2026-11-02", pauseDate: null }),
    ] },
    { id: 12, status: "active", participations: [single(303, { name: "其他批次不可显示" })] },
  ] };
}
function load(preview = false) {
  const scope: any = { ...instruments, ...helpers, useState: React.useState, useEffect: React.useEffect, Button, Input, Label, Dialog, DialogContent, DialogHeader, DialogTitle,
    StockTagDownsideRulePanel: () => <section data-downside-panel>管理员规则面板</section>, toast: toasts,
    trpc: {
      useUtils: () => ({ ledger: Object.fromEntries(queries.map(name => [name, { invalidate: invalidates[name], ...(name === "getStockLotParticipationMatrix" ? { reset } : {}) }])) }),
      ledger: {
        getStockLotParticipationMatrix: { useQuery: (input: any, config: any) => { querySpy(input, config); return matrixQuery; } },
        updateStockTagBuy: { useMutation: (config: any) => { mutationOptions = config; return mutation; } },
      },
    },
  };
  const exports: any = {};
  new Function("exports", "React", "__preview", ...Object.keys(scope), ts.transpileModule(moduleSource.replaceAll("import.meta.env.DEV", "__preview"), { compilerOptions: options }).outputText)(exports, React, preview, ...Object.values(scope));
  return exports.StockTagBuyEditDialog;
}
async function render(patch: any = {}) {
  props = { ...props, ...patch };
  await act(async () => root.render(React.createElement(component, props)));
}
function button(label: string) {
  const found = Array.from(document.querySelectorAll("button")).find(node => node.textContent?.trim() === label);
  if (!found) throw new Error(`Missing DOM button: ${label}`);
  return found as HTMLButtonElement;
}
function checkbox(name: string) {
  const found = document.querySelector<HTMLInputElement>(`input[aria-label="同步${name}的个人入场价"]`);
  if (!found) throw new Error(`Missing DOM checkbox: ${name}`);
  return found;
}
async function click(label: string) { await act(async () => button(label).click()); }
async function select(name: string) { await act(async () => checkbox(name).click()); }
async function change(field: string, value: string) {
  const input = document.querySelector<HTMLInputElement>(`#buy-edit-${field}`)!;
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(input instanceof dom.window.HTMLTextAreaElement ? dom.window.HTMLTextAreaElement.prototype : dom.window.HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, value);
    input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
}
async function save() { await click("保存修改"); }
async function reason() { await change("reason", "核对独立个人价"); }
const confirmation = () => document.querySelector('[aria-label="同步保存二次确认"]');

beforeEach(async () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-11-20T14:30:00Z"));
  props = { categoryId: 90250, canEdit: true, onClose: vi.fn(), allowDownside: false, order: { lotId: 11, eventId: 111, stockName: "ZHD", symbol: "AAPL", quantity: 20, executionPrice: 69.48, actualTradedAt: openedAt, note: "原单备注", minimumQuantity: 14 } };
  matrixQuery = { data: fixture(), isFetching: false, error: null, refetch: vi.fn().mockResolvedValue({}) };
  querySpy = vi.fn();
  mutation = { isPending: false, mutate: vi.fn() };
  invalidates = Object.fromEntries(queries.map(name => [name, vi.fn().mockResolvedValue(undefined)]));
  reset = vi.fn().mockResolvedValue(undefined);
  toasts = { success: vi.fn(), info: vi.fn(), error: vi.fn() };
  component = load();
  const container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await render();
});
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ""; vi.restoreAllMocks(); });

describe("原订单可选同步：真实React DOM离线交互", () => {
  it("真实矩阵固定scope；默认无人勾选且普通订单保存不带同步数组", async () => {
    expect(querySpy).toHaveBeenLastCalledWith({ ledgerId: 37, categoryId: 90250 }, { enabled: true, staleTime: 0 });
    expect(checkbox("成员甲").checked).toBe(false);
    expect(checkbox("成员乙").checked).toBe(false);
    expect(document.body.textContent).toContain("账户原买入价：69.48 USD");
    expect(document.body.textContent).toContain("个人入场价 70.39 USD");
    expect(document.body.textContent).not.toContain("其他批次不可显示");
    await reason(); await change("price", "68"); await save();
    expect(confirmation()).toBeNull();
    expect(mutation.mutate).toHaveBeenCalledOnce();
    expect(mutation.mutate.mock.calls[0][0]).not.toHaveProperty("syncParticipantEntries");
  });
  it("个人旧价恰等于账户旧价也不推断跟随，更改账户价仍不默认勾选", async () => {
    matrixQuery.data.lots[0].participations[0] = single(101, { entryPrice: props.order.executionPrice });
    await render(); await change("price", "68");
    expect(checkbox("成员甲").checked).toBe(false); expect(checkbox("成员乙").checked).toBe(false);
    await reason(); await save();
    expect(mutation.mutate.mock.calls[0][0]).not.toHaveProperty("syncParticipantEntries");
  });
  it("同步保存pending阻止复点、改价、勾选和关闭", async () => {
    await reason(); await select("成员甲"); await save(); await click("确认同步并保存");
    mutation.isPending = true; await render();
    expect(button("保存中…").disabled).toBe(true); expect(button("取消").disabled).toBe(true);
    expect(checkbox("成员乙").disabled).toBe(true); expect(document.querySelector<HTMLInputElement>("#buy-edit-price")!.disabled).toBe(true);
    await click("保存中…"); await click("取消"); await select("成员乙");
    expect(checkbox("成员乙").checked).toBe(false); expect(mutation.mutate).toHaveBeenCalledOnce(); expect(props.onClose).not.toHaveBeenCalled();
  });
  it("只勾甲可同步到当前原订单价不改订单；确认前和取消确认绝不写", async () => {
    await reason(); await select("成员甲"); await save();
    expect(mutation.mutate).not.toHaveBeenCalled();
    expect(confirmation()?.textContent).toContain("已选 1 位：成员甲");
    expect(confirmation()?.textContent).toContain("70.39 → 69.48 USD");
    expect(confirmation()?.textContent).toContain("个人收益变动 -9.1 USD");
    expect(confirmation()?.textContent).toContain("账户买入价：69.48 → 69.48 USD");
    await click("取消确认");
    expect(confirmation()).toBeNull(); expect(mutation.mutate).not.toHaveBeenCalled();
    await save(); await click("确认同步并保存");
    expect(mutation.mutate).toHaveBeenCalledOnce();
    expect(mutation.mutate.mock.calls[0][0]).toEqual({ ledgerId: 37, categoryId: 90250, lotId: 11, eventId: 111, quantity: 20, executionPrice: 69.48, actualTradedAt: openedAt, note: "原单备注", reason: "核对独立个人价",
      expected: { quantity: 20, executionPrice: 69.48, actualTradedAt: openedAt, note: "原单备注" },
      syncParticipantEntries: [{ participationId: 1101, userId: 101, expectedEntryPrice: 70.39, expectedAllocatedQuantity: 10, expectedRemainingQuantity: 10, expectedStartDate: "", expectedPauseDate: "" }],
    });
    expect(checkbox("成员乙").checked).toBe(false);
    expect(Object.values(invalidates).every(fn => fn.mock.calls.length === 0)).toBe(true);
  });
  it("同步成功提示真实提交人数，清旧矩阵并family invalidate无category输入", async () => {
    await reason(); await select("成员甲"); await select("成员乙"); await save(); await click("确认同步并保存");
    const payload = mutation.mutate.mock.calls[0][0];
    expect(payload.syncParticipantEntries[1]).toMatchObject({ expectedEntryPrice: 61.23456789, expectedRemainingQuantity: 4, expectedStartDate: "2026-11-02", expectedPauseDate: "" });
    await act(async () => mutationOptions.onSuccess({}, payload));
    expect(toasts.success).toHaveBeenCalledWith(expect.stringContaining("已同步2位"));
    expect(props.onClose).toHaveBeenCalledOnce();
    expect(reset).toHaveBeenCalledWith({ ledgerId: 37, categoryId: 90250 });
    for (const name of queries.filter(name => name !== "getMyLedger37AiStockPool")) expect(invalidates[name]).toHaveBeenCalledWith({ ledgerId: 37, categoryId: 90250 });
    expect(invalidates.getMyLedger37AiStockPool).toHaveBeenCalledOnce();
    expect(invalidates.getMyLedger37AiStockPool).toHaveBeenCalledWith();
  });
  it("所选同步价超过八位明确拒绝，无选择仍沿用原订单行为", async () => {
    await reason(); await change("price", "69.123456789"); await select("成员甲"); await save();
    expect(toasts.error).toHaveBeenCalledWith("同步个人入场价的价格最多8位小数");
    expect(mutation.mutate).not.toHaveBeenCalled(); expect(confirmation()).toBeNull();
    await select("成员甲"); await save();
    expect(mutation.mutate).toHaveBeenCalledWith(expect.objectContaining({ executionPrice: 69.123456789 }));
    expect(mutation.mutate.mock.calls[0][0]).not.toHaveProperty("syncParticipantEntries");
  });
  it.each(["price", "quantity", "time", "note", "reason"])("更改%s撤掉确认，需要重建再确认", async field => {
    await reason(); await select("成员甲"); await save(); expect(confirmation()).not.toBeNull();
    await change(field, field === "price" ? "68" : field === "quantity" ? "21" : field === "time" ? "2026-11-02T00:04" : "新草稿");
    expect(confirmation()).toBeNull(); await save(); expect(confirmation()).not.toBeNull(); expect(mutation.mutate).not.toHaveBeenCalled();
  });
  it("更改选择和原始矩阵快照撤掉旧确认，不能确认旧价格", async () => {
    await reason(); await select("成员甲"); await save(); await select("成员乙");
    expect(confirmation()).toBeNull(); await save();
    matrixQuery.data.lots[0].participations[0].segments[0].entryPrice = 71;
    await render(); expect(confirmation()).toBeNull(); expect(mutation.mutate).not.toHaveBeenCalled();
    await save(); expect(confirmation()?.textContent).toContain("71 → 69.48 USD");
  });
  it("关闭和再开清勾选、确认和草稿，取消无写入/无失效", async () => {
    const order = props.order;
    await reason(); await select("成员甲"); await save(); await click("取消");
    expect(props.onClose).toHaveBeenCalledOnce(); expect(mutation.mutate).not.toHaveBeenCalled();
    await render({ order: null }); await render({ order });
    expect(checkbox("成员甲").checked).toBe(false); expect(confirmation()).toBeNull();
    expect(document.querySelector<HTMLInputElement>("#buy-edit-reason")!.value).toBe("");
    expect(Object.values(invalidates).every(fn => fn.mock.calls.length === 0)).toBe(true);
  });
  it.each([{ closedQuantity: 1 }, { pauseDate: "2026-11-20" }, { hasTransferHistory: true }, { hasMultipleSegments: true }, { downsideRule: { version: 1 } }, { segments: [single(), single()] }])("历史/暂停/转让/多段/规则锁定拒绝选择 %j", async patch => {
    matrixQuery.data.lots[0].participations[0] = { ...single(), ...patch };
    await render(); expect(checkbox("成员甲").disabled).toBe(true);
    await select("成员甲"); expect(checkbox("成员甲").checked).toBe(false);
  });
  it("选中后变锁定不得同步，确认失效且保存守卫拒绝", async () => {
    await reason(); await select("成员甲"); await save();
    matrixQuery.data.lots[0].participations[0].hasTransferHistory = true;
    await render(); expect(confirmation()).toBeNull(); await save();
    expect(mutation.mutate).not.toHaveBeenCalled(); expect(toasts.error).toHaveBeenCalledWith(expect.stringContaining("暂不可同步"));
  });
  it.each(["closed", "sale", "rules"])("整个lot %s 锁定禁选", async kind => {
    Object.assign(matrixQuery.data.lots[0], kind === "closed" ? { status: "closed" } : kind === "sale" ? { globallySoldQuantity: 1 } : { downsideRule: { version: 1 } });
    await render(); expect(checkbox("成员甲").disabled).toBe(true); expect(checkbox("成员乙").disabled).toBe(true);
  });
  it("matrix canEdit=false或错误/加载不能展示旧成员或同步", async () => {
    for (const patch of [{ data: { ...fixture(), canEdit: false } }, { data: fixture(), error: new Error("Forbidden") }, { error: null, isFetching: true }]) {
      Object.assign(matrixQuery, patch); await render();
      expect(document.querySelector('input[type="checkbox"]')).toBeNull();
      expect(document.body.textContent).not.toContain("成员甲");
    }
  });
  it.each(["member", "viewingAs"])("普通成员/代看 %s 不启用matrix、不显示规则/个人价", async kind => {
    await render(kind === "member" ? { canEdit: false } : { isViewingAs: true });
    expect(querySpy.mock.calls.at(-1)?.[1].enabled).toBe(false);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.textContent).not.toContain("管理员规则");
    expect(document.body.textContent).not.toContain("70.39");
  });
  it.each(["readonly", "dev"])("%s保留正式禁写与禁勾选", async kind => {
    if (kind === "dev") { component = load(true); await render(); } else await render({ readOnlyPreview: true });
    expect(checkbox("成员甲").disabled).toBe(true); await select("成员甲");
    expect(checkbox("成员甲").checked).toBe(false); expect(button("保存修改").disabled).toBe(true);
    await reason(); await save(); expect(mutation.mutate).not.toHaveBeenCalled();
  });
  it("单独个人价入口只交接同order，不复制editor、不保存未提交草稿", async () => {
    const callback = vi.fn(); await render({ onRequestParticipationEdit: callback });
    await change("price", "65"); await click("单独修改个人入场价 / 分配");
    expect(callback).toHaveBeenCalledOnce(); expect(callback).toHaveBeenCalledWith(props.order); expect(mutation.mutate).not.toHaveBeenCalled();
  });
  it.each([["600519.SH", "CNY"], ["AAPL", "USD"], ["CRYPTO:BTC-USDT", "USDT"]])("%s影响使用%s原币，不伪造人民币折算", async (symbol, currency) => {
    await render({ order: { ...props.order, symbol } }); await reason(); await select("成员甲"); await save();
    expect(confirmation()?.textContent).toContain(`个人收益变动 -9.1 ${currency}`);
    expect(confirmation()?.textContent).not.toContain("汇率");
  });
  it("失败不关闭和失效；重新核对确认，不把失败拆成逐个参与者请求", async () => {
    await reason(); await select("成员甲"); await save(); await click("确认同步并保存");
    await act(async () => mutationOptions.onError(new Error("旧价冲突")));
    expect(confirmation()).toBeNull(); expect(props.onClose).not.toHaveBeenCalled();
    expect(Object.values(invalidates).every(fn => fn.mock.calls.length === 0)).toBe(true);
    await save(); expect(mutation.mutate).toHaveBeenCalledOnce();
  });
});

describe("买卖与分配成功链AI刷新边界", () => {
  it("交易成功两个分支均family invalidate，不替换既有转让保护", () => {
    const branches = tradeAst.statements.filter(ts.isFunctionDeclaration).find(node => node.name?.text === "StockTagTradeDialog")!;
    const text = branches.getText(tradeAst);
    for (const name of ["addEventMutation", "updateSaleMutation"]) {
      const declaration = text.slice(text.indexOf(`const ${name}`), text.indexOf("onError:", text.indexOf(`const ${name}`)));
      expect(declaration).toContain("utils.ledger.getMyLedger37AiStockPool.invalidate()");
    }
    expect(text).toContain("!preservesTransferSegments && saleMemberDistribution.length > 0");
  });
  it("Portfolio原分配刷新等待AI family无category失效；买入个人价入口复用focus", () => {
    const portfolio = readFileSync(path.resolve(import.meta.dirname, "../pages/StockTagPortfolio.tsx"), "utf8");
    const refresh = portfolio.slice(portfolio.indexOf("const refreshStockAllocation"), portfolio.indexOf("const shouldSearchStock", portfolio.indexOf("const refreshStockAllocation")));
    expect(refresh).toContain("utils.ledger.getMyLedger37AiStockPool.invalidate()");
    const callback = portfolio.slice(portfolio.indexOf("onRequestParticipationEdit={"), portfolio.indexOf("currentMarketPrice={editingBuy"));
    expect(callback).toContain("ruleViewingAs"); expect(callback).toContain("openStockAllocation(order.lotId)"); expect(callback).toContain("setEditingBuy(null)");
  });
});
