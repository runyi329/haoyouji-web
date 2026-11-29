import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

// 只执行从真实页面AST提取的表达式/回调；不导入页面、不启动服务、不接触网络或数据库。
const source = readFileSync(new URL('../pages/LedgerAAInitialBalance.tsx', import.meta.url), 'utf8');
const ast = ts.createSourceFile('LedgerAAInitialBalance.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const compilerOptions = { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS };
function findNode<T extends ts.Node>(predicate: (node: ts.Node) => boolean): T {
  let found: ts.Node | undefined;
  function visit(node: ts.Node) {
    if (!found && predicate(node)) found = node;
    if (!found) ts.forEachChild(node, visit);
  }
  visit(ast);
  if (!found) throw new Error('页面缺少预期的AST节点');
  return found as T;
}
function actualExpression(name: string, scope: Record<string, unknown> = {}) {
  const declaration = findNode<ts.VariableDeclaration>(node => ts.isVariableDeclaration(node)
    && ts.isIdentifier(node.name) && node.name.text === name);
  if (!declaration.initializer) throw new Error(`缺少 ${name} initializer`);
  return evaluate(declaration.initializer, scope);
}
function evaluate(node: ts.Node, scope: Record<string, unknown>) {
  const js = ts.transpileModule(`const actual = ${node.getText(ast)};`, { compilerOptions }).outputText;
  return new Function(...Object.keys(scope), `${js}\nreturn actual;`)(...Object.values(scope));
}
function attribute(opening: ts.JsxOpeningElement | ts.JsxSelfClosingElement, name: string) {
  const attr = opening.attributes.properties.find(node => ts.isJsxAttribute(node) && node.name.getText(ast) === name) as ts.JsxAttribute | undefined;
  if (!attr || !attr.initializer || !ts.isJsxExpression(attr.initializer) || !attr.initializer.expression) throw new Error(`缺少 JSX ${name}`);
  return attr.initializer.expression;
}
function inputWithValue(value: string) {
  return findNode<ts.JsxSelfClosingElement>(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'input'
    && node.attributes.properties.some(attr => ts.isJsxAttribute(attr) && attr.name.getText(ast) === 'value'
      && attr.initializer?.getText(ast) === `{${value}}`));
}
const priceInput = inputWithValue('inlineEntryPrice');
const amountInput = findNode<ts.JsxSelfClosingElement>(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'input'
  && node.attributes.properties.some(attr => ts.isJsxAttribute(attr) && attr.name.getText(ast) === 'value'
    && attr.initializer?.getText(ast).includes('inlineAmount')));
const formatNumber = (value: number, digits = 2) => Number(value || 0).toLocaleString('zh-CN', { maximumFractionDigits: digits });
const formatDraftNumber = (value: number) => Number.isFinite(value) ? String(Number(value.toFixed(2))) : '';
const normalizeQuantity = (value: number) => value;
const hasQuantity = (value: number) => value > 0.00000001;
const day = '2026-11-01';
const realDraft = (entryPrice = '12', percentage = '33') => ({ entryPrice, percentage, amount: '399.9996', startDate: day, pauseDate: '' });
const observationDraft = () => ({ enabled: true, quantity: '15', entryPrice: '10', startDate: day, pauseDate: '' });

function harness(options: { count?: number; failRealAt?: number; failObservationAt?: number; refetchFails?: boolean; invalidateFails?: boolean; isDev?: boolean } = {}) {
  const members = Array.from({ length: options.count ?? 1 }, (_, i) => ({ userId: 101 + i, name: `成员${101 + i}` }));
  const lot: any = {
    id: 7, stockName: '样例股票', symbol: 'AAPL', status: 'open', currentQuantity: 100,
    unitCost: 10, openingReferencePrice: 10, actualTradedAt: day,
    participations: members.map(member => ({ userId: member.userId, remainingQuantity: 33.3333, entryPrice: 10, closedQuantity: 0, startDate: day, pauseDate: '' })),
    observations: [],
  };
  const matrix = { canEdit: true, lot, members };
  const state = {
    real: Object.fromEntries(members.map(member => [`7:${member.userId}`, realDraft()])) as Record<string, any>,
    observation: {} as Record<string, any>,
    saving: new Set<number>(),
  };
  const events: string[] = [];
  const setStockParticipationMutation = { mutateAsync: vi.fn(async (row: any) => {
    events.push(`real:${row.targetUserId}`);
    if (setStockParticipationMutation.mutateAsync.mock.calls.length === options.failRealAt) throw new Error('真实写入失败');
    return { success: true };
  }) };
  const setStockObservationMutation = { mutateAsync: vi.fn(async (row: any) => {
    events.push(`observation:${row.targetUserId}`);
    if (setStockObservationMutation.mutateAsync.mock.calls.length === options.failObservationAt) throw new Error('观察写入失败');
    return { success: true };
  }) };
  const refetchStockParticipationMatrix = vi.fn(async () => {
    events.push('refetch');
    if (options.refetchFails) throw new Error('刷新失败');
    return { data: matrix, isError: false };
  });
  const queryClient = { invalidateQueries: vi.fn(async (_options: any) => {
    events.push('invalidate');
    if (options.invalidateFails) throw new Error('失效失败');
  }) };
  const finishStockLotEditing = vi.fn();
  const discardStockLotDrafts = vi.fn();
  const onStockAllocationSaved = vi.fn(async () => { events.push('parent-refresh'); });
  const toast = { error: vi.fn(), info: vi.fn(), success: vi.fn(), warning: vi.fn() };
  const confirm = vi.fn((_message: string) => true);
  const scope: Record<string, any> = {
    matrix, lot, globalClosed: false, isSaving: false, lotId: 7, lotNumber: '01',
    stockParticipationDrafts: state.real, stockObservationDrafts: state.observation,
    getStockObservationFallback: (_lot: any, userId: number) => lot.observations.find((row: any) => row.userId === userId)
      ?? { enabled: false, quantity: '33.3333', entryPrice: '10', startDate: day, pauseDate: '' },
    dateInputValue: (value: any) => String(value ?? '').slice(0, 10),
    cnyMultiplier: 7, isCrypto: false, quantityDigits: 4, quantityUnit: '股', nativeCurrency: 'USD', stockInputSymbol: '$',
    isLocalHotPreview: options.isDev ?? false, activeStockParticipationCategoryId: 88,
    isLedger37AiReadonlyView: () => false, normalizeQuantity, hasQuantity,
    isValidCryptoPortfolioQuantity: (value: number) => value > 0 && value <= 1e9,
    portfolioDisplaySymbol: (symbol: string) => symbol, formatNumber, toast, window: { confirm },
    setStockParticipationMutation, setStockObservationMutation, refetchStockParticipationMatrix, queryClient,
    setSavingStockLots: (update: any) => { state.saving = update(state.saving); },
    setStockParticipationDrafts: (update: any) => { state.real = update(state.real); },
    setStockObservationDrafts: (update: any) => { state.observation = update(state.observation); },
    finishStockLotEditing, discardStockLotDrafts, onStockAllocationSaved,
  };
  return { lot, matrix, members, state, scope, events, toast, confirm, setStockParticipationMutation, setStockObservationMutation,
    refetchStockParticipationMatrix, queryClient, finishStockLotEditing, discardStockLotDrafts, onStockAllocationSaved,
    save: () => actualExpression('startLotSave', scope)() };
}

function priceScope(percentageChanged = false, currentQuantity = 33.3333, cnyMultiplier = 7) {
  const setStockParticipationDraft = vi.fn();
  const setStockObservationDraft = vi.fn();
  return {
    isObservationMode: false, savedEntryPrice: 10, maxPercentage: 100,
    draft: realDraft('10', percentageChanged ? '40' : '33'), percentageChanged,
    lot: { currentQuantity: 100 }, currentQuantity, cnyMultiplier, normalizeQuantity, formatDraftNumber,
    draftKey: '7:101', fallbackDraft: realDraft('10'), observationFallback: observationDraft(),
    setStockParticipationDraft, setStockObservationDraft,
  };
}

describe('个人入场价明确入口与既有锁定（页面AST）', () => {
  it('页面语法完整，真实价/观察价有可见标签与可访问名称，紧凑价框保留', () => {
    expect((ast as any).parseDiagnostics).toEqual([]);
    expect(attribute(priceInput, 'aria-label').getText(ast)).toContain('的个人入场价');
    expect(attribute(priceInput, 'aria-label').getText(ast)).toContain('的观察买入价');
    expect(attribute(priceInput, 'disabled').getText(ast)).toBe('isInlineReadonly');
    expect(source).toContain("{isObservationMode ? '观察买入价' : '个人入场价'}</span>");
    expect(source).toContain('flex h-11 w-full min-w-0 items-center overflow-hidden');
    expect(source).not.toContain('的真实买入价');
  });

  it('账户价与独立个人价提示仅管理权限显示', () => {
    expect(source).toContain("{matrix.canEdit ? '账户买入价' : '开仓均价'}");
    expect(source).toContain('{matrix.canEdit && <p className="text-[10px] text-gray-500">个人入场价可与上方账户买入价不同，不影响原订单');
  });

  it('普通持有成员不需先点击批次编辑即可看到入口；已卖出/转让/多段/观察/只读不开放', () => {
    const base = { isObservationMode: false, hasQuantity, currentQuantity: 33.3333, globalClosed: false,
      hasSoldHistory: false, hasTransferHistory: false, matrix: { canEdit: true }, isSaving: false, isLedger37AiReadonlyView: () => false };
    expect(actualExpression('canEditPersonalEntryPrice', base)).toBe(true);
    for (const patch of [
      { isObservationMode: true }, { currentQuantity: 0 }, { globalClosed: true }, { hasSoldHistory: true },
      { hasTransferHistory: true }, { matrix: { canEdit: false } }, { isSaving: true }, { isLedger37AiReadonlyView: () => true },
    ]) expect(actualExpression('canEditPersonalEntryPrice', { ...base, ...patch })).toBe(false);
    expect(actualExpression('hasTransferHistory', { participation: { hasMultipleSegments: true } })).toBe(true);
    expect(actualExpression('hasTransferHistory', { participation: { hasTransferHistory: true } })).toBe(true);
  });

  it('姓名旁入口调用原startStockLotEditing并定位成员，render完成后聚焦同一输入', () => {
    expect(source).toContain('{canEditPersonalEntryPrice && !isEditing && <button');
    const button = findNode<ts.JsxOpeningElement>(node => ts.isJsxOpeningElement(node) && node.tagName.getText(ast) === 'button'
      && node.attributes.properties.some(attr => ts.isJsxAttribute(attr) && attr.name.getText(ast) === 'aria-label'
        && attr.initializer?.getText(ast).includes('修改${member.name}的个人入场价')));
    const startStockLotEditing = vi.fn();
    const setStockEntryPriceFocusKey = vi.fn();
    evaluate(attribute(button, 'onClick'), { startStockLotEditing, setStockEntryPriceFocusKey, lotId: 7, draftKey: '7:101' })();
    expect(startStockLotEditing).toHaveBeenCalledWith(7);
    expect(setStockEntryPriceFocusKey).toHaveBeenCalledWith('7:101');
    const input = { focus: vi.fn(), select: vi.fn(), disabled: false };
    const ref = { current: {} as Record<string, any> };
    evaluate(attribute(priceInput, 'ref'), { stockEntryPriceInputsRef: ref, draftKey: '7:101' })(input);
    const effect = findNode<ts.CallExpression>(node => ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect'
      && node.arguments[0]?.getText(ast).includes('input.focus()'));
    evaluate(effect.arguments[0], { stockEntryPriceInputsRef: ref, stockEntryPriceFocusKey: '7:101', setStockEntryPriceFocusKey })();
    expect(input.focus).toHaveBeenCalledOnce();
    expect(input.select).toHaveBeenCalledOnce();
    input.disabled = true;
    evaluate(effect.arguments[0], { stockEntryPriceInputsRef: ref, stockEntryPriceFocusKey: '7:101', setStockEntryPriceFocusKey })();
    expect(input.focus).toHaveBeenCalledOnce();
    const editing = actualExpression('startStockLotEditing', {
      captureStockLotEditOrder: vi.fn(), setExpandedStockLots: (update: any) => expect(update(new Set())).toEqual(new Set([7])),
      setEditingStockLots: (update: any) => expect(update(new Set())).toEqual(new Set([7])),
    });
    editing(7);
  });
});

describe('成员分配紧凑对齐布局（页面AST）', () => {
  function markedElement(name: string, value?: string) {
    return findNode<ts.JsxElement>(node => ts.isJsxElement(node)
      && node.openingElement.attributes.properties.some(attr => ts.isJsxAttribute(attr)
        && attr.name.getText(ast) === name && (value === undefined || attr.initializer?.getText(ast) === JSON.stringify(value))));
  }
  function classes(element: ts.JsxElement) {
    return element.openingElement.attributes.properties.find(attr => ts.isJsxAttribute(attr)
      && attr.name.getText(ast) === 'className')?.getText(ast) ?? '';
  }
  it('两组字段使用同样的三等分网格与间距，日期和价格框均为同高而非固定窄宽', () => {
    const dates = markedElement('data-stock-member-fields', 'entry-dates');
    const values = markedElement('data-stock-member-fields', 'quantity-amount-share');
    for (const element of [dates, values]) {
      expect(classes(element)).toContain('grid-cols-3');
      expect(classes(element)).toContain('gap-1.5');
      expect(element.getText(ast)).not.toMatch(/\bw-20\b|\bh-7\b/);
    }
    expect(dates.children.filter(ts.isJsxElement)).toHaveLength(3);
    expect(dates.getText(ast)).toContain('>开始日期</span>');
    expect(dates.getText(ast)).toContain('>暂停日期</span>');
    expect(dates.getText(ast).match(/h-11 w-full min-w-0/g)).toHaveLength(3);
  });
  it('姓名可截断，工具栏不换行，开关和可见性按钮同高', () => {
    const header = markedElement('data-stock-member-header');
    expect(classes(header)).toContain('min-h-7');
    expect(classes(header)).not.toContain('flex-wrap');
    expect(header.getText(ast)).toContain('min-w-0 flex-1 truncate');
    expect(header.getText(ast)).toContain('flex h-7 w-7 shrink-0');
  });
  it('个人价、观察数量、人民币金额及百分比数字居中，真实币数居中且保留比例符号', () => {
    for (const input of [priceInput, amountInput, inputWithValue('observationDraft.quantity'), inputWithValue('inlinePercentage')]) {
      const className = input.attributes.properties.find(attr => ts.isJsxAttribute(attr)
        && attr.name.getText(ast) === 'className')?.getText(ast) ?? '';
      expect(className).toContain('text-center');
      expect(className).not.toContain('text-right');
    }
    expect(classes(markedElement('data-stock-member-quantity'))).toContain('justify-center');
    expect(markedElement('data-stock-member-fields', 'quantity-amount-share').getText(ast)).toContain('>%</span>');
  });
  it('加减按钮使用加宽的响应式触控区域和14px符号，同一行字段保持44px高度', () => {
    const row = markedElement('data-stock-member-fields', 'quantity-amount-share').getText(ast);
    for (const label of ['减少比例', '增加比例']) {
      const button = findNode<ts.JsxOpeningElement>(node => ts.isJsxOpeningElement(node) && node.tagName.getText(ast) === 'button'
        && node.attributes.properties.some(attr => ts.isJsxAttribute(attr) && attr.name.getText(ast) === 'aria-label'
          && attr.initializer?.getText(ast) === JSON.stringify(label)));
      const className = button.attributes.properties.find(attr => ts.isJsxAttribute(attr)
        && attr.name.getText(ast) === 'className')?.getText(ast) ?? '';
      expect(className).toContain('w-6');
      expect(className).toContain('min-[360px]:w-7');
      expect(className).toContain('min-[400px]:w-8');
      expect(className).toContain('touch-manipulation');
      expect(className).not.toContain('w-4');
    }
    expect(row).toContain('<Minus size={14} />');
    expect(row).toContain('<Plus size={14} />');
    expect(row).not.toContain('h-8 w-full');
  });
  it('转让入口位于字段下方的同排操作网格，compact保留原保护与刷新回调', () => {
    const actions = markedElement('data-stock-member-actions');
    expect(classes(actions)).toContain('grid-cols-[auto_minmax(0,1fr)]');
    expect(actions.getText(ast)).toContain('StockParticipationTransfer compact ledgerId={37}');
    expect(actions.getText(ast)).toContain('剩余 ${formatNumber(remainingDraftPercentage');
    expect(actions.getText(ast)).toContain('disabled={globalClosed || isEditing || isSaving || isLocalHotPreview');
    expect(actions.getText(ast)).toContain('await refetchStockParticipationMatrix()');
    expect(actions.getText(ast)).toContain('finishStockLotEditing(lotId, true)');
    const row = markedElement('data-stock-member-row');
    expect(row.getText(ast).indexOf('data-stock-member-actions')).toBeGreaterThan(row.getText(ast).indexOf('quantity-amount-share'));
  });
});

describe('分配编辑切换到转让（实际页面AST）', () => {
  function prepare(options: { real?: Record<string, unknown>; observation?: Record<string, unknown>; editing?: boolean; saving?: boolean; allowed?: boolean; viewing?: boolean; answer?: boolean } = {}) {
    const finishStockLotEditing = vi.fn();
    const confirm = vi.fn((_message: string) => options.answer ?? true);
    const fn = actualExpression('prepareStockLotTransfer', {
      ledgerId: 37, canAccess: options.allowed ?? true,
      isLedger37AiReadonlyView: () => options.viewing ?? false,
      savingStockLots: new Set(options.saving ? [7] : []), editingStockLots: new Set(options.editing === false ? [] : [7]),
      stockParticipationDrafts: options.real ?? {}, stockObservationDrafts: options.observation ?? {},
      finishStockLotEditing, window: { confirm }, toast: { info: vi.fn() },
    });
    return { fn, finishStockLotEditing, confirm };
  }
  it('未修改分配时点击转让直接退出编辑，不保存也不要求无意义确认', () => {
    const h = prepare();
    expect(h.fn(7)).toBe(true);
    expect(h.finishStockLotEditing).toHaveBeenCalledWith(7, true);
    expect(h.confirm).not.toHaveBeenCalled();
  });
  it('仅本批次真实/观察草稿需要确认，取消不退出、不丢稿', () => {
    for (const options of [{ real: { '7:101': realDraft() } }, { observation: { '7:101': observationDraft() } }]) {
      const h = prepare({ ...options, answer: false });
      expect(h.fn(7)).toBe(false);
      expect(h.confirm).toHaveBeenCalledOnce();
      expect(h.confirm.mock.calls[0][0]).toContain('不会自动保存分配或执行转让');
      expect(h.finishStockLotEditing).not.toHaveBeenCalled();
    }
    const other = prepare({ real: { '8:101': realDraft() }, observation: { '8:101': observationDraft() } });
    expect(other.fn(7)).toBe(true);
    expect(other.confirm).not.toHaveBeenCalled();
  });
  it('确认放弃后才退出，权限/代看/正在保存时不切换；已退出不重复清稿', () => {
    const accepted = prepare({ real: { '7:101': realDraft() } });
    expect(accepted.fn(7)).toBe(true);
    expect(accepted.finishStockLotEditing).toHaveBeenCalledWith(7, true);
    for (const options of [{ saving: true }, { allowed: false }, { viewing: true }]) {
      const h = prepare(options);
      expect(h.fn(7)).toBe(false);
      expect(h.finishStockLotEditing).not.toHaveBeenCalled();
      expect(h.confirm).not.toHaveBeenCalled();
    }
    const exited = prepare({ editing: false });
    expect(exited.fn(7)).toBe(true);
    expect(exited.finishStockLotEditing).not.toHaveBeenCalled();
  });
  it('转让使用真实整笔余量和独立汇率，准备操作不执行任何保存接口', () => {
    const transfer = findNode<ts.JsxSelfClosingElement>(node => ts.isJsxSelfClosingElement(node)
      && node.tagName.getText(ast) === 'StockParticipationTransfer').getText(ast);
    expect(transfer).toContain('totalQuantity={Number(lot.currentQuantity || 0)}');
    expect(transfer).toContain('cnyRate={isCrypto ? cashRate');
    expect(transfer).toContain('onBeforeExpand={() => prepareStockLotTransfer(lotId)}');
    expect(transfer).toContain('disabledReason={globalClosed');
    expect(prepare().fn.toString()).not.toMatch(/mutate|startLotSave|fetch\s*\(|localStorage|7\.2/);
  });
  it('接收人原持仓传入当前批次已保存分段，不采用比例草稿或观察配额', () => {
    const transfer = findNode<ts.JsxSelfClosingElement>(node => ts.isJsxSelfClosingElement(node)
      && node.tagName.getText(ast) === 'StockParticipationTransfer');
    const expression = attribute(transfer, 'recipientHoldings');
    expect(expression.getText(ast)).toBe('lot.participations');
    const original = [{ userId: 102, remainingQuantity: 10, entryPrice: 90,
      segments: [{ id: 1, remainingQuantity: 10, entryPrice: 90, startDate: '2026-11-01' }] }];
    expect(evaluate(expression, { lot: { participations: original },
      stockParticipationDrafts: { '7:102': { percentage: '99', entryPrice: '1000' } },
      stockObservationDrafts: { '7:102': { enabled: true, quantity: '9999' } } })).toBe(original);
    expect(evaluate(expression, { lot: { participations: [] } })).toEqual([]);
    expect(expression.getText(ast)).not.toMatch(/Draft|observation|unitCost|openingReferencePrice/);
  });
});

describe('真实价格金额数量联动（执行实际onChange/onBlur）', () => {
  it('仅改价使用33.3333真实余量，不按舍入33%计算，patch不写percentage', () => {
    const scope = priceScope();
    evaluate(attribute(priceInput, 'onChange'), scope)({ target: { value: '12' } });
    expect(scope.setStockParticipationDraft).toHaveBeenCalledWith('7:101', { entryPrice: '12', amount: '2800' }, scope.fallbackDraft);
    expect(scope.setStockParticipationDraft.mock.calls[0][1]).not.toHaveProperty('percentage');
  });
  it('比例确实改为40%才用40股；极小余量显示0%也不归零金额', () => {
    const changed = priceScope(true);
    evaluate(attribute(priceInput, 'onChange'), changed)({ target: { value: '12' } });
    expect(changed.setStockParticipationDraft.mock.calls[0][1].amount).toBe('3360');
    const tiny = { ...priceScope(false, 0.12345678, 1), draft: realDraft('10', '') };
    evaluate(attribute(priceInput, 'onChange'), tiny)({ target: { value: '12' } });
    expect(tiny.setStockParticipationDraft.mock.calls[0][1].amount).toBe('1.48');
  });
  it('观察改价只重算观察金额，不创建真实草稿', () => {
    const scope = { ...priceScope(), isObservationMode: true };
    evaluate(attribute(priceInput, 'onChange'), scope)({ target: { value: '12' } });
    expect(scope.setStockObservationDraft).toHaveBeenCalledWith('7:101', { entryPrice: '12', amount: undefined }, scope.observationFallback);
    expect(scope.setStockParticipationDraft).not.toHaveBeenCalled();
  });
  it('价格改动后点入金额再失焦不写入舍入percentage', () => {
    const scope = { ...priceScope(), isCrypto: false, cashRate: 1, draftEntryPrice: 12, allocationBaseAmount: 8400 };
    evaluate(attribute(amountInput, 'onBlur'), scope)({ currentTarget: { value: '2800' } });
    expect(scope.setStockParticipationDraft.mock.calls[0][1]).toEqual({ amount: '2800' });
  });
});

describe('个人价批次保存、原币确认与部分成功（实际startLotSave）', () => {
  it('价格修改保持原remaining、原draft比例，确认列姓名旧新价数量与原币差额', async () => {
    const h = harness();
    const before = JSON.stringify(h.state.real);
    await h.save();
    expect(h.setStockParticipationMutation.mutateAsync).toHaveBeenCalledWith({ ledgerId: 37, categoryId: 88, lotId: 7,
      targetUserId: 101, quantity: 33.3333, entryPrice: 12, startDate: undefined, pauseDate: undefined });
    expect(JSON.stringify(h.state.real)).toBe(before);
    const message = h.confirm.mock.calls[0][0];
    expect(message).toContain('成员101：$10 → $12');
    expect(message).toContain('数量不变：33.3333 股');
    expect(message).toContain('+66.6666 USD');
    expect(message).toContain('不引用日结、不换算汇率');
    expect(message).toContain('不影响原订单');
    expect(h.lot.unitCost).toBe(10);
    expect(h.queryClient.invalidateQueries).toHaveBeenCalledOnce();
    expect(h.refetchStockParticipationMatrix).toHaveBeenCalledOnce();
    expect(h.finishStockLotEditing).toHaveBeenCalledWith(7);
    expect(h.discardStockLotDrafts).toHaveBeenCalledWith(7);
  });
  it('仅改价不提交矩阵展示回退日期，显式改日期或清除暂停才提交对应字段', async () => {
    const priceOnly = harness();
    priceOnly.lot.participations[0].storedStartDate = '';
    await priceOnly.save();
    expect(priceOnly.setStockParticipationMutation.mutateAsync.mock.calls[0][0].startDate).toBeUndefined();
    expect(priceOnly.lot.participations[0].storedStartDate).toBe('');
    const dates = harness();
    dates.lot.participations[0].pauseDate = '2026-11-10';
    dates.state.real['7:101'] = { ...realDraft(), startDate: '2026-11-02', pauseDate: '' };
    await dates.save();
    expect(dates.setStockParticipationMutation.mutateAsync.mock.calls[0][0]).toMatchObject({ startDate: '2026-11-02', pauseDate: '' });
  });
  it('确认取消发生于任何mutation之前，保留草稿且不刷新、不结束编辑', async () => {
    const h = harness();
    h.confirm.mockReturnValue(false);
    await h.save();
    expect(h.setStockParticipationMutation.mutateAsync).not.toHaveBeenCalled();
    expect(h.setStockObservationMutation.mutateAsync).not.toHaveBeenCalled();
    expect(h.queryClient.invalidateQueries).not.toHaveBeenCalled();
    expect(h.discardStockLotDrafts).not.toHaveBeenCalled();
    expect(h.finishStockLotEditing).not.toHaveBeenCalled();
    expect(h.state.real['7:101'].entryPrice).toBe('12');
    expect(h.state.saving.size).toBe(0);
  });
  it('个人价空白/零/非有限值不得静默回退旧价；不写入不结束编辑，保留输入草稿', async () => {
    for (const value of ['', ' ', '0', '-1', 'NaN', 'Infinity']) {
      const h = harness();
      h.state.real['7:101'] = realDraft(value);
      await h.save();
      expect(h.toast.error).toHaveBeenCalledWith(expect.stringContaining('个人入场价不能为空且必须大于 0'));
      expect(h.confirm).not.toHaveBeenCalled();
      expect(h.setStockParticipationMutation.mutateAsync).not.toHaveBeenCalled();
      expect(h.setStockObservationMutation.mutateAsync).not.toHaveBeenCalled();
      expect(h.finishStockLotEditing).not.toHaveBeenCalled();
      expect(h.discardStockLotDrafts).not.toHaveBeenCalled();
      expect(h.state.real['7:101'].entryPrice).toBe(value);
    }
  });
  it('与份额修改并存时明确另有数量调整，差额仍按原remaining预览', async () => {
    const h = harness();
    h.state.real['7:101'] = realDraft('12', '40');
    await h.save();
    expect(h.setStockParticipationMutation.mutateAsync.mock.calls[0][0].quantity).toBe(40);
    expect(h.confirm.mock.calls[0][0]).toContain('另有份额调整：33.3333 → 40 股');
    expect(h.confirm.mock.calls[0][0]).toContain('+66.6666 USD');
  });
  it('价格下降原币差额为负；金额汇率不可用也不影响原币确认', async () => {
    const h = harness();
    h.state.real['7:101'] = realDraft('8');
    h.scope.cnyMultiplier = NaN;
    await h.save();
    expect(h.confirm.mock.calls[0][0]).toContain('-66.6666 USD');
    expect(h.setStockParticipationMutation.mutateAsync.mock.calls[0][0].quantity).toBe(33.3333);
  });
  it('AI失效精确匹配全query家族，不按category/user输入限制也不刷新其他家族', async () => {
    const h = harness();
    await h.save();
    const invalidation = h.queryClient.invalidateQueries.mock.calls[0][0];
    expect(Object.keys(invalidation)).toEqual(['predicate']);
    for (const input of [undefined, { ledgerId: 37 }, { categoryId: 77 }, { targetUserId: 909 }]) {
      expect(invalidation.predicate({ queryKey: [['ledger', 'getMyLedger37AiStockPool'], { input }] })).toBe(true);
    }
    for (const path of [['ledger', 'getMyLedger37AiStockPool', 'nested'], ['other', 'getMyLedger37AiStockPool'], ['ledger', 'getMyStockTagOverview'], 'ledger.getMyLedger37AiStockPool']) {
      expect(invalidation.predicate({ queryKey: [path] })).toBe(false);
    }
  });
  it('多人全成功在最后一次写入之后仅统一刷新一次', async () => {
    const h = harness({ count: 2 });
    await h.save();
    expect(h.events).toEqual(['real:101', 'real:102', 'refetch', 'invalidate', 'parent-refresh']);
    expect(h.toast.success).toHaveBeenCalledOnce();
  });
  it('中途失败刷新已成功行，保留未写入及其他lot草稿和编辑状态，不报全成功', async () => {
    const h = harness({ count: 3, failRealAt: 2 });
    h.state.real['8:101'] = realDraft('99');
    h.state.observation['8:101'] = observationDraft();
    await h.save();
    expect(h.events).toEqual(['real:101', 'real:102', 'refetch', 'invalidate']);
    expect(h.state.real['7:101']).toBeUndefined();
    expect(h.state.real['7:102'].entryPrice).toBe('12');
    expect(h.state.real['7:103'].entryPrice).toBe('12');
    expect(h.state.real['8:101'].entryPrice).toBe('99');
    expect(h.state.observation['8:101']).toBeDefined();
    expect(h.toast.success).not.toHaveBeenCalled();
    expect(h.toast.warning).toHaveBeenCalledWith(expect.stringContaining('其余未保存'));
    expect(h.finishStockLotEditing).not.toHaveBeenCalled();
    expect(h.discardStockLotDrafts).not.toHaveBeenCalled();
    expect(h.onStockAllocationSaved).not.toHaveBeenCalled();
    expect(h.state.saving.size).toBe(0);
  });
  it('首行失败没有已知写入不假刷新或丢草稿', async () => {
    const h = harness({ failRealAt: 1 });
    await h.save();
    expect(h.queryClient.invalidateQueries).not.toHaveBeenCalled();
    expect(h.refetchStockParticipationMatrix).not.toHaveBeenCalled();
    expect(h.state.real['7:101']).toBeDefined();
    expect(h.toast.success).not.toHaveBeenCalled();
  });
  it('观察释放真实余量成功后，即使后续真实写入失败，也刷新AI并仅删除成功观察草稿', async () => {
    const h = harness({ count: 2, failRealAt: 1 });
    h.state.observation['7:101'] = observationDraft();
    h.state.observation['8:101'] = observationDraft();
    await h.save();
    expect(h.events).toEqual(['observation:101', 'real:102', 'refetch', 'invalidate']);
    expect(h.state.observation['7:101']).toBeUndefined();
    expect(h.state.observation['8:101']).toBeDefined();
    expect(h.state.real['7:102']).toBeDefined();
    expect(h.toast.success).not.toHaveBeenCalled();
  });
  it('单独保存观察关闭同样刷新实际变更，不虚假恢复真实数量', async () => {
    const h = harness();
    delete h.state.real['7:101'];
    h.lot.observations = [{ userId: 101, ...observationDraft() }];
    h.state.observation['7:101'] = { ...observationDraft(), enabled: false };
    await h.save();
    expect(h.setStockParticipationMutation.mutateAsync).not.toHaveBeenCalled();
    expect(h.setStockObservationMutation.mutateAsync.mock.calls[0][0].enabled).toBe(false);
    expect(h.queryClient.invalidateQueries).toHaveBeenCalledOnce();
    expect(h.refetchStockParticipationMatrix).toHaveBeenCalledOnce();
  });
  it('只改观察买入价不误算个人真实收益，不出现个人价确认', async () => {
    const h = harness();
    delete h.state.real['7:101'];
    h.lot.participations[0].remainingQuantity = 0;
    h.lot.observations = [{ userId: 101, ...observationDraft() }];
    h.state.observation['7:101'] = { ...observationDraft(), entryPrice: '12' };
    await h.save();
    expect(h.confirm).not.toHaveBeenCalled();
    expect(h.setStockParticipationMutation.mutateAsync).not.toHaveBeenCalled();
    expect(h.setStockObservationMutation.mutateAsync.mock.calls[0][0].entryPrice).toBe(12);
    expect(h.queryClient.invalidateQueries).toHaveBeenCalledOnce();
  });
  it('刷新失败不冒充写入失败、仍保留未保存草稿并恢复按钮', async () => {
    const h = harness({ count: 2, failRealAt: 2, refetchFails: true, invalidateFails: true });
    await h.save();
    expect(h.toast.warning).toHaveBeenCalledWith(expect.stringContaining('最新显示刷新失败'));
    expect(h.state.real['7:102']).toBeDefined();
    expect(h.state.saving.size).toBe(0);
    expect(h.toast.success).not.toHaveBeenCalled();
  });
  it('管理员readonly、已卖出及transfer/history/多段仍不提交个人价', async () => {
    for (const locked of [{ closedQuantity: 1 }, { hasTransferHistory: true }, { hasMultipleSegments: true }]) {
      const h = harness();
      Object.assign(h.lot.participations[0], locked);
      await h.save();
      expect(h.setStockParticipationMutation.mutateAsync).not.toHaveBeenCalled();
      expect(h.confirm).not.toHaveBeenCalled();
    }
    for (const patch of [{ globalClosed: true }, { isSaving: true }, { isLedger37AiReadonlyView: () => true }]) {
      const h = harness();
      Object.assign(h.scope, patch);
      await h.save();
      expect(h.setStockParticipationMutation.mutateAsync).not.toHaveBeenCalled();
      expect(h.finishStockLotEditing).not.toHaveBeenCalled();
    }
    const h = harness(); h.matrix.canEdit = false; await h.save();
    expect(h.setStockParticipationMutation.mutateAsync).not.toHaveBeenCalled();
  });
  it('无改价的日期草稿不出现改价确认；DEV真实草稿继续禁写', async () => {
    const h = harness();
    h.state.real['7:101'] = { ...realDraft('10'), startDate: '2026-11-02' };
    await h.save();
    expect(h.confirm).not.toHaveBeenCalled();
    expect(h.setStockParticipationMutation.mutateAsync.mock.calls[0][0].quantity).toBe(33.3333);
    const preview = harness({ isDev: true });
    await preview.save();
    expect(preview.setStockParticipationMutation.mutateAsync).not.toHaveBeenCalled();
    expect(preview.toast.error).toHaveBeenCalledWith(expect.stringContaining('热预览不能保存真实分配'));
  });
  it('转让接线及原规则存取未被另建存储或订单写接口替代', () => {
    const start = actualExpression('startLotSave', harness().scope).toString();
    expect(start).not.toMatch(/localStorage|sessionStorage|fetch\s*\(|axios|updateStockBuy|setStockLotDownsideRule/);
    const transfer = findNode<ts.JsxSelfClosingElement>(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'StockParticipationTransfer').getText(ast);
    expect(transfer).toContain('disabled={globalClosed || isEditing || isSaving || isLocalHotPreview');
    expect(transfer).toContain('finishStockLotEditing(lotId, true)');
    expect(transfer).toContain('availableQuantity={currentQuantity}');
  });
});
