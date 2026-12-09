import { describe, expect, it } from 'vitest';
import {
  buildFunderProfitShareCommissionShare,
  resolveFunderProfitShareCommissionShare,
} from '../shared/funder-joint-segments';

describe('资方订单收益分成展示文本', () => {
  it('按利润分成类型和比例生成文本', () => {
    expect(buildFunderProfitShareCommissionShare(true, 'coin', '50')).toBe('利润分成 50%');
    expect(buildFunderProfitShareCommissionShare(true, 'interest', '20')).toBe('利息分成 20%');
  });

  it('未开启时不生成文本', () => {
    expect(buildFunderProfitShareCommissionShare(false, 'coin', '50')).toBe('');
  });

  it('已保存文本原样保留，不按金额解析', () => {
    expect(resolveFunderProfitShareCommissionShare('利润分成 50%', true, 'coin', '50'))
      .toBe('利润分成 50%');
  });

  it('旧分段文本为空时按开关、类型和比例回填', () => {
    expect(resolveFunderProfitShareCommissionShare('', 1, 'coin', '50'))
      .toBe('利润分成 50%');
    expect(resolveFunderProfitShareCommissionShare(null, '1', 'interest', '20'))
      .toBe('利息分成 20%');
  });

  it('文本会压缩空白并限制长度', () => {
    expect(resolveFunderProfitShareCommissionShare('  利润分成   50%  ', true, 'coin', '50'))
      .toBe('利润分成 50%');
    expect(resolveFunderProfitShareCommissionShare('x'.repeat(100), true, 'coin', '50').length)
      .toBe(64);
  });
});
