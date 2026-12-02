import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Ledger37HoldingSourceList, ledger37HoldingRing, ledger37SnapshotMarketValueLabel } from '../client/src/components/Ledger37HoldingSources';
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
