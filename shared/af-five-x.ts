/**
 * 52号账本「5X」订单：前端展示与服务端结算共用的口径。
 * - 用户投入 amount，按 ×5 获得成交价值；不降档（收益权恒为100%），不生成赠单。
 * - 管理费：成交价值 × 年化12% ÷ 365 × 持有天数。
 * - 手续费：买入、卖出各按千分之一（买入按成交价值，卖出按实际卖出金额），在结算时从利润中扣除。
 * - 卖出结算：退还本金（订单金额）与利润两笔分开入账。
 */
export const AF_5X_ORDER_TYPE = "5X";
export const AF_5X_MULTIPLIER = 5;
/** 5X 市价买入仅在 ETH 时间元价低于该值时开放。 */
export const AF_5X_MARKET_PRICE_LIMIT = 1650;
export const AF_5X_MANAGEMENT_ANNUAL_RATE = 0.12;
export const AF_5X_HANDLING_RATE = 0.001;

export function isFiveXOrderType(value: unknown): boolean {
  return String(value ?? "").trim().toUpperCase() === AF_5X_ORDER_TYPE;
}

export function calcFiveXTradeValue(amount: number): number {
  return Number.isFinite(amount) && amount > 0 ? amount * AF_5X_MULTIPLIER : 0;
}

export function calcFiveXDailyFee(amount: number): number {
  return calcFiveXTradeValue(amount) * AF_5X_MANAGEMENT_ANNUAL_RATE / 365;
}

export function calcFiveXManagementFee(amount: number, holdDays: number): number {
  const days = Number.isFinite(holdDays) && holdDays > 0 ? holdDays : 0;
  return calcFiveXDailyFee(amount) * days;
}

/** 双向手续费：买入按成交价值（投入 × 5），卖出按实际卖出金额（数量 × 卖出价），各 0.1%。 */
export function calcFiveXHandlingFee(input: { amount: number; quantity: number; sellPrice: number }): number {
  const tradeValue = calcFiveXTradeValue(Number(input.amount) || 0);
  const sellNotional = Math.max(0, Number(input.quantity) || 0) * Math.max(0, Number(input.sellPrice) || 0);
  return tradeValue * AF_5X_HANDLING_RATE + sellNotional * AF_5X_HANDLING_RATE;
}

export interface FiveXSettlementInput {
  amount: number;
  quantity: number;
  buyPrice: number;
  sellPrice: number;
  holdDays: number;
}

export interface FiveXSettlement {
  tradeValue: number;
  dailyFee: number;
  managementFee: number;
  buyHandlingFee: number;
  sellHandlingFee: number;
  handlingFee: number;
  grossProfit: number;
  netProfit: number;
}

export function calcFiveXSettlement(input: FiveXSettlementInput): FiveXSettlement {
  const amount = Number(input.amount) || 0;
  const quantity = Number(input.quantity) || 0;
  const sellPrice = Number(input.sellPrice) || 0;
  const tradeValue = calcFiveXTradeValue(amount);
  const dailyFee = tradeValue * AF_5X_MANAGEMENT_ANNUAL_RATE / 365;
  const managementFee = calcFiveXManagementFee(amount, input.holdDays);
  const buyHandlingFee = tradeValue * AF_5X_HANDLING_RATE;
  const sellHandlingFee = Math.max(0, quantity) * Math.max(0, sellPrice) * AF_5X_HANDLING_RATE;
  const handlingFee = buyHandlingFee + sellHandlingFee;
  const grossProfit = quantity * (sellPrice - (Number(input.buyPrice) || 0));
  const netProfit = grossProfit - managementFee - handlingFee;
  return {
    tradeValue, dailyFee, managementFee, buyHandlingFee, sellHandlingFee,
    handlingFee, grossProfit, netProfit,
  };
}
