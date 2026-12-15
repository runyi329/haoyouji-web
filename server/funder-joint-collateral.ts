export type FunderCollateralShareMode = 'self' | 'none';

/**
 * 联合主段的共享选择可能保存在主订单字段或个人联合快照中。
 * 历史数据存在主订单为 self、快照主段为 none 的情况，两处任一为 self
 * 都按已选择共享处理，避免卡片显示共享担保却被弹窗排除。
 * 新的主段开关会同时回写主订单；关闭时两处一起变为 none。
 */
export function resolveFunderJointPrimaryCollateralShareMode(
  physicalOrder: { collateral_share_mode?: unknown } | null | undefined,
  snapshot: Record<string, unknown> | null | undefined,
  hasJointSegments: boolean,
): FunderCollateralShareMode {
  if (physicalOrder?.collateral_share_mode === 'self') return 'self';
  if (hasJointSegments && (snapshot?.joint_order_primary_collateral_share_mode === 'self'
    || snapshot?.collateral_share_mode === 'self')) return 'self';
  return 'none';
}
