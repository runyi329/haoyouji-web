import { describe, expect, it } from 'vitest';
import {
  FUNDER_JOINT_ORDER_MAX_FOLLOWUP_SEGMENTS,
  getFunderJointOrderSegmentLimitError,
} from '../shared/funder-joint-segments';

describe('联合订单分段上限', () => {
  it('允许已有 8 个后续段时继续添加第 10 段', () => {
    expect(getFunderJointOrderSegmentLimitError(8)).toBeNull();
    expect(getFunderJointOrderSegmentLimitError(9)).toBeNull();
  });

  it('允许到达上限本身', () => {
    expect(getFunderJointOrderSegmentLimitError(FUNDER_JOINT_ORDER_MAX_FOLLOWUP_SEGMENTS)).toBeNull();
  });

  it('超过上限时返回明确错误，而不是静默截断', () => {
    expect(getFunderJointOrderSegmentLimitError(FUNDER_JOINT_ORDER_MAX_FOLLOWUP_SEGMENTS + 1))
      .toContain('最多支持');
  });

  it('拒绝无效数量', () => {
    expect(getFunderJointOrderSegmentLimitError(-1)).toBe('联合订单分段数量无效');
    expect(getFunderJointOrderSegmentLimitError(Number.NaN)).toBe('联合订单分段数量无效');
  });
});
