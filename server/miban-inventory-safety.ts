import { assertD19PhysicalQuotaLinesInTransaction } from "./miban-architecture-d19-physical-quota";
import { assertD19PhysicalQuotaStock } from "../shared/miban-architecture-d19-physical-quota";
import { assertMibanD16ReadyInTransaction, assertMibanD16UnlimitedWriteInTransaction, invalidateMibanD16CountInTransaction } from "./miban-architecture-d16-ready";
import { hasMibanSupplierProfilesInTransaction } from "./miban-supplier-presence";
import { TRPCError } from "@trpc/server";
import type { MibanStockVersionHook } from "./miban-inventory-version";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { getMibanLimitedProduct } from "../shared/miban-limited-products";
import { readMibanLimitedCollectionStates, isMibanLimitedProductCollectionActive } from "./miban-limited-collections";

/** Borrowed physical transaction only: no connection, DDL, begin/commit or compensation here. */
export interface MibanInventoryTransaction {
  execute(statement: string, parameters?: any[]): Promise<any>;
}
export type MibanLimitedStockLine = { productKey: string; skuId: string; quantity: number };
export type MibanLimitedStockReservation = MibanLimitedStockLine & { stockBefore: number; stockAfter: number };
const rowsOf = (value: any): any[] => Array.isArray(value) ? value : [];
function conflict(message: string): never { throw new TRPCError({ code: "CONFLICT", message }); }
function stockValue(value: any): number {
  const stock = Number(value);
  if (value === null || value === undefined || !Number.isSafeInteger(stock) || stock < -1) {
    throw new Error("库存台账异常，已停止交易");
  }
  return stock;
}
function sortedLines(lines: MibanLimitedStockLine[]): MibanLimitedStockLine[] {
  const seen = new Set<string>();
  for (const line of lines) {
    const key = `${line.productKey}:${line.skuId}`;
    if (!line.productKey || !line.skuId || !Number.isSafeInteger(line.quantity) || line.quantity <= 0 || seen.has(key)) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "库存商品行或数量无效" });
    }
    seen.add(key);
  }
  return [...lines].sort((a, b) => `${a.productKey}:${a.skuId}`.localeCompare(`${b.productKey}:${b.skuId}`));
}

/** Cart takes all SKU locks in a stable order before constructing any child order. */
export async function lockMibanLimitedSkuLinesInTransaction(transaction: MibanInventoryTransaction, lines: MibanLimitedStockLine[]) {
  const locked: Array<MibanLimitedStockLine & { stockBefore: number }> = [];
  // D16: current resolved seller/count/permit before taking ANY stock row lock.
  // Every root checkout using the shared reservation path borrows this executor.
  const ordered = sortedLines(lines);
  // 旧站点没有卖家与商品基础表时，D16/D19 无法成立；沿用历史 SKU 台账成交。
  // 只要配置了卖家，下面的实物额度、盘点与许可校验全部恢复严格模式。
  const enforcePhysicalInventory = await hasMibanSupplierProfilesInTransaction(transaction);
  if (enforcePhysicalInventory) await assertD19PhysicalQuotaLinesInTransaction(transaction, ordered);
  // Collection off-shelf is orthogonal to seller/physical evidence. Preserve it
  // on the actual shared transaction, not the retired standalone stock helpers.
  const collectionStates = await readMibanLimitedCollectionStates(transaction, true);
  if (ordered.some(line => !isMibanLimitedProductCollectionActive(getMibanLimitedProduct(line.productKey), collectionStates))) {
    throw new TRPCError({ code: "NOT_FOUND", message: "购物车中有精选分类已下架，请刷新后重试" });
  }
  // 旧站点还没有卖家归属时保留原有 SKU 台账成交；配置卖家后自动恢复严格 D16。
  if (enforcePhysicalInventory) {
    for (const line of ordered) await assertMibanD16ReadyInTransaction(transaction, line);
  }
  for (const line of ordered) {
    const [rows] = await transaction.execute(
      `SELECT is_active, stock_qty FROM miban_limited_sku_state
       WHERE product_key = ? AND sku_id = ? LIMIT 1 FOR UPDATE`, [line.productKey, line.skuId]);
    const state = rowsOf(rows)[0];
    if (!state || Number(state.is_active) !== 1) throw new TRPCError({ code: "NOT_FOUND", message: "该商品规格已下架" });
    const stockBefore = stockValue(state.stock_qty);
    if (enforcePhysicalInventory) assertD19PhysicalQuotaStock(stockBefore);
    if (stockBefore >= 0 && stockBefore < line.quantity) throw new TRPCError({ code: "BAD_REQUEST", message: `库存不足，当前仅剩 ${stockBefore} 件` });
    locked.push({ ...line, stockBefore });
  }
  return locked;
}

