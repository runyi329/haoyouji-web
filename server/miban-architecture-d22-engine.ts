import { parseMibanFundingEntryAnchor } from "../shared/miban-funding-entry-anchor";
import { d22Units, d22Text, type D22Observation, type D22Summary, type D22Entry, type D22CurrencyResult } from "../shared/miban-architecture-d22";

const key = (e: D22Entry) => `${e.source}:${e.id}`;
const zero = BigInt(0);
function verifyEntry(e: D22Entry, o: D22Observation): "payment" | "refund" | null {
  const payments = o.payments.filter(p => p.assetCode === e.assetCode && p.paymentEntryId === e.id && (e.source === "funding") === ["CNY", "USDT"].includes(p.assetCode));
  const belongs = (p: D22Observation["payments"][number]) => p.userId === o.accountId && p.buyerId === o.accountId;
  if (d22Units(e.amount) < zero && payments.length && payments.every(belongs)) {
    if (new Set(payments.map(p => p.orderId)).size !== payments.length) return null;
    const first = [...payments].sort((a,b) => BigInt(a.orderId) < BigInt(b.orderId) ? -1 : 1)[0].orderId;
    if (payments.some(p => d22Units(p.amount) <= zero) || payments.reduce((s,p) => s + d22Units(p.amount), zero) !== -d22Units(e.amount)) return null;
    if (e.source === "funding") { const a = parseMibanFundingEntryAnchor(e.note, e.assetCode); return a?.kind === "payment" && a.orderId === first ? "payment" : null; }
    return e.eventType === "miban_payment" && e.requestId === `miban_payment_${first}_${e.assetCode}` ? "payment" : null;
  }
  if (d22Units(e.amount) > zero) {
    const whole = o.payments.filter(p => p.assetCode === e.assetCode && p.refundEntryId === e.id);
    if (whole.length === 1 && belongs(whole[0]) && whole[0].refunded === "1" && d22Units(whole[0].amount) === d22Units(e.amount)) {
      const original = o.entries.find(p => p.source === e.source && p.id === whole[0].paymentEntryId && p.assetCode === e.assetCode);
      if (!original || d22Units(original.amount) >= zero || verifyEntry(original, o) !== "payment") return null;
      if (e.source === "funding") { const a = parseMibanFundingEntryAnchor(e.note, e.assetCode); if (a?.kind === "refund" && a.orderId === whole[0].orderId) return "refund"; }
      else if (e.eventType === "miban_refund" && e.requestId === `miban_refund_${whole[0].orderId}_${e.assetCode}`) return "refund";
    }
    const partial = o.refunds.filter(r => r.assetCode === e.assetCode && r.refundEntryId === e.id);
    if (partial.length === 1 && partial[0].userId === o.accountId && d22Units(partial[0].amount) === d22Units(e.amount)) {
      const r = partial[0], pay = o.payments.find(p => p.orderId === r.orderId && p.assetCode === r.assetCode && p.paymentEntryId === r.paymentEntryId && belongs(p));
      const original = o.entries.find(p => p.id === r.paymentEntryId && p.source === e.source && p.assetCode === e.assetCode);
      const total = o.refunds.filter(x => x.orderId === r.orderId && x.assetCode === r.assetCode).reduce((s,x) => s + d22Units(x.amount), zero);
      if (!pay || !original || d22Units(original.amount) >= zero || verifyEntry(original, o) !== "payment" || total > d22Units(pay.amount) || total <= zero) return null;
      if (e.source === "funding") { const a = parseMibanFundingEntryAnchor(e.note, e.assetCode); if (a?.kind === "partial_refund" && a.orderId === r.orderId && a.executionId === r.executionId) return "refund"; }
      else if (e.eventType === "miban_refund" && e.requestId === `miban_item_refund_${r.executionId}_${r.assetCode}`) return "refund";
    }
  }
  return null;
}

