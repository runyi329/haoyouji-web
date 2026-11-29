import { describe, it, expect, vi } from 'vitest';
import { applyCheckupPriorities } from './stock-checkup-llm';
import { createStockCheckupService } from './stock-checkup';
import type { StockCheckupReport } from '../shared/stock-checkup';
import type { StockCheckupInputData } from './stock-checkup-data';

function report(): StockCheckupReport {
  return { id: 'test', tsCode: '600519.SH', name: '测试股票', industry: null, generatedAt: '2026-11-29T00:00:00Z', marketDate: '20261127', informationAsOf: '2026-11-29T00:00:00Z', methodVersion: 'test', dataVersion: 'test', sections: [{ id: 'trend', title: '趋势与量价', status: 'ready', summary: '数据摘要', evidence: [
    { id: 'close', section: 'trend', label: '收盘价', value: '10.00元', numericValue: 10, unit: '元', date: '20261127', period: null, source: '测试数据', sourceUrl: 'https://tushare.pro', detail: '仅测试', severity: 'neutral' },
    { id: 'risk', section: 'trend', label: '波动', value: '关注', numericValue: null, unit: null, date: '20261127', period: null, source: '测试数据', sourceUrl: 'https://tushare.pro', detail: '真实风险不得被模型删掉', severity: 'risk' },
    { id: 'missing', section: 'trend', label: '缺口', value: '待接入', numericValue: null, unit: null, date: null, period: null, source: '测试数据', sourceUrl: 'https://tushare.pro', detail: '无资料', severity: 'pending' },
  ] }], summary: { attention: ['原关注点'], risk: ['原风险'], pending: ['公告未取得'] }, analysis: { state: 'rules', message: '规则摘要', model: null }, warnings: [] };
}

describe('股票AI仅选择真实证据', () => {
  it('保留原始数值和所有缺口，即使AI没有挑风险', () => {
    const original = report();
    const result = applyCheckupPriorities(original, { attentionIds: ['close'], riskIds: [] }, 'test-model');
    expect(result.summary.attention[0]).toContain('10.00元');
    expect(result.summary.pending).toEqual(['公告未取得']);
    expect(result.summary.risk).toContain('波动：关注');
    expect(result.summary.risk).toContain('原风险');
    expect(result.sections[0].evidence[1].detail).toBe('真实风险不得被模型删掉');
    expect(result.sections).toEqual(original.sections);
    expect(original.analysis.state).toBe('rules');
  });
  it.each([
    { attentionIds: ['not-exists'], riskIds: [] },
    { attentionIds: ['missing'], riskIds: [] },
    { attentionIds: ['close', 'close'], riskIds: [] },
    { attentionIds: ['close'], riskIds: ['close'] },
    { attentionIds: [], riskIds: [], fabricatedText: '预测上涨' },
  ])('拒绝编造、缺资料当结论、重复和额外自由文本 %#', value => {
    expect(() => applyCheckupPriorities(report(), value, 'test-model')).toThrow();
  });
});

describe('体检任务权限、缓存和限流', () => {
  function service() {
    const read = vi.fn(async () => ({} as StockCheckupInputData));
    const instance = createStockCheckupService({ getDatabase: async () => null, readData: read, buildReport: () => report(), prioritize: async value => value });
    return { instance, read };
  }
  it('重复点击复用正在执行的任务，不重复读取', async () => {
    const { instance, read } = service();
    const first = instance.start(1, '600519.SH');
    const second = instance.start(1, '600519.SH', true);
    expect(first.jobId).toBe(second.jobId);
    await vi.waitFor(() => expect(instance.status(1, first.jobId).status).toBe('completed'));
    expect(read).toHaveBeenCalledTimes(1);
    const cached = instance.start(1, '600519.SH');
    expect(cached.status).toBe('completed');
    expect(read).toHaveBeenCalledTimes(1);
  });
  it('其他用户不能读任务或最近报告', async () => {
    const { instance } = service();
    const job = instance.start(1, '600519.SH');
    expect(() => instance.status(2, job.jobId)).toThrow('无权查看');
    expect(instance.latest(2, '600519.SH')).toBeNull();
    await vi.waitFor(() => expect(instance.status(1, job.jobId).status).toBe('completed'));
  });
  it('限制单用户十分钟内六个新任务', async () => {
    const { instance } = service();
    for (let i = 1; i <= 6; i++) instance.start(1, `00000${i}.SZ`);
    expect(() => instance.start(1, '000007.SZ')).toThrow('请求较多');
    await vi.waitFor(() => expect(instance.metrics().active).toBe(0));
  });
  it('拒绝SQL样式和无效股票代码', () => {
    const { instance } = service();
    expect(() => instance.start(1, "600519.SH'; DROP TABLE x")).toThrow('不正确');
    expect(() => instance.start(0, '600519.SH')).toThrow('不正确');
  });
  it('模型失败不会清空真实数据报告', async () => {
    const instance = createStockCheckupService({ getDatabase: async () => null, readData: async () => ({} as StockCheckupInputData), buildReport: () => report(), prioritize: async () => { throw new Error('provider down'); } });
    const job = instance.start(1, '600519.SH');
    await vi.waitFor(() => expect(instance.status(1, job.jobId).status).toBe('completed'));
    expect(instance.status(1, job.jobId).report?.analysis.state).toBe('unavailable');
    expect(instance.status(1, job.jobId).report?.sections[0].evidence[0].numericValue).toBe(10);
  });
});
