import { describe, expect, it } from 'vitest';
import {
  aiProjectCurrencyText,
  aiProjectDecimalText,
  aiProjectMoneyText,
  aiProjectPreciseText,
  aiProjectStockTitle,
} from '../client/src/lib/ledger37-ai-project-display';
import type { Ledger37AiProjectStatsRow } from '../shared/ledger37-ai-project-stats';

// Offline test fixtures only: never mounted into a preview, API, or application entry point.
function asset(patch: Partial<Ledger37AiProjectStatsRow> = {}): Ledger37AiProjectStatsRow {
  return {
    lotId: 1, categoryId: 301, projectName: '离线测试项目', symbol: '600519.SH',
    stockName: '离线中文资产', displaySymbol: '600519.SH', currency: 'CNY', quantityUnit: '股',
    openedDate: '2026-11-20', note: null, initialQuantity: '10', buyPrice: '20',
    remainingQuantity: '10', initialMarketValue: '200', status: 'active', notice: null,
    ...patch,
  };
}

describe('AI 项目金额：直接格式化 decimal 字符串为两位、千分位及四舍五入', () => {
  it.each([
    ['0', '0.00'],
    ['1', '1.00'],
    ['12.3', '12.30'],
    ['1234.5678', '1,234.57'],
    ['1.0049999999999999', '1.00'],
    ['1.0050000000000000', '1.01'],
    ['0.0049999999999999', '0.00'],
    ['0.005', '0.01'],
    ['9.995', '10.00'],
    ['999.9999999999999999', '1,000.00'],
    ['999999.995', '1,000,000.00'],
    ['00001234.50000000', '1,234.50'],
  ])('%s → %s', (input, expected) => {
    expect(aiProjectMoneyText(input)).toBe(expected);
  });

  it.each([
    ['9007199254740993.125', '9,007,199,254,740,993.13'],
    ['9007199254740993.005', '9,007,199,254,740,993.01'],
    ['9999999999999999.995', '10,000,000,000,000,000.00'],
    ['9999999999999999999899990000.0000000000000001', '9,999,999,999,999,999,999,899,990,000.00'],
  ])('超过 Number.MAX_SAFE_INTEGER 仍保留 decimal 精度：%s', (input, expected) => {
    expect(aiProjectMoneyText(input)).toBe(expected);
  });
});

describe('AI 项目量价：最多八位、去尾 0、不用科学计数法', () => {
  it.each([
    ['0', '0'],
    ['20.00000000', '20'],
    ['12.34000000', '12.34'],
    ['1234.12345678', '1,234.12345678'],
    ['1.1234567849999999', '1.12345678'],
    ['1.123456785', '1.12345679'],
    ['1.230000004', '1.23'],
    ['0.999999995', '1'],
    ['999.999999995', '1,000'],
    ['999999.999999995', '1,000,000'],
    ['000001.01000000', '1.01'],
    ['9007199254740993.12345678', '9,007,199,254,740,993.12345678'],
    ['9999999999999999.999999995', '10,000,000,000,000,000'],
  ])('%s → %s', (input, expected) => {
    expect(aiProjectPreciseText(input)).toBe(expected);
  });

  it('tiny crypto 的最小八位量价保留；真实非零的极小市值按两位展示而非丢失证据', () => {
    expect(aiProjectPreciseText('0.00000001')).toBe('0.00000001');
    expect(aiProjectPreciseText('0.000000014')).toBe('0.00000001');
    expect(aiProjectPreciseText('0.000000015')).toBe('0.00000002');
    expect(aiProjectPreciseText('0.000000005')).toBe('0.00000001');
    expect(aiProjectMoneyText('0.0000000000000001')).toBe('0.00');
  });

  it('底层 helper 支持不去尾 0 的八位以及整数进位', () => {
    expect(aiProjectDecimalText('12.34', 8)).toBe('12.34000000');
    expect(aiProjectDecimalText('12.34000000', 8, true)).toBe('12.34');
    expect(aiProjectDecimalText('999.5', 0)).toBe('1,000');
    expect(aiProjectDecimalText('999.499', 0, true)).toBe('999');
  });
});

describe('AI 项目未知或非法 decimal 不制造 0', () => {
  it.each([
    null, undefined, '', ' ', 'NaN', 'Infinity', '-Infinity', '-1', '-0',
    '+1', '1e2', '1E-8', '.1', '1.', '1,000.00', '12x', '0x10', ' 1', '1 ', '1.2.3',
  ])('两个公开 formatter 对 %j 都展示破折号', input => {
    expect(aiProjectMoneyText(input)).toBe('—');
    expect(aiProjectPreciseText(input)).toBe('—');
  });

  it.each([0, 1, Number.MAX_SAFE_INTEGER, Number.NaN, {}, [], true])(
    '防御运行时非字符串输入 %j，拒绝先经 Number 损失精度的数据', input => {
      const runtimeInput = input as unknown as string;
      expect(aiProjectMoneyText(runtimeInput)).toBe('—');
      expect(aiProjectPreciseText(runtimeInput)).toBe('—');
    },
  );
});

describe('AI 项目资产标题和原币单位', () => {
  it('A 股优先中文名称，名称缺失才用股票代码', () => {
    expect(aiProjectStockTitle(asset())).toBe('离线中文资产');
    expect(aiProjectStockTitle(asset({ stockName: null }))).toBe('600519.SH');
    expect(aiProjectStockTitle(asset({ stockName: '' }))).toBe('600519.SH');
  });

  it('美股使用代码而不是中文或项目名', () => {
    expect(aiProjectStockTitle(asset({
      symbol: 'AAPL', displaySymbol: 'AAPL', stockName: '离线美股中文名', currency: 'USD',
    }))).toBe('AAPL');
  });

  it('crypto 使用已核验的交易对简写，不暴露 CRYPTO 内部前缀', () => {
    expect(aiProjectStockTitle(asset({
      symbol: 'CRYPTO:BTC-USDT', displaySymbol: 'BTC/USDT', stockName: '离线数字币名称',
      currency: 'USDT', quantityUnit: '币',
    }))).toBe('BTC/USDT');
  });

  it('币种未知仍用显示代码，不默认为 A 股', () => {
    expect(aiProjectStockTitle(asset({ currency: null, displaySymbol: '???' }))).toBe('???');
  });

  it.each([
    ['CNY', '元'], ['USD', 'USD'], ['USDT', 'USDT'], [null, '币种待核验'],
  ] as const)('%s 的原币单位为 %s', (currency, expected) => {
    expect(aiProjectCurrencyText(currency)).toBe(expected);
  });
});
