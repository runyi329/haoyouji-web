import { describe, expect, it } from 'vitest';
import { deriveStockTransferMarketValue, deriveStockTransferPercentage } from './stock-transfer-percentage';

function expectInvalid(total: number, available: number, text: string) {
  const result = deriveStockTransferPercentage(total, available, text);
  expect(result.valid).toBe(false);
  expect(result.quantity).toBeNull();
  expect(result.error).toEqual(expect.any(String));
  return result;
}

describe('deriveStockTransferPercentage', () => {
  it.each([['1', 6.55], ['5', 32.75], ['25', 163.75], [' 5 ', 32.75], ['005', 32.75]])(
    '655整笔持仓/163.75来源，%s%%按整笔总量派生', (text, quantity) => {
      expect(deriveStockTransferPercentage(655, 163.75, text)).toEqual({
        valid: true, percentage: Number(text), quantity, maxPercentage: 25,
        availablePercentage: 25, quantityPerPercent: 6.55, error: null,
      });
    },
  );

  it('空输入保留准确提示数据，不用默认比例代替', () => {
    const result = expectInvalid(655, 163.75, '  ');
    expect(result).toMatchObject({ percentage: null, maxPercentage: 25, availablePercentage: 25, quantityPerPercent: 6.55 });
    expect(result.error).toContain('请输入');
  });

  it.each(['0', '0.0', '1.5', '25.1', '100.0', '101', '999', '-1', '+1', 'NaN', 'Infinity', '1e1', '0x10', '1%', '1 0', '１', '9'.repeat(400)])(
    '拒绝非法百分比%s', text => { expectInvalid(655, 163.75, text); },
  );

  it.each(['26', '50', '100'])('超过来源时%s%%必须invalid，而不是clamp', text => {
    const result = expectInvalid(655, 163.75, text);
    expect(result).toMatchObject({ percentage: Number(text), maxPercentage: 25 });
    expect(result.error).toContain('超过来源');
  });

  it('来源不是整数余额时，仅允许整笔持仓比例的floor整数', () => {
    const result = deriveStockTransferPercentage(655, 160.12345678, '24');
    expect(result).toMatchObject({ valid: true, quantity: 157.2, maxPercentage: 24, quantityPerPercent: 6.55 });
    expect(result.availablePercentage).toBe((160.12345678 / 655) * 100);
    expectInvalid(655, 160.12345678, '25');
  });

  it.each(['', '1', '100'])('仅余整笔0.5%%时%s不能误称全部可转', text => {
    const result = expectInvalid(655, 3.275, text);
    expect(result).toMatchObject({ maxPercentage: 0, availablePercentage: 0.5, quantityPerPercent: 6.55 });
    expect(result.error).toContain('不足整笔持仓的1%');
  });

  it('零来源显示不足1%，不是可全部转让', () => {
    expect(expectInvalid(655, 0, '1').error).toContain('不足整笔持仓的1%');
  });

  it.each([NaN, Infinity, -Infinity, 0, -1, 1e9 + 1])('拒绝非法total %s', total => {
    expect(expectInvalid(total, 0, '1')).toMatchObject({ maxPercentage: 0, availablePercentage: 0, quantityPerPercent: null });
  });

  it.each([NaN, Infinity, -Infinity, -1, 656, 1e9 + 1])('拒绝非法来源 %s', available => {
    expectInvalid(655, available, '1');
  });

  it.each([0.01, 0.03, 0.05, 0.09, 0.14, 0.28, 0.29, 0.57, 0.58])(
    '比例%s的二进制误差不得降低合法floor或增加额度', available => {
      const percentage = Number((available * 100).toFixed(8));
      expect(deriveStockTransferPercentage(1, available, String(percentage))).toMatchObject({
        valid: true, quantity: available, maxPercentage: percentage,
      });
      expectInvalid(1, available, String(percentage + 1));
    },
  );

  it('真实余额略低于整数比例时不加epsilon恢复额度', () => {
    expect(expectInvalid(1, 0.2899999999999999, '29')).toMatchObject({ maxPercentage: 28, percentage: 29 });
    expect(deriveStockTransferPercentage(1, 0.2899999999999999, '28')).toMatchObject({ valid: true, quantity: 0.28 });
  });

  it('不足1%但量化后数量能塞进来源也必须拒绝', () => {
    const result = expectInvalid(0.00000199, 0.00000001, '1');
    expect(result).toMatchObject({ quantityPerPercent: 0.00000001, maxPercentage: 0 });
    expect(result.error).toContain('不足整笔持仓的1%');
  });

  it('按精确十进制向下取8位，非二进制近似后向上舍入', () => {
    expect(deriveStockTransferPercentage(0.12345678, 0.12345678, '1')).toMatchObject({ valid: true, quantity: 0.00123456 });
    expect(deriveStockTransferPercentage(0.12345678, 0.12345678, '5')).toMatchObject({ valid: true, quantity: 0.00617283 });
    expect(deriveStockTransferPercentage(0.12345678, 0.12345678, '100')).toMatchObject({ valid: true, quantity: 0.12345678 });
    expect(deriveStockTransferPercentage(1.23456789, 1.23456789, '1')).toMatchObject({ valid: true, quantity: 0.01234567 });
  });

  it('达到最小8位数量时可转，派生为0时必须明确报错', () => {
    expect(deriveStockTransferPercentage(0.000001, 0.000001, '1')).toMatchObject({ valid: true, quantity: 0.00000001 });
    const result = expectInvalid(0.00000001, 0.00000001, '1');
    expect(result).toMatchObject({ percentage: 1, maxPercentage: 100, quantityPerPercent: null });
    expect(result.error).toContain('不足8位最小精度');
    expect(deriveStockTransferPercentage(0.00000001, 0.00000001, '100')).toMatchObject({ valid: true, quantity: 0.00000001 });
  });

  it.each([Number.MIN_VALUE, 1e-9, 0.000000009])('整笔%s过小导致所有候选为0，不能伪造数量', total => {
    const result = expectInvalid(total, total, '100');
    expect(result).toMatchObject({ maxPercentage: 0, availablePercentage: 100, quantityPerPercent: null });
    expect(result.error).toContain('8位最小精度');
  });

  it('8位上限与大数量不得使用不安全Number整数乘1e8', () => {
    expect(deriveStockTransferPercentage(1e9, 1e9, '100')).toMatchObject({ valid: true, quantity: 1e9, maxPercentage: 100, quantityPerPercent: 1e7 });
    expect(deriveStockTransferPercentage(1e9, 250000000, '25')).toMatchObject({ valid: true, quantity: 250000000, maxPercentage: 25 });
    expectInvalid(1e9, 250000000, '26');
  });

  it('大数decimal转Number会增加8位单位时拒绝，并验证最大候选', () => {
    // Exact floor is 119753085.44975307; Number would be .44975308.
    const source = 119753085.44975308;
    const result = expectInvalid(123456789.12345678, source, '97');
    expect(result.error).toContain('无法安全表示');
    expect(result.maxPercentage).toBeLessThan(97);
    const maximum = deriveStockTransferPercentage(123456789.12345678, source, String(result.maxPercentage));
    expect(maximum.valid).toBe(true);
    expect(maximum.quantity!).toBeLessThanOrEqual(source);
  });

  it('运行时非声明类型也返回错误而不throw', () => {
    expectInvalid(null as unknown as number, 0, '1');
    expectInvalid(655, undefined as unknown as number, '1');
    expectInvalid(655, 163.75, null as unknown as string);
  });

  it('有限离线候选矩阵全部满足DB roundtrip、实际来源上限与整数比例', () => {
    const totals = [655, 0.12345678, 1e9, 123456789.12345678, 0.00000001];
    for (const total of totals) {
      const source = Number((total * 0.29).toFixed(8));
      for (let percentage = 1; percentage <= 100; percentage += 1) {
        const result = deriveStockTransferPercentage(total, source, String(percentage));
        if (!result.valid) {
          expect(result.quantity).toBeNull();
          continue;
        }
        expect(result.quantity!).toBeGreaterThan(0);
        expect(result.quantity!).toBeLessThanOrEqual(source);
        expect(Number(result.quantity!.toFixed(8))).toBe(result.quantity);
        expect(percentage).toBeLessThanOrEqual(result.maxPercentage);
      }
    }
  });
});

