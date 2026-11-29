import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { StockCheckupReport, StockCheckupSection } from "@shared/stock-checkup";

const state = vi.hoisted(() => ({
  userId: 11 as number | null,
  access: { viewerUserId: 11, canManage: false, aiEnabled: false },
  accessError: null as Error | null,
  fetched: true,
  latestEnabled: false,
  starts: 0,
}));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: state.userId === null ? null : { id: state.userId } }) }));
vi.mock("@/components/StockSectionImageDownload", () => ({ StockSectionImageDownload: () => null }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  ledger: { getLedger37PresentationContext: { useQuery: () => ({ data: state.access, error: state.accessError, isFetchedAfterMount: state.fetched, refetch: vi.fn() }) } },
  aiStockCheckupLatest: { useQuery: (_input: { tsCode: string }, options: { enabled: boolean }) => {
    state.latestEnabled = options.enabled;
    return { data: undefined, error: null, isFetchedAfterMount: false, isLoading: false, refetch: vi.fn() };
  } },
  aiStockCheckupStart: { useMutation: () => ({ isPending: false, mutateAsync: () => { state.starts++; throw new Error("UI test must not call model"); } }) },
  aiStockCheckupStatus: { useQuery: () => ({ data: undefined, error: null }) },
} }));
import StockCheckup, {
  isStockCheckupReport, mergeStockCheckupSnapshot, parseStockCheckupSnapshots,
  stockCheckupBeijingTime, stockCheckupSafeSourceUrl, stockCheckupStorageKey,
  StockCheckupEvidenceSection, StockCheckupSummaryGroup,
} from "./StockCheckup";

// Deliberately non-market test payload, never shown in the application.
const report = (id = "test-report"): StockCheckupReport => ({
  id, tsCode: "UI_TEST.SH", name: "UI测试字段", industry: null,
  generatedAt: "2026-11-29T08:00:00Z", marketDate: "20261127", informationAsOf: "2026-11-29T08:00:00Z",
  methodVersion: "test", dataVersion: "test", summary: { attention: [], risk: [], pending: [] },
  analysis: { state: "rules", message: "测试文本", model: null }, warnings: ["测试口径"],
  sections: [{ id: "trend", title: "趋势与量价", status: "partial", summary: "实际摘要字段 <script>test</script>", evidence: [{
    id: "test-evidence", section: "trend", label: "测试指标", value: "测试值", numericValue: null,
    unit: null, date: "20261127", period: "测试区间", source: "测试来源", sourceUrl: "https://example.com/source",
    detail: "证据详细口径 <img src=x onerror=bad>", severity: "neutral",
  }] }],
});
const html = () => renderToStaticMarkup(createElement(StockCheckup, { tsCode: "UI_TEST.SH", canGenerate: true }));