/** Lock every line before changing any; caller's wallet/order transaction owns rollback. */
export async function reserveMibanLimitedSkuLinesInTransaction(transaction: MibanInventoryTransaction, lines: MibanLimitedStockLine[], versionHook?: MibanStockVersionHook): Promise<MibanLimitedStockReservation[]> {
  const locked = await lockMibanLimitedSkuLinesInTransaction(transaction, lines);
  const reservations: MibanLimitedStockReservation[] = [];
  for (const line of locked) {
    if (line.stockBefore === -1) continue; // Only an existing, explicitly configured unlimited state.
    const stockAfter = line.stockBefore - line.quantity;
    const [result] = await transaction.execute(
      `UPDATE miban_limited_sku_state SET stock_qty = ?
       WHERE product_key = ? AND sku_id = ? AND is_active = 1 AND stock_qty = ?`,
      [stockAfter, line.productKey, line.skuId, line.stockBefore]);
    if (Number(result?.affectedRows) !== 1) conflict("库存已变动，请刷新后重试");
    if (versionHook) await versionHook(transaction, line);
    reservations.push({ productKey: line.productKey, skuId: line.skuId, quantity: line.quantity, stockBefore: line.stockBefore, stockAfter });
  }
  return reservations;
}

/** Persist actual deductions directly with order_id; no committed orphan/unlinked movement. */
export async function recordMibanLimitedStockDeductionsInTransaction(transaction: MibanInventoryTransaction, reservations: MibanLimitedStockReservation[], orderId: number, actorUserId: number, orderNo: string) {
  if (!Number.isSafeInteger(orderId) || orderId <= 0) throw new Error("库存流水订单编号无效");
  for (const line of reservations) {
    await transaction.execute(
      `INSERT INTO miban_limited_stock_movements
       (product_key, sku_id, event_type, delta_qty, stock_before, stock_after, order_id, operator_user_id, note)
       VALUES (?, ?, 'order_deduct', ?, ?, ?, ?, ?, ?)`,
      [line.productKey, line.skuId, -line.quantity, line.stockBefore, line.stockAfter, orderId, actorUserId, `用户下单扣减库存 #${orderNo}`]);
  }
}

/** Refund caller holds wallet/user first. Re-read cancelled order; restock from durable deduction, never ingredients. */
export async function restockMibanLimitedOrderInTransaction(transaction: MibanInventoryTransaction, order: { id: number; userId?: number }, actorUserId: number | null, note: string, versionHook?: MibanStockVersionHook): Promise<boolean> {
  if (!Number.isSafeInteger(Number(order.id)) || Number(order.id) <= 0) throw new Error("回库订单编号无效");
  const [orderRows] = await transaction.execute("SELECT id, userId, status FROM miban_orders WHERE id = ? LIMIT 1 FOR UPDATE", [Number(order.id)]);
  const current = rowsOf(orderRows)[0];
  if (!current || current.status !== "cancelled") conflict("仅已在当前退款事务取消的订单可以回库");
  if (order.userId !== undefined && Number(current.userId) !== Number(order.userId)) conflict("回库订单归属已变动");
  const [deductRows] = await transaction.execute(
    `SELECT product_key, sku_id, delta_qty FROM miban_limited_stock_movements
     WHERE event_type = 'order_deduct' AND order_id = ? ORDER BY product_key, sku_id FOR UPDATE`, [Number(order.id)]);
  let restored = false;
  const seen = new Set<string>();
  for (const deduction of rowsOf(deductRows)) {
    const productKey = String(deduction.product_key); const skuId = String(deduction.sku_id);
    const quantity = -Number(deduction.delta_qty); const key = `${productKey}:${skuId}`;
    if (!Number.isSafeInteger(quantity) || quantity <= 0 || seen.has(key)) throw new Error("扣减流水异常，已停止回库");
    seen.add(key);
    const [skuRows] = await transaction.execute(
      "SELECT stock_qty FROM miban_limited_sku_state WHERE product_key = ? AND sku_id = ? LIMIT 1 FOR UPDATE", [productKey, skuId]);
    const state = rowsOf(skuRows)[0];
    if (!state) throw new Error("库存规格缺失，退款与回库已停止");
    const before = stockValue(state.stock_qty);
    const [existing] = await transaction.execute(
      `SELECT id FROM miban_limited_stock_movements
       WHERE event_type = 'cancel_restock' AND order_id = ? AND product_key = ? AND sku_id = ? LIMIT 1 FOR UPDATE`,
      [Number(order.id), productKey, skuId]);
    if (rowsOf(existing).length) continue;
    // Switching to unlimited must not turn -1 into a finite number; still close the real movement once.
    const after = before === -1 ? -1 : before + quantity;
    if (!Number.isSafeInteger(after) || after > 2147483647) throw new Error("回库数量超出库存台账范围");
    if (before !== -1) {
      const [updated] = await transaction.execute(
        "UPDATE miban_limited_sku_state SET stock_qty = ? WHERE product_key = ? AND sku_id = ? AND stock_qty = ?", [after, productKey, skuId, before]);
      if (Number(updated?.affectedRows) !== 1) conflict("库存已变动，回库已停止");
      if (versionHook) await versionHook(transaction, { productKey, skuId });
    }
    await transaction.execute(
      `INSERT INTO miban_limited_stock_movements
       (product_key, sku_id, event_type, delta_qty, stock_before, stock_after, order_id, operator_user_id, note)
       VALUES (?, ?, 'cancel_restock', ?, ?, ?, ?, ?, ?)`,
      [productKey, skuId, quantity, before, after, Number(order.id), actorUserId, note.slice(0, 500)]);
    restored = true;
  }
  return restored;
}

