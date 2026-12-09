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
