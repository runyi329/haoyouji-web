import type { Ledger37AiProjectStatsRow } from './ledger37-ai-project-stats';

export type Ledger37AiProjectOwnerMember = {
  userId: number;
  username: string;
  displayName: string;
  avatar: string | null;
  /** A former member retained because a real historical participation still exists. */
  historical?: boolean;
};

export type Ledger37AiProjectOwnershipRow = Ledger37AiProjectStatsRow & {
  participationId: number;
  userId: number;
  startDate: string | null;
  pauseDate: string | null;
  closedDate: string | null;
  closedQuantity: string | null;
  lotInitialQuantity: string | null;
  lotOpenedDate: string | null;
  /** Raw personal floating P/L: remaining quantity × (personal entry price − market price). */
  marketPrice?: string | null;
  floatingPnl?: string | null;
  realizedPnl?: string | null;
  /** Per-sale frozen CNY, never retranslated using today's exchange rate. */
  realizedPnlCny?: string | null;
  /** Closed quantity × actual sale price, converted per immutable sale-event FX. */
  closedMarketValueCny?: string | null;
  pnlAsOf?: string | null;
  pnlSource?: string | null;
  fxLockedAt?: string | null;
};

/** Physical lot evidence, independent of user allocations; P/L follows market minus entry. */
export type Ledger37AiProjectStockRow = Ledger37AiProjectStatsRow & {
  marketPrice?: string | null;
  floatingPnl?: string | null;
  realizedPnl?: string | null;
  realizedPnlCny?: string | null;
  closedMarketValueCny?: string | null;
  pnlAsOf?: string | null;
  pnlSource?: string | null;
  fxLockedAt?: string | null;
};

export type Ledger37AiProjectOwnershipResult = {
  ledgerId: 37;
  checkedAt: string;
  members: Ledger37AiProjectOwnerMember[];
  rows: Ledger37AiProjectOwnershipRow[];
  /** Only supplied by the authorized enriched reader; never reconstructed from users. */
  stockRows?: Ledger37AiProjectStockRow[];
};