export type MibanSkuStatePatch = { productKey: string; skuId: string; isActive?: boolean; stockQty?: number; expectedStockQty?: number; commissionEnabled?: boolean; note?: string };
/** Only requested columns are updated. Insertion of a missing row is inactive, zero, no commission. */
export async function updateMibanLimitedSkuStateInTransaction(transaction: MibanInventoryTransaction, patch: MibanSkuStatePatch, actorUserId: number, versionHook?: MibanStockVersionHook) {
  if (patch.isActive === undefined && patch.stockQty === undefined && patch.commissionEnabled === undefined) throw new TRPCError({ code: "BAD_REQUEST", message: "请指定需要修改的字段" });
  if (patch.stockQty !== undefined && (!Number.isInteger(patch.stockQty) || patch.stockQty < -1 || patch.stockQty > 1_000_000)) throw new Error("库存设置无效");
  if (patch.stockQty !== undefined && (!Number.isSafeInteger(patch.expectedStockQty) || Number(patch.expectedStockQty) < -1)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "修改库存必须提供当前库存快照，请刷新后重试" });
  }
  if (patch.isActive === true) await assertD19PhysicalQuotaLinesInTransaction(transaction, [patch]);
  if (patch.stockQty !== undefined) assertD19PhysicalQuotaStock(patch.stockQty);
  // D16: unchanged quantity alone never confirms an actual physical count.
  if (patch.stockQty === -1) await assertMibanD16UnlimitedWriteInTransaction(transaction, patch, actorUserId);
  if (patch.isActive === true) await assertMibanD16ReadyInTransaction(transaction, patch);
  if (patch.stockQty !== undefined && patch.stockQty !== -1) await invalidateMibanD16CountInTransaction(transaction, patch);
  await transaction.execute(
    `INSERT IGNORE INTO miban_limited_sku_state (product_key, sku_id, is_active, stock_qty, commission_enabled, updated_by)
     VALUES (?, ?, 0, 0, 0, ?)`, [patch.productKey, patch.skuId, actorUserId]);
  const [rows] = await transaction.execute(
    `SELECT is_active, stock_qty, commission_enabled FROM miban_limited_sku_state
     WHERE product_key = ? AND sku_id = ? LIMIT 1 FOR UPDATE`, [patch.productKey, patch.skuId]);
  const previous = rowsOf(rows)[0];
  if (!previous) throw new Error("库存规格锁定失败");
  const before = stockValue(previous.stock_qty);
  if (patch.isActive === true) assertD19PhysicalQuotaStock(patch.stockQty ?? before);
  if (patch.stockQty !== undefined && patch.expectedStockQty !== before) conflict("库存已变动，请刷新后重新调整，未覆盖最新库存");
  const columns: string[] = []; const parameters: any[] = [];
  if (patch.isActive !== undefined) { columns.push("is_active = ?"); parameters.push(patch.isActive ? 1 : 0); }
  if (patch.stockQty !== undefined) { columns.push("stock_qty = ?"); parameters.push(patch.stockQty); }
  if (patch.commissionEnabled !== undefined) { columns.push("commission_enabled = ?"); parameters.push(patch.commissionEnabled ? 1 : 0); }
  columns.push("updated_by = ?"); parameters.push(actorUserId, patch.productKey, patch.skuId, before);
  const [updated] = await transaction.execute(
    `UPDATE miban_limited_sku_state SET ${columns.join(", ")} WHERE product_key = ? AND sku_id = ? AND stock_qty = ?`, parameters);
  if (Number(updated?.affectedRows) !== 1) conflict("商品状态已变动，请刷新后重试");
  if (patch.stockQty !== undefined && patch.stockQty !== before) {
    if (versionHook) await versionHook(transaction, patch);
    await transaction.execute(
      `INSERT INTO miban_limited_stock_movements
       (product_key, sku_id, event_type, delta_qty, stock_before, stock_after, operator_user_id, note)
       VALUES (?, ?, 'manual_adjust', ?, ?, ?, ?, ?)`,
      [patch.productKey, patch.skuId, before === -1 || patch.stockQty === -1 ? 0 : patch.stockQty - before, before, patch.stockQty, actorUserId, patch.note || "管理员调整库存"]);
  }
  return { success: true, isActive: patch.isActive ?? Number(previous.is_active) === 1,
    stockQty: patch.stockQty ?? before, commissionEnabled: patch.commissionEnabled ?? Number(previous.commission_enabled) === 1 };
}

