/** Parse only the exact notes emitted by the native funding wallet writer.
 * A substring, a free-form note, or an order-ID prefix is never payment proof. */
export type MibanFundingEntryAnchor = { orderId: string; kind: "payment" | "refund" | "partial_refund" | "legacy_refund"; executionId?: string };
export function parseMibanFundingEntryAnchor(note: unknown, assetCode: string): MibanFundingEntryAnchor | null {
  if (typeof note !== "string" || !["CNY", "USDT"].includes(assetCode)) return null;
  const prefix = assetCode === "CNY" ? "[CNY]" : note.startsWith("[扣款] ") ? "[扣款] " : "[退款] ";
  if (!note.startsWith(prefix)) return null;
  const text = note.slice(prefix.length);
  let match = /^米伴订单原币扣款 #([1-9]\d{0,19})$/.exec(text);
  if (match && (assetCode === "CNY" || prefix === "[扣款] ")) return { orderId: match[1], kind: "payment" };
  if (assetCode === "USDT" && prefix !== "[退款] ") return null;
  match = /^米伴订单原币退款 #([1-9]\d{0,19})$/.exec(text);
  if (match) return { orderId: match[1], kind: "refund" };
  match = /^米伴历史订单原币退款 #([1-9]\d{0,19})$/.exec(text);
  if (match) return { orderId: match[1], kind: "legacy_refund" };
  match = /^米伴订单部分原币退款 #([1-9]\d{0,19}) execution:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(text);
  return match ? { orderId: match[1], kind: "partial_refund", executionId: match[2] } : null;
}
