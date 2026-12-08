import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isCryptoPortfolioSymbol } from '../shared/portfolio-instruments';
import { VBT_DEX_SOURCE } from '../shared/crypto-dex-assets';

// 只提取实时数字币报价函数，避免导入数据库/扫描器入口；验证展示直连兜底与
// 交易核验默认路径的边界，防止一次共享目录悬挂再次让 R1 整页缺价。
const source = readFileSync(new URL('./ledger-stock-portfolio.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('core.ts', source, ts.ScriptTarget.Latest, true);
const functions = new Set(['toBeijingWallClockIso', 'toIso', 'beijingDate', 'freshCryptoQuote', 'getLiveCryptoQuotes']);
const variables = new Set(['liveCryptoQuoteFlights', 'CRYPTO_LIVE_QUOTE_MAX_AGE_MS',
  'CRYPTO_LIVE_QUOTE_TIMEOUT_MS', 'CRYPTO_LIVE_DIRECT_TIMEOUT_MS', 'CRYPTO_LIVE_FLIGHT_TAIL_MS']);
const text = ast.statements.filter((node) => {
  if (ts.isFunctionDeclaration(node) && node.name) return functions.has(node.name.text);
  if (ts.isVariableStatement(node)) {
    return node.declarationList.declarations.some((declaration) => (
      ts.isIdentifier(declaration.name) && variables.has(declaration.name.text)
    ));
  }
  return false;
}).map((node) => node.getFullText(ast)).join('\n');
const javascript = ts.transpileModule(text.replace(/\bexport\s+/g, ''), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;

const NOW = Date.parse('2026-12-07T00:00:00Z');
const BTC = 'CRYPTO:BTC-USDT';
const spot = {
  symbol: BTC, price: 110, currency: 'USDT', source: 'Gate.io',
  updatedAt: new Date(NOW).toISOString(), priceDate: '2026-12-07',
};

function setup() {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  const shared = vi.fn();
  const direct = vi.fn();
  const cached = vi.fn(() => null as any);
  const factory = new Function('isCryptoPortfolioSymbol', 'getCachedCryptoPortfolioQuote',
    'fetchCryptoPortfolioQuotes', 'fetchDirectCryptoPortfolioQuotes',
    'VBT_ASSET_CODE', 'VBT_DEX_SOURCE', 'VBT_LIVE_QUOTE_TTL_MS',
    `${javascript}\nreturn { getLiveCryptoQuotes, liveCryptoQuoteFlights };`);
  const core = factory(isCryptoPortfolioSymbol, cached, shared, direct, 'VBT', VBT_DEX_SOURCE, 30_000);
  return { core, shared, direct, cached };
}

afterEach(() => {
  vi.clearAllTimers();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('R1 live crypto display fallback', () => {
  it('共享批次悬挂时，展示路径用 Gate 精确交易对直连返回报价', async () => {
    const { core, shared, direct } = setup();
    shared.mockImplementation(() => new Promise(() => {}));
    direct.mockResolvedValue({ [BTC]: spot });
    const quotes = await core.getLiveCryptoQuotes([BTC], { directFallback: true });
    expect(quotes[BTC]).toMatchObject({ price: 110, providerSource: 'Gate.io' });
    expect(direct).toHaveBeenCalledWith([BTC], { allowStale: true });
    expect(shared).toHaveBeenCalledWith([BTC], { allowStale: true });
  });

  it('直连与共享批次都悬挂时，展示最多等待2.3秒加0.3秒尾部窗口', async () => {
    const { core, shared, direct } = setup();
    shared.mockImplementation(() => new Promise(() => {}));
    direct.mockImplementation(() => new Promise(() => {}));
    let finished = false;
    const pending = core.getLiveCryptoQuotes([BTC], { directFallback: true }).then((quotes: any) => {
      finished = true;
      return quotes;
    });
    await vi.advanceTimersByTimeAsync(2_599);
    expect(finished).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(await pending).toEqual({});
    // 共享批次仍在后台保温，其28秒总截止定时器会在截止后自行清理。
    await vi.advanceTimersByTimeAsync(27_400);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('未显式启用展示兜底时保持原交易核验行为，只等共享批次', async () => {
    const { core, shared, direct } = setup();
    shared.mockImplementation(() => new Promise(() => {}));
    direct.mockResolvedValue({ [BTC]: spot });
    let finished = false;
    const pending = core.getLiveCryptoQuotes([BTC]).then((quotes: any) => {
      finished = true;
      return quotes;
    });
    await vi.advanceTimersByTimeAsync(2_601);
    expect(finished).toBe(false);
    expect(direct).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(25_400);
    expect(await pending).toEqual({});
  });

  it('已有 fresh 缓存时不发起直连或共享请求', async () => {
    const { core, shared, direct, cached } = setup();
    cached.mockReturnValue(spot);
    expect(await core.getLiveCryptoQuotes([BTC], { directFallback: true })).toMatchObject({
      [BTC]: { price: 110, providerSource: 'Gate.io' },
    });
    expect(shared).not.toHaveBeenCalled();
    expect(direct).not.toHaveBeenCalled();
  });
});