describe('deriveStockTransferMarketValue', () => {
  it('655持仓5%为32.75，转让价90市值2947.5；真实6.654FX直接计算expected', () => {
    const transfer = deriveStockTransferPercentage(655, 163.75, '5');
    expect(deriveStockTransferMarketValue(transfer.quantity, '90', 6.654)).toEqual({
      nativeValue: 2947.5, cnyValue: 2947.5 * 6.654, error: null,
    });
  });

  it('价格变化重算市值，不引用账户成本、行情或收益', () => {
    expect(deriveStockTransferMarketValue(32.75, '80', 6.654)).toEqual({ nativeValue: 32.75 * 80, cnyValue: 32.75 * 80 * 6.654, error: null });
    expect(deriveStockTransferMarketValue(32.75, '100', 6.654)).toEqual({ nativeValue: 32.75 * 100, cnyValue: 32.75 * 100 * 6.654, error: null });
  });

  it.each([null, undefined, 0, NaN, Infinity, -Infinity, -1])('缺失或无效FX %s保持原币，不fallback7.2', rate => {
    expect(deriveStockTransferMarketValue(32.75, '90', rate as number | null)).toEqual({ nativeValue: 2947.5, cnyValue: null, error: null });
  });

  it.each(['', ' ', '0', '0.00000000', '-1', '+1', 'NaN', 'Infinity', '1e2', '0x10', '90元', '1.123456789', '0.000000001', '1000000001', '9'.repeat(400)])(
    '空或无效价格%s不使用任何替代价格', text => {
      const result = deriveStockTransferMarketValue(32.75, text, 6.654);
      expect(result).toMatchObject({ nativeValue: null, cnyValue: null, error: expect.any(String) });
    },
  );

  it.each([null, 0, -1, NaN, Infinity, -Infinity, 1e9 + 1, 0.000000001, 0.123456789])('无效quantity %s没有伪市值', quantity => {
    expect(deriveStockTransferMarketValue(quantity, '90', 6.654)).toMatchObject({ nativeValue: null, cnyValue: null, error: expect.any(String) });
  });

  it.each([' 90 ', '90.00000000', '.5', '5.', '00090', '0.00000001'])('支持合法8位十进制价格%s', text => {
    expect(deriveStockTransferMarketValue(32.75, text, 1)).toEqual({ nativeValue: 32.75 * Number(text), cnyValue: 32.75 * Number(text), error: null });
  });

  it('quantity/price均到10亿仍合法，市值不提前舍入', () => {
    expect(deriveStockTransferMarketValue(1e9, '1000000000', 6.654)).toEqual({ nativeValue: 1e9 * 1e9, cnyValue: 1e9 * 1e9 * 6.654, error: null });
    const expected = 0.12345678 * 90.12345678;
    const result = deriveStockTransferMarketValue(0.12345678, '90.12345678', 6.654);
    expect(result).toEqual({ nativeValue: expected, cnyValue: expected * 6.654, error: null });
    expect(result.nativeValue).not.toBe(Number(expected.toFixed(2)));
  });

  it('最小8位quantity乘最小8位价格保留原始乘积，不舍入成零', () => {
    expect(deriveStockTransferMarketValue(0.00000001, '0.00000001', null)).toEqual({ nativeValue: 0.00000001 * 0.00000001, cnyValue: null, error: null });
  });

  it('真实但巨大FX溢出不污染原币，也不返回Infinity人民币', () => {
    expect(deriveStockTransferMarketValue(1e9, '1000000000', Number.MAX_VALUE)).toEqual({
      nativeValue: 1e9 * 1e9, cnyValue: null, error: '人民币转让市值超出可计算范围',
    });
  });

  it('运行时非法文本或数量仍不throw', () => {
    expect(deriveStockTransferMarketValue(undefined as unknown as number, '90', null).error).toEqual(expect.any(String));
    expect(deriveStockTransferMarketValue(32.75, null as unknown as string, null).error).toContain('请输入');
  });
});
