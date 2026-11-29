import type { PortfolioCurrency } from './portfolio-instruments';

export interface StockTransferInput {
  ledgerId: 37;
  categoryId: number;
  lotId: number;
  fromUserId: number;
  toUserId: number;
  quantity: number;
  transferPrice: number;
  note?: string;
}
export interface StockTransferCreateInput extends StockTransferInput {
  requestId: string;
  previewToken: string;
}
export interface StockTransferPreview {
  previewToken: string;
  expiresAt: string;
  fromUserId: number;
  toUserId: number;
  fromName: string;
  toName: string;
  symbol: string;
  stockName: string;
  currency: PortfolioCurrency;
  quantity: number;
  transferPrice: number;
  effectiveAt: string;
  settlementDate: string;
  fromRemainingBefore: number;
  fromRemainingAfter: number;
  toRemainingBefore: number;
  toRemainingAfter: number;
  rawRealizedPnl: number;
  countedRealizedPnl: number;
  realizedPnlCny: number;
  fxRate: number;
  fxAsOf: string;
  warnings: string[];
}
export interface StockTransferRecord {
  id: number;
  requestId: string;
  ledgerId: 37;
  categoryId: number;
  lotId: number;
  fromUserId: number;
  toUserId: number;
  fromName: string;
  toName: string;
  symbol: string;
  stockName: string;
  currency: PortfolioCurrency;
  quantity: number;
  transferPrice: number;
  effectiveAt: string;
  settlementDate: string;
  rawRealizedPnl: number;
  countedRealizedPnl: number;
  rawRealizedPnlCny: number;
  countedRealizedPnlCny: number;
  fxRate: number;
  fxAsOf: string;
  note: string;
  createdBy: number;
}
export interface StockTransferHistory {
  schemaReady: boolean;
  canManage: boolean;
  records: StockTransferRecord[];
}
export interface StockTransferClosure {
  id: number;
  transferId: number;
  participationId: number;
  recipientParticipationId: number;
  lotId: number;
  fromUserId: number;
  toUserId: number;
  quantity: number;
  entryPrice: number;
  transferPrice: number;
  countedTransferPrice: number;
  entryCountedOffset: number;
  rawRealizedPnl: number;
  countedRealizedPnl: number;
  rawRealizedPnlCny: number;
  countedRealizedPnlCny: number;
  currency: PortfolioCurrency;
  fxRate: number;
  fxAsOf: string;
  effectiveAt: string;
  settlementDate: string;
}
