import type { MibanInventorySku } from "@shared/miban-inventory";
export type InventoryDraft = { stock: string; threshold: string; note: string };
export function inventoryDraft(sku: MibanInventorySku): InventoryDraft { return { stock: sku.stockQty === null ? "" : String(sku.stockQty), threshold: sku.threshold === null ? "" : String(sku.threshold), note: "" }; }
export function inventoryIntegerInput(value: string, nullable = false): number | null {
  if (nullable && value.trim() === "") return null;
  if (!/^(0|[1-9][0-9]*|-1)$/.test(value)) throw new Error("请填写整数件数，库存仅-1表示不限量");
  const n = Number(value); if (!Number.isSafeInteger(n) || n < (nullable ? 0 : -1) || n > 1000000) throw new Error("件数超出范围");
  return n;
}
export function inventoryRequestId(): string {
  const id = globalThis.crypto?.randomUUID?.();
  if (!id || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id)) throw new Error("安全请求编号不可用，已停止提交");
  return id.toLowerCase();
}
export class InventoryRequestGuard {
  busy = false;
  pending: { fingerprint: string; requestId: string } | null = null;
  begin(fingerprint: string): string | null {
    if (this.busy) return null;
    if (this.pending && this.pending.fingerprint !== fingerprint) throw new Error("上次操作结果待核对，请保留原输入并重试原请求或联系平台");
    const requestId = this.pending?.requestId ?? inventoryRequestId();
    this.pending = { fingerprint, requestId }; this.busy = true; return requestId;
  }
  finish(committed: boolean, knownRejected = false) { this.busy = false; if (committed || knownRejected) this.pending = null; }
  clear() { this.busy = false; this.pending = null; }
}