export async function lockMibanOrderInTransaction(transaction: MibanInventoryTransaction, orderId: number, ownerUserId?: number) {
  const [rows] = await transaction.execute("SELECT * FROM miban_orders WHERE id = ? LIMIT 1 FOR UPDATE", [orderId]);
  const order = rowsOf(rows)[0];
  if (!order || (ownerUserId !== undefined && Number(order.userId) !== ownerUserId)) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
  return order;
}
export async function confirmMibanReceiptInTransaction(transaction: MibanInventoryTransaction, orderId: number, userId: number) {
  await readCurrentMibanActor(transaction, { id: userId });
  const order = await lockMibanOrderInTransaction(transaction, orderId, userId);
  if (order.status !== "shipped") throw new TRPCError({ code: "BAD_REQUEST", message: "订单状态不允许确认收货" });
  const [updated] = await transaction.execute(
    "UPDATE miban_orders SET status = 'delivered', confirmedAt = NOW(), receiptSource = 'buyer', receiptConfirmedAtMs = ? WHERE id = ? AND userId = ? AND status = 'shipped'", [Date.now(), orderId, userId]);
  if (Number(updated?.affectedRows) !== 1) conflict("订单状态已变动，请刷新后重试");
  return order;
}
export async function updateMibanOrderAddressInTransaction(transaction: MibanInventoryTransaction, order: any, address: { receiverName: string; receiverPhone: string; receiverAddress: string }) {
  const [updated] = await transaction.execute(
    `UPDATE miban_orders SET receiverName = ?, receiverPhone = ?, receiverAddress = ?
     WHERE id = ? AND userId = ? AND status = ?`,
    [address.receiverName, address.receiverPhone, address.receiverAddress, order.id, order.userId, order.status]);
  if (Number(updated?.affectedRows) !== 1) conflict("订单状态已变动，地址未修改");
}
/** Legacy admin is not a fulfilment/financial channel and cannot skip steps or reach delivered. */
export async function updateMibanAdminOrderStatusInTransaction(transaction: MibanInventoryTransaction, orderId: number, status: string, adminNote?: string) {
  if (!["pending", "confirmed", "packing"].includes(status)) throw new TRPCError({ code: "BAD_REQUEST", message: "请使用专属发货、买家收货或取消退款操作" });
  const order = await lockMibanOrderInTransaction(transaction, orderId);
  const allowed: Record<string, string[]> = { pending: ["pending", "confirmed"], confirmed: ["confirmed", "packing"], packing: ["packing"] };
  if (!allowed[String(order.status)]?.includes(status)) conflict("订单状态不允许跳转或回退");
  const sets = ["status = ?"]; const args: any[] = [status];
  if (adminNote !== undefined) { sets.push("adminNote = ?"); args.push(adminNote); }
  args.push(orderId, order.status);
  const [updated] = await transaction.execute(`UPDATE miban_orders SET ${sets.join(", ")} WHERE id = ? AND status = ?`, args);
  if (Number(updated?.affectedRows) !== 1) conflict("订单状态已变动，请刷新后重试");
  return order;
}
