import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Ledger37HoldingSource } from '../shared/ledger37-ai-holdings';
import { Ledger37HoldingSourceList, ledger37HoldingRing, ledger37SnapshotMarketValueLabel, ledger37OrderedHoldingSources } from '../client/src/components/Ledger37HoldingSources';
import { getScreenshotHoldingSources } from './holding-source-screenshots';

const payload = () => ({ viewerUserId: 1, aiEnabled: true, sources: getScreenshotHoldingSources() });

describe('截图资料沿用37号人物卡片样式', () => {
  it('索罗斯和盖茨各一张卡片，保持浅色卡片、圆环及内联详情', () => {
    const html = renderToStaticMarkup(React.createElement(Ledger37HoldingSourceList, { data: payload(), onOpen: () => {} }));
    expect(html.match(/data-holding-source="soros"/g)).toHaveLength(1);
    expect(html.match(/data-holding-source="gates"/g)).toHaveLength(1);
    expect(html).toContain('bg-[#F2F6FA]');
    expect(html).toContain('bg-[#FFFFFF]');
    expect(html).toContain('rounded-[16px]');
    expect(html).toContain('展开索罗斯持股详情');
    expect(html).toContain('展开比尔·盖茨持股详情');
    expect(html).not.toContain('公开交易披露');
    expect(html).toContain('/holdings/portraits/soros-centered.jpg');
    expect(html).toContain('/holdings/portraits/gates-centered.jpg');
  });

  it('只标注10只核心持仓和收录日期，不伪造披露日期或完整持仓', () => {
    const html = renderToStaticMarkup(React.createElement(Ledger37HoldingSourceList, { data: payload(), onOpen: () => {} }));
    expect(html).toContain('10只核心持仓');
    expect(html).toContain('收录2026-12-02');
    expect(html).not.toContain('10只已披露');
    expect(html).not.toContain('截至2026年12月2日');
  });

  it('市值按截图B显示，不将市值差换成收益或回报', () => {
    expect(ledger37SnapshotMarketValueLabel('29890000000')).toBe('$29.89B');
    expect(ledger37SnapshotMarketValueLabel('32120000000')).toBe('$32.12B');
    expect(ledger37SnapshotMarketValueLabel('4820000000')).toBe('$4.82B');
    expect(ledger37SnapshotMarketValueLabel('4040000000')).toBe('$4.04B');
    expect(ledger37SnapshotMarketValueLabel('-1')).toBe('未提供');
  });

  it('人物环图仅用十项原比例，灰色保留未展示部分，不归一化', () => {
    const sources = getScreenshotHoldingSources();
    const gates = sources.find(source => source.id === 'gates')!;
    const soros = sources.find(source => source.id === 'soros')!;
    const gatesRing = ledger37HoldingRing(gates.holdings);
    const sorosRing = ledger37HoldingRing(soros.holdings);
    expect(gatesRing.hasWeight).toBe(true);
    expect(sorosRing.hasWeight).toBe(true);
    expect(gatesRing.label).toContain('BRK.B 20.74%');
    expect(sorosRing.label).toContain('INTC 6.4%');
    expect(gates.holdings.reduce((sum, row) => sum + row.weightPct!, 0)).toBeCloseTo(93.84);
    expect(soros.holdings.reduce((sum, row) => sum + row.weightPct!, 0)).toBeCloseTo(33.84);
    expect(soros.snapshot!.reportedCoreWeightPct).toBe(34.6);
  });
});

describe('R1永久置顶与盖茨旧页面兼容', () => {
  const r1 = (patch: Partial<Ledger37HoldingSource> = {}): Ledger37HoldingSource => ({
    id: 'r1', displayName: 'R1持股', entityName: 'R1', kind: 'internal', status: 'available',
    asOf: null, publishedAt: null, checkedAt: null, sourceUrl: null, description: '', coverageNote: '',
    holdings: [], ...patch,
  });

  it.each(['available', 'unavailable'] as const)('R1%s且没有个人持仓时也保留第一张，不冒用大师持仓', status => {
    const data = payload();
    const own = r1({ status });
    const before = structuredClone(data.sources);
    data.sources.push(own);
    const html = renderToStaticMarkup(React.createElement(Ledger37HoldingSourceList, { data, onOpen: () => {} }));
    expect(html.match(/data-holding-source="([^"]+)"/g)?.[0]).toBe('data-holding-source="r1"');
    expect(html).toContain('R1持股');
    expect(html).toContain('data-holding-ring="neutral"');
    expect(data.sources.slice(0, -1)).toEqual(before);
    expect(own.holdings).toEqual([]);
  });

  it('未知新人物排在末尾，盖茨不抢R1位置，其余原顺序不变且不修改输入', () => {
    const gates = getScreenshotHoldingSources().find(source => source.id === 'gates')!;
    const soros = getScreenshotHoldingSources().find(source => source.id === 'soros')!;
    const unknown = { ...gates, id: 'future-source' as Ledger37HoldingSource['id'] };
    const sources = [unknown, gates, soros, r1()];
    const before = sources.slice();
    expect(ledger37OrderedHoldingSources(sources).map(source => source.id)).toEqual(['r1', 'soros', 'gates', 'future-source']);
    expect(sources).toEqual(before);
  });

  it('盖茨头像主动加载且仍然使用完整居中资源', () => {
    const html = renderToStaticMarkup(React.createElement(Ledger37HoldingSourceList, { data: payload(), onOpen: () => {} }));
    const image = html.match(/<img[^>]+src="\/holdings\/portraits\/gates-centered\.jpg"[^>]*>/)?.[0];
    expect(image).toContain('loading="eager"');
    expect(image).toContain('object-center');
    expect(image).toContain('width="192"');
  });

  it('旧版默认路径和加载失败回退路径均为同一张真实盖茨头像', () => {
    const centered = readFileSync(new URL('../client/public/holdings/portraits/gates-centered.jpg', import.meta.url));
    expect(centered.length).toBeGreaterThan(1000);
    expect(readFileSync(new URL('../client/public/holdings/gates.jpg', import.meta.url))).toEqual(centered);
    expect(readFileSync(new URL('../client/public/holdings/portraits/gates.jpg', import.meta.url))).toEqual(centered);
  });
});
