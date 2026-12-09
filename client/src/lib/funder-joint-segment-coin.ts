/**
 * 联合订单分段保存时的币种解析。
 *
 * 历史问题：统一编辑器切换分段时，表单里的 coin 可能仍是上一段或新建段的默认 BTC。
 * 若保存时无条件使用 formCoin，就会把已经编辑好的 HOOD/CRCL/UNI 等分段批量改成 BTC。
 * 因此只有用户在当前分段明确改过币种时才采用 formCoin；否则优先保留该段已保存的 coin。
 */
export function resolveFunderJointSegmentCoin(input: {
  assetType?: string | null;
  optionCoin?: string | null;
  formCoin?: unknown;
  segmentCoin?: unknown;
  coinTouched?: boolean;
}): string {
  const assetType = String(input.assetType || '').trim().toLowerCase();
  if (assetType === 'stock') return 'CNY';
  const optionCoin = String(input.optionCoin || '').trim().toUpperCase();
  if (optionCoin) return optionCoin;
  const savedCoin = String(input.segmentCoin || '').trim().toUpperCase();
  const formCoin = String(input.formCoin || '').trim().toUpperCase();
  if (input.coinTouched) return formCoin || savedCoin || 'BTC';
  return savedCoin || formCoin || 'BTC';
}

/**
 * 统一编辑器切换到某个分段时，表单币种必须回到该段自身的资产。
 *
 * 历史问题：期权参数标准化会把非 BTC/ETH 的 fallback 归一到 BTC；
 * 水合时若优先读取 optionInfo.coin，CRCL/HOOD 等数字币分段会被显示成 BTC，
 * 实时试算便会用 BTC 价格计算，和订单卡的 CRCL 市值完全不一致。
 */
export function resolveFunderJointSegmentEditorCoin(input: {
  assetType?: string | null;
  optionCoin?: string | null;
  segmentCoin?: unknown;
  fallbackCoin?: string;
}): string {
  const assetType = String(input.assetType || '').trim().toLowerCase();
  if (assetType === 'stock') return 'CNY';
  const optionCoin = String(input.optionCoin || '').trim().toUpperCase();
  if (assetType === 'crypto_option') return optionCoin || 'BTC';
  const segmentCoin = String(input.segmentCoin || '').trim().toUpperCase();
  return segmentCoin || String(input.fallbackCoin || 'BTC').trim().toUpperCase() || 'BTC';
}