describe("个股体检纯UI", () => {
  beforeEach(() => {
    state.userId = 11; state.access = { viewerUserId: 11, canManage: false, aiEnabled: false };
    state.accessError = null; state.fetched = true; state.latestEnabled = false; state.starts = 0;
  });
  it("普通登录用户没有AI权限时不读取报告或启用按钮", () => {
    expect(html()).toContain("当前账号未获体检功能权限");
    expect(html()).toContain("disabled"); expect(state.latestEnabled).toBe(false); expect(state.starts).toBe(0);
  });
  it("管理员或AI开启用户可读取，但mount绝不发起费用调用", () => {
    state.access.canManage = true;
    expect(html()).toContain("一键体检"); expect(state.latestEnabled).toBe(true); expect(state.starts).toBe(0);
    state.access.canManage = false; state.access.aiEnabled = true;
    html(); expect(state.latestEnabled).toBe(true); expect(state.starts).toBe(0);
  });
  it("未确认、错身份和权限读取失败全部fail-closed", () => {
    state.access.canManage = true; state.fetched = false;
    expect(html()).toContain("正在确认体检权限"); expect(state.latestEnabled).toBe(false);
    state.fetched = true; state.access.viewerUserId = 12;
    html(); expect(state.latestEnabled).toBe(false);
    state.access.viewerUserId = 11; state.accessError = new Error("permission offline");
    expect(html()).toContain("体检权限暂未确认"); expect(state.latestEnabled).toBe(false);
  });
  it("未登录保持紧凑空状态，绝不展示虚构报告", () => {
    state.userId = null;
    const result = html(); expect(result).toContain("登录后可发起体检");
    expect(result).toContain("尚无可展示的体检报告"); expect(result).not.toContain("主要风险");
    expect(state.latestEnabled).toBe(false); expect(state.starts).toBe(0);
  });
  it("仅允许HTTPS无凭据来源，拒绝脚本和非HTTPS", () => {
    expect(stockCheckupSafeSourceUrl("https://example.com/source")).toBe("https://example.com/source");
    for (const value of ["javascript:alert(1)", "http://example.com", "data:text/html,x", "//example.com", "https://a:b@example.com"])
      expect(stockCheckupSafeSourceUrl(value)).toBeNull();
  });
  it("显示实际摘要、证据、日期与来源并安全转义HTML", () => {
    const section = report().sections[0];
    const result = renderToStaticMarkup(createElement(StockCheckupEvidenceSection, { id: "trend", title: section.title, section, open: true, onToggle: vi.fn() }));
    for (const text of ["实际摘要字段", "测试指标", "测试值", "2026-11-27", "测试区间", "测试来源", "证据详细口径", "部分资料"])
      expect(result).toContain(text);
    expect(result).toContain('rel="noopener noreferrer"'); expect(result).toContain('href="https://example.com/source"');
    expect(result).not.toContain("<script>"); expect(result).not.toContain("<img src=x"); expect(result).toContain("&lt;script&gt;");
  });
  it("数值证据显示真实单位，已含单位的文本不重复追加", () => {
    const section = report().sections[0];
    section.evidence[0] = { ...section.evidence[0], value: "-0.25", numericValue: -0.25, unit: "%" };
    const render = () => renderToStaticMarkup(createElement(StockCheckupEvidenceSection, { id: "trend", title: section.title, section, open: true, onToggle: vi.fn() }));
    expect(render()).toContain("-0.25%");
    section.evidence[0] = { ...section.evidence[0], value: "10.00元", numericValue: 10, unit: "元" };
    expect(render()).toContain("10.00元"); expect(render()).not.toContain("10.00元元");
  });
  it("五种数据状态逐项准确显示，缺证据不声称无风险", () => {
    const statuses: StockCheckupSection["status"][] = ["ready", "partial", "missing", "stale", "unavailable"];
    const labels = ["可分析", "部分资料", "资料不足", "数据过期", "暂不可用"];
    statuses.forEach((status, index) => {
      const section = { ...report().sections[0], status, evidence: [] };
      const result = renderToStaticMarkup(createElement(StockCheckupEvidenceSection, { id: "trend", title: section.title, section, open: true, onToggle: vi.fn() }));
      expect(result).toContain(labels[index]); expect(result).toContain("不能据此判断安全或无事件");
    });
  });
  it("空风险摘要明确不代表无风险，采用纵向易读结构", () => {
    const result = renderToStaticMarkup(createElement(StockCheckupSummaryGroup, { title: "主要风险", items: [], kind: "risk" }));
    expect(result).toContain("不代表不存在风险"); expect(result).not.toContain("grid-cols-3");
  });
  it("体检标题和按钮仅保留文字，摘要不带装饰图标或项目圆点", () => {
    state.access.canManage = true;
    expect(html()).not.toContain("<svg");
    for (const kind of ["attention", "risk", "pending"] as const) {
      const result = renderToStaticMarkup(createElement(StockCheckupSummaryGroup, { title: "摘要", items: ["真实内容"], kind }));
      expect(result).toContain("真实内容"); expect(result).toContain("list-none");
      expect(result).not.toContain("<svg"); expect(result).not.toContain("list-disc");
    }
  });
  it("所有时间转换为北京时，不受观看设备时区影响", () => {
    expect(stockCheckupBeijingTime("2026-11-29T08:00:00Z")).toBe("2026-11-29 16:00:00");
    expect(stockCheckupBeijingTime("2026-11-29 16:00:00")).toBe("2026-11-29 16:00:00");
    expect(stockCheckupBeijingTime("not-a-date")).toContain("时间待核验");
  });
  it("本机键按账号股票隔离，保存完整契约并只保留10条", () => {
    expect(stockCheckupStorageKey(11, "UI_TEST.SH")).not.toBe(stockCheckupStorageKey(12, "UI_TEST.SH"));
    expect(stockCheckupStorageKey(11, "UI_TEST.SH")).not.toBe(stockCheckupStorageKey(11, "OTHER.SH"));
    const history = Array.from({ length: 10 }, (_, index) => ({ savedAt: "2026-11-29T08:00:00Z", report: report(`old-${index}`) }));
    const next = mergeStockCheckupSnapshot(history, report(), "2026-11-29T09:00:00Z");
    expect(next).toHaveLength(10); expect(next[0].report).toEqual(report());
    expect(parseStockCheckupSnapshots(JSON.stringify(next), "UI_TEST.SH")).toEqual(next);
    expect(mergeStockCheckupSnapshot(next, report(), "2026-11-29T10:00:00Z").filter(item => item.report.id === "test-report")).toHaveLength(1);
  });
  it("损坏或跨股记录不进入渲染树", () => {
    expect(isStockCheckupReport({ ...report(), sections: [{ evidence: ["broken"] }] })).toBe(false);
    expect(parseStockCheckupSnapshots(JSON.stringify([{ savedAt: "x", report: report() }]), "OTHER.SH")).toEqual([]);
    expect(() => parseStockCheckupSnapshots("not-json", "UI_TEST.SH")).toThrow();
    expect(parseStockCheckupSnapshots(null, "UI_TEST.SH")).toEqual([]);
  });
});
