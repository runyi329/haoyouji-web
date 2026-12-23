import { finitePositive } from './usdt-cny-display';

export type FunderSettlementDraftInput = {
  interestEndDate?: string;
  settlementPrice?: string;
  settlementExchangeRate?: string;
  settlementOptionMarkPrice?: string;
};

/** Match the API decimal-string contract; keep an explicit zero, never infer one from blank. */
export function readFunderSettlementOptionMarkInput(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) && number >= 0 ? text : null;
}

/** Validate only confirmed input. A same-day empty option input still allows a server quote. */
export function getFunderSettlementDraftError(
  draft: FunderSettlementDraftInput,
  today: string,
  assetType: unknown,
): string | null {
  // 标的价与汇率均可留空：留空按确认那一刻的实时值；填写则必须为有效正数。
  if (draft.settlementPrice != null && draft.settlementPrice.trim() !== ''
    && finitePositive(draft.settlementPrice) === null) {
    return '结算价需为大于 0 的数字，或留空按当前价格';
  }
  if (draft.settlementExchangeRate != null && draft.settlementExchangeRate.trim() !== ''
    && finitePositive(draft.settlementExchangeRate) === null) {
    return 'USDT 兑人民币汇率需为大于 0 的数字，或留空按实时汇率';
  }
  if (assetType !== 'crypto_option') return null;
  const hasManualMark = typeof draft.settlementOptionMarkPrice === 'string'
    && draft.settlementOptionMarkPrice.trim() !== '';
  // 历史期权未填合约价时后端默认按 0（到期归零）；当天留空使用服务器报价。
  if (hasManualMark && readFunderSettlementOptionMarkInput(draft.settlementOptionMarkPrice) === null) {
    return '请填写有效的真实合约结算价（u/张，归零可填0），或留空';
  }
  return null;
}
