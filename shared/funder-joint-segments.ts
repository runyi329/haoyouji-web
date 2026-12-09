/**
 * 联合订单后续分段的数量上限。
 *
 * 历史实现曾把上限硬编码为 8 且直接 slice，导致第 10 段在保存时被静默截掉：
 * 接口返回成功，但客户端读回的快照里没有新段。这里改为明确上限，并在超限时
 * 返回可读错误，绝不再静默丢弃用户已经填写的分段。
 */
export const FUNDER_JOINT_ORDER_MAX_FOLLOWUP_SEGMENTS = 32;

/** 返回联合订单后续分段数量错误；未超限时返回 null。 */
export function getFunderJointOrderSegmentLimitError(count: number): string | null {
  if (!Number.isFinite(count) || count < 0) return '联合订单分段数量无效';
  if (count <= FUNDER_JOINT_ORDER_MAX_FOLLOWUP_SEGMENTS) return null;
  return `联合订单最多支持 ${FUNDER_JOINT_ORDER_MAX_FOLLOWUP_SEGMENTS} 个后续分段（共 ${FUNDER_JOINT_ORDER_MAX_FOLLOWUP_SEGMENTS + 1} 段），请先结清或删除旧分段后再添加`;
}

/**
 * 生成收益分成的展示文本。
 *
 * 该字段在数据库和前端都是“利润分成 50%”这类文本，不能按金额解析。
 * 历史联合分段曾因服务端误用金额校验而被清空，读取时可用类型和比例回填。
 */
export function buildFunderProfitShareCommissionShare(
  enabled: unknown,
  type: unknown,
  ratio: unknown,
): string {
  const isEnabled = enabled === true || enabled === 1 || enabled === '1';
  if (!isEnabled) return '';
  const normalizedRatio = String(ratio ?? '').trim();
  const typeLabel = type === 'coin' ? '利润分成' : '利息分成';
  return normalizedRatio ? `${typeLabel} ${normalizedRatio}%` : typeLabel;
}

/** 优先保留已保存文本；旧数据文本为空时，按开关、类型和比例回填。 */
export function resolveFunderProfitShareCommissionShare(
  commissionShare: unknown,
  enabled: unknown,
  type: unknown,
  ratio: unknown,
): string {
  const savedText = String(commissionShare ?? '').replace(/\s+/g, ' ').trim().slice(0, 64);
  return savedText || buildFunderProfitShareCommissionShare(enabled, type, ratio);
}
