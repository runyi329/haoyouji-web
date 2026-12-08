import type { D35ReadState } from "./miban-architecture-d35-read-state";

/**
 * 收货地址选择不是资金动作：只要列表已有一次成功读取的数据，就允许用户
 * 在后台刷新或刷新失败时继续选择；付款前仍会由结算流程重新校验地址。
 */
export function canUseAddressForSelection(state: D35ReadState): boolean {
  return state.hasVerifiedData && state.kind !== "failed";
}