/** Pure comparison of immutable observations: never derive opening from closing or fill a difference. */
export function reconcileD22Observations(opening: D22Observation | null, closing: D22Observation): D22Summary {
  if (opening && (opening.accountId !== closing.accountId || opening.id === closing.id || opening.observedAtMs >= closing.observedAtMs)) throw new Error("D22期初期末必须是同账户按顺序的两个独立真实观察");
  const previous = new Map((opening?.entries ?? []).map(e => [key(e), e]));
  const current = new Map(closing.entries.map(e => [key(e), e]));
  if (current.size !== closing.entries.length || previous.size !== (opening?.entries.length ?? 0)) throw new Error("D22原流水来源和ID重复");
  const newEntries = closing.entries.filter(e => !previous.has(key(e)));
  const codes = Array.from(new Set([...closing.balances.map(b => b.assetCode), ...(opening?.balances.map(b => b.assetCode) ?? []), ...closing.entries.map(e => e.assetCode)])).sort();
  const currencies = codes.map((assetCode): D22CurrencyResult => {
    const start = opening?.balances.find(b => b.assetCode === assetCode), end = closing.balances.find(b => b.assetCode === assetCode);
    const gaps = [...(opening?.gaps ?? []), ...closing.gaps, ...(start?.gaps ?? []), ...(end?.gaps ?? [])];
    if (!opening) gaps.push("missing_reliable_opening");
    if (!start || start.total === null) gaps.push("opening_balance_unavailable");
    if (!end || end.total === null) gaps.push("closing_balance_unavailable");
    if (start?.base !== end?.base) gaps.push("mutable_base_changed_without_canonical_event");
    for (const e of Array.from(previous.values())) if (e.assetCode === assetCode) {
      const after = current.get(key(e));
      if (!after || JSON.stringify(e) !== JSON.stringify(after)) gaps.push("historical_source_changed_or_deleted");
    }
    for (const p of opening?.payments.filter(p => p.assetCode === assetCode) ?? []) {
      const after = closing.payments.find(x => x.id === p.id);
      const immutable = (x: typeof p) => ({ id: x.id, orderId: x.orderId, userId: x.userId, buyerId: x.buyerId, assetCode: x.assetCode, amount: x.amount, paymentEntryId: x.paymentEntryId });
      if (!after || JSON.stringify(immutable(p)) !== JSON.stringify(immutable(after)) || (p.refunded === "1" && (after.refunded !== "1" || p.refundEntryId !== after.refundEntryId))) gaps.push("historical_payment_binding_changed_or_deleted");
    }
    for (const r of opening?.refunds.filter(r => r.assetCode === assetCode) ?? []) {
      const after = closing.refunds.find(x => x.executionId === r.executionId && x.assetCode === r.assetCode);
      if (!after || JSON.stringify(r) !== JSON.stringify(after)) gaps.push("historical_refund_execution_changed_or_deleted");
    }
    let paid = zero, refunded = zero, other = zero;
    const rows = opening ? newEntries.filter(e => e.assetCode === assetCode) : [];
    for (const e of rows) {
      if (e.userId !== closing.accountId) throw new Error("D22资金归属不一致");
      if (BigInt(e.id) <= BigInt(opening!.boundaries[e.source])) gaps.push("non_monotonic_or_late_source");
      const type = verifyEntry(e, closing), amount = d22Units(e.amount);
      if (type === "payment") paid -= amount;
      else if (type === "refund") refunded += amount;
      else { other += amount; gaps.push("other_or_unverified_source_outside_miban_scope"); }
    }
    // Also expose dangling snapshot references rather than silently declaring an empty interval matched.
    for (const p of closing.payments.filter(p => p.assetCode === assetCode)) {
      const source = ["CNY", "USDT"].includes(p.assetCode) ? "funding" : "crypto";
      const original = current.get(`${source}:${p.paymentEntryId}`);
      if (!original || original.assetCode !== assetCode || verifyEntry(original, closing) !== "payment") gaps.push("payment_snapshot_without_verified_original_entry");
      if (p.refunded === "1") {
        const refund = p.refundEntryId ? current.get(`${source}:${p.refundEntryId}`) : null;
        if (!refund || refund.assetCode !== assetCode || verifyEntry(refund, closing) !== "refund") gaps.push("refund_snapshot_without_verified_original_entry");
      }
    }
    for (const r of closing.refunds.filter(r => r.assetCode === assetCode)) {
      const source = ["CNY", "USDT"].includes(r.assetCode) ? "funding" : "crypto", e = current.get(`${source}:${r.refundEntryId}`);
      if (!e || e.assetCode !== assetCode || verifyEntry(e, closing) !== "refund") gaps.push("partial_refund_without_verified_original_entry");
    }
    const reliable = opening && start?.total !== null && start?.total !== undefined && end?.total !== null && end?.total !== undefined && gaps.length === 0;
    const expected = reliable ? d22Units(start!.total!) - paid + refunded : null;
    const diff = expected !== null ? d22Units(end!.total!) - expected : null;
    const funding = ["CNY", "USDT"].includes(assetCode);
    const sourceAvailable = Boolean(opening) && !gaps.includes(`missing_source:${funding ? "af_manual_balances" : "ai_wallet_asset_entries"}`);
    const paymentAvailable = sourceAvailable && !gaps.includes("missing_source:miban_order_wallet_payments");
    const refundAvailable = paymentAvailable && !gaps.includes("missing_source:miban_aftersale_item_refund_executions");
    return { assetCode, openingTotal: start?.total ?? null, closingTotal: end?.total ?? null, openingFrozen: start?.frozen ?? null, closingFrozen: end?.frozen ?? null, closingAvailable: end?.available ?? null,
      mibanPayments: paymentAvailable ? d22Text(paid) : null, mibanRefunds: refundAvailable ? d22Text(refunded) : null, otherObservedNet: sourceAvailable ? d22Text(other) : null, expectedClosing: expected === null ? null : d22Text(expected), difference: diff === null ? null : d22Text(diff), status: diff === null ? "unknown" : diff === zero ? "matched_in_scope" : "difference", gaps: Array.from(new Set(gaps)), entryIds: rows.map(key) };
  });
  return { accountId: closing.accountId, openingId: opening?.id ?? null, closingId: closing.id, openingAtMs: opening?.observedAtMs ?? null, closingAtMs: closing.observedAtMs, scope: "verified_miban_only", externalAudit: false, currencies,
    boundaries: { opening: opening?.boundaries ?? null, closing: closing.boundaries }, notice: "仅核验米伴原始支付/退款与钱包存储观察；不含外部渠道到账证明、未接入来源及历史DATETIME时间推定。其他来源单列缺口；冻结仅列占用，不重复当支出。范围内一致不等于全账户已平。" };
}
