import { z } from 'zod';
import type { Ledger37HoldingSource, Ledger37HoldingSourceId } from '../shared/ledger37-ai-holdings';
import seeds from './holding-source-screenshot-seeds.json';

const weight = z.number().finite().min(0).max(100);
const seedSchema = z.object({
  id: z.enum(['gates', 'soros']),
  // Validate the supplied timestamp itself, never compare static evidence against Date.now().
  capturedAt: z.string().datetime({ offset: true }),
  currentMarketValueUSD: z.string().regex(/^(?:0|[1-9]\d*)$/),
  previousMarketValueUSD: z.string().regex(/^(?:0|[1-9]\d*)$/),
  reportedCoreWeightPct: weight,
  holdings: z.array(z.object({
    symbol: z.string().regex(/^[A-Z][A-Z0-9.]{0,19}$/),
    weightPct: weight,
    shares: z.null(),
  }).strict()).length(10),
  industries: z.array(z.object({
    name: z.string().trim().min(1).max(100),
    weightPct: weight,
  }).strict()).min(1).max(20),
  notes: z.string().min(1).max(2000),
}).strict();
const CATALOG = {
  gates: { displayName: '比尔·盖茨持股', entityName: '比尔·盖茨 · 币安持仓资料' },
  soros: { displayName: '索罗斯持股', entityName: '乔治·索罗斯 · 币安持仓资料' },
} as const;

/** Reviewed user screenshot facts only: no SEC reconstruction, network, account data or inferred returns. */
export function normalizeScreenshotHoldingSeed(input: unknown): Ledger37HoldingSource {
  const result = seedSchema.safeParse(input);
  if (!result.success) throw new Error('截图持仓资料结构或单项权重无效');
  const seed = result.data;
  if (new Set(seed.holdings.map(row => row.symbol)).size !== seed.holdings.length) throw new Error('截图持仓资料证券重复');
  return {
    id: seed.id,
    ...CATALOG[seed.id],
    kind: 'disclosure',
    status: 'available',
    asOf: null,
    publishedAt: null,
    checkedAt: null,
    sourceUrl: null,
    description: '用户提供的币安App持仓简况截图资料，不是SEC正式披露，不代表本人私人账户或完整个人资产。',
    coverageNote: '只显示截图可见10项核心持仓，非完整个人资产，非实时持仓；股数与报告日期未提供，原文链接未提供。截图收到时间不是报告日期。比例按原资料展示，不重算、不归一化、不推算收益；不复制个人账户，不借用旧SEC股数。',
    holdings: seed.holdings.map(row => ({
      symbol: row.symbol,
      stockName: row.symbol,
      currency: 'USD',
      shares: null,
      weightPct: row.weightPct,
    })),
    snapshot: {
      provider: 'binance',
      capturedAt: seed.capturedAt,
      scope: 'core-holdings',
      currentMarketValueUSD: seed.currentMarketValueUSD,
      previousMarketValueUSD: seed.previousMarketValueUSD,
      reportedCoreWeightPct: seed.reportedCoreWeightPct,
      industries: seed.industries.map(row => ({ ...row })),
      notes: seed.notes,
    },
  };
}

const loaded: Ledger37HoldingSource[] = [];
for (const seed of seeds) {
  try {
    const source = normalizeScreenshotHoldingSeed(seed);
    if (!loaded.some(existing => existing.id === source.id)) loaded.push(source);
  } catch { /* One malformed static seed must not break R1 or any other holding source. */ }
}

/** Fresh DTOs on every read, including nested industries; private screenshot paths never enter DTOs. */
export function getScreenshotHoldingSources(): Ledger37HoldingSource[] {
  return loaded.map(source => ({
    ...source,
    holdings: source.holdings.map(row => ({ ...row })),
    snapshot: source.snapshot && {
      ...source.snapshot,
      industries: source.snapshot.industries.map(row => ({ ...row })),
    },
  }));
}

/** Overlay after the original/manual merge; preserve all non-target sources and their ordering. */
export function mergeScreenshotHoldingSources(base: Ledger37HoldingSource[]): Ledger37HoldingSource[] {
  const screenshots = getScreenshotHoldingSources();
  const replacements = new Map(screenshots.map(source => [source.id, source]));
  const seen = new Set<Ledger37HoldingSourceId>();
  const merged = base.flatMap(source => {
    const replacement = replacements.get(source.id);
    if (!replacement) return [source];
    if (seen.has(source.id)) return [];
    seen.add(source.id);
    return [replacement];
  });
  return [...merged, ...screenshots.filter(source => !seen.has(source.id))];
}
