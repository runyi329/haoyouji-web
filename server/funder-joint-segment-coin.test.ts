import { describe, expect, it } from 'vitest';
import { resolveFunderJointSegmentCoin, resolveFunderJointSegmentEditorCoin } from '../client/src/lib/funder-joint-segment-coin';

describe('resolveFunderJointSegmentCoin', () => {
  it('未触碰币种时保留已保存的 HOOD，不被表单里残留的 BTC 覆盖', () => {
    expect(resolveFunderJointSegmentCoin({
      assetType: 'crypto',
      formCoin: 'BTC',
      segmentCoin: 'HOOD',
      coinTouched: false,
    })).toBe('HOOD');
  });

  it('同一次保存中不同分段各自保留 CRCL / UNI', () => {
    const shared = { assetType: 'crypto', formCoin: 'BTC', coinTouched: false };
    expect(resolveFunderJointSegmentCoin({ ...shared, segmentCoin: 'CRCL' })).toBe('CRCL');
    expect(resolveFunderJointSegmentCoin({ ...shared, segmentCoin: 'UNI' })).toBe('UNI');
  });

  it('用户在当前分段主动改币种时采用表单新值', () => {
    expect(resolveFunderJointSegmentCoin({
      assetType: 'crypto',
      formCoin: 'eth',
      segmentCoin: 'HOOD',
      coinTouched: true,
    })).toBe('ETH');
  });

  it('股票分段固定为 CNY', () => {
    expect(resolveFunderJointSegmentCoin({
      assetType: 'stock',
      formCoin: 'BTC',
      segmentCoin: 'HOOD',
      coinTouched: true,
    })).toBe('CNY');
  });

  it('期权分段的合约币种优先', () => {
    expect(resolveFunderJointSegmentCoin({
      assetType: 'crypto_option',
      optionCoin: 'sol',
      formCoin: 'BTC',
      segmentCoin: 'HOOD',
      coinTouched: false,
    })).toBe('SOL');
  });

  it('没有任何币种来源时回退 BTC', () => {
    expect(resolveFunderJointSegmentCoin({ assetType: 'crypto' })).toBe('BTC');
  });

  it('触碰后表单值为空时仍回退已保存币种', () => {
    expect(resolveFunderJointSegmentCoin({
      assetType: 'crypto',
      formCoin: '',
      segmentCoin: 'CRCL',
      coinTouched: true,
    })).toBe('CRCL');
  });
});

describe('resolveFunderJointSegmentEditorCoin', () => {
  it('数字币分段水合时保留 CRCL，不能被期权默认 BTC 覆盖', () => {
    expect(resolveFunderJointSegmentEditorCoin({
      assetType: 'crypto',
      optionCoin: 'BTC',
      segmentCoin: 'CRCL',
    })).toBe('CRCL');
  });

  it('期权分段使用合约币种', () => {
    expect(resolveFunderJointSegmentEditorCoin({
      assetType: 'crypto_option',
      optionCoin: 'ETH',
      segmentCoin: 'CRCL',
    })).toBe('ETH');
  });

  it('股票分段固定为 CNY', () => {
    expect(resolveFunderJointSegmentEditorCoin({
      assetType: 'stock',
      segmentCoin: 'CRCL',
    })).toBe('CNY');
  });
});
