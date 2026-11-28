import { TRPCError } from "@trpc/server";
import { d36AddressIdSchema, formatD36Address, getD36ReceiverError, normalizeD36Text, validateD36Address, type D36Address, type D36Region } from "../shared/miban-architecture-d36-address";

export type D36Executor = { execute(sql: string, values?: any[]): Promise<any> };
export type D36Actor = { userId: number; openId?: string | null };
type AddressRow = D36Address & { id: string; user_id: string; is_default: number };
const rowsOf = (rows: unknown): any[] => Array.isArray(rows) ? rows : [];
const fail = (message: string) => { throw new TRPCError({ code: "BAD_REQUEST", message }); };

/** 默认路由在身份确认后、任何DB访问前阻断预览/隔离；不得把注入 executor 当生产连接授权。 */
export function assertD36DefaultConnectionAllowed(): void {
  if (process.env.NETWORK_FAIL_CLOSED || process.env.PREVIEW_READONLY === "true" || process.env.FAST_PREVIEW === "true" || process.env.DEV_BYPASS_AUTH === "true") {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "收货地址预览/隔离环境禁止生产连接，未执行地址修改或付款" });
  }
}

/** 在既有 withGlobalWalletTransaction 内调用，禁止创建嵌套事务或替换 executor。 */
export async function lockD36AddressOwner(transaction: D36Executor, actor: D36Actor): Promise<string> {
  const [rows] = await transaction.execute("SELECT id, openId, role FROM users WHERE id = ? LIMIT 1 FOR UPDATE", [actor.userId]);
  const user = rowsOf(rows)[0];
  if (!user || String(user.id) !== String(actor.userId) || (actor.openId != null && String(user.openId) !== actor.openId)) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "当前身份已变更，请重新登录后管理本人地址" });
  }
  return user.openId ? String(user.openId) : String(user.id);
}
async function lockAddresses(transaction: D36Executor, owner: string): Promise<AddressRow[]> {
  const [rows] = await transaction.execute("SELECT *, CAST(id AS CHAR) AS id FROM miban_addresses WHERE user_id = ? ORDER BY id FOR UPDATE", [owner]);
  return rowsOf(rows);
}
function targetOf(rows: AddressRow[], rawId: string): AddressRow {
  const id = d36AddressIdSchema.parse(rawId);
  const row = rows.find(item => String(item.id) === id);
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "本人地址不存在或已删除，请重新选择" });
  return row;
}
function checked(raw: unknown, history?: D36Region): D36Address {
  const result = validateD36Address(raw, history);
  if (!result.success) return fail(result.message);
  return result.address;
}
async function clearDefault(transaction: D36Executor, owner: string): Promise<void> {
  await transaction.execute("UPDATE miban_addresses SET is_default = 0 WHERE user_id = ? AND is_default = 1", [owner]);
}
function assertHit(result: any) {
  if (String(result?.affectedRows) !== "1") throw new TRPCError({ code: "CONFLICT", message: "地址已变动，未保存，请刷新后重试" });
}

export async function addD36AddressInTransaction(transaction: D36Executor, actor: D36Actor, raw: unknown) {
  const owner = await lockD36AddressOwner(transaction, actor);
  const address = checked(raw);
  await lockAddresses(transaction, owner);
  if (address.isDefault) await clearDefault(transaction, owner);
  const [result] = await transaction.execute(
    "INSERT INTO miban_addresses (user_id, name, phone, province, city, district, detail, label, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [owner, address.name, address.phone, address.province, address.city, address.district, address.detail, address.label || "家", address.isDefault ? 1 : 0],
  );
  assertHit(result);
  // 不经 JS Number 获取 insertId，保持 entry ID 字符串。
  const [rows] = await transaction.execute("SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id");
  const id = d36AddressIdSchema.parse(rowsOf(rows)[0]?.id);
  return { success: true as const, id };
}
export async function updateD36AddressInTransaction(transaction: D36Executor, actor: D36Actor, id: string, raw: unknown) {
  const owner = await lockD36AddressOwner(transaction, actor);
  const target = targetOf(await lockAddresses(transaction, owner), id);
  const address = checked(raw, target);
  const isDefault = address.isDefault === undefined ? target.is_default === 1 : address.isDefault;
  const label = address.label || "家";
  // 真正无变化时重放也必须先锁本人及目标；避免 MySQL changed-row=0 误判。
  const noChange = ["name", "phone", "province", "city", "district", "detail"].every(field =>
    address[field as keyof D36Address] === target[field as keyof D36Address]) && label === target.label && isDefault === (target.is_default === 1);
  if (noChange && !isDefault) return { success: true as const, id: String(target.id) };
  if (isDefault) await clearDefault(transaction, owner);
  const [result] = await transaction.execute(
    "UPDATE miban_addresses SET name=?, phone=?, province=?, city=?, district=?, detail=?, label=?, is_default=? WHERE id=? AND user_id=?",
    [address.name, address.phone, address.province, address.city, address.district, address.detail, label, isDefault ? 1 : 0, String(target.id), owner],
  );
  assertHit(result);
  return { success: true as const, id: String(target.id) };
}
export async function setD36DefaultInTransaction(transaction: D36Executor, actor: D36Actor, id: string) {
  const owner = await lockD36AddressOwner(transaction, actor);
  const addresses = await lockAddresses(transaction, owner);
  const target = targetOf(addresses, id); // 必须先命中，再清原默认。
  if (target.is_default === 1 && addresses.filter(item => item.is_default === 1).length === 1) return { success: true as const, id: String(target.id) };
  await clearDefault(transaction, owner);
  const [result] = await transaction.execute("UPDATE miban_addresses SET is_default = 1 WHERE id=? AND user_id=?", [String(target.id), owner]);
  assertHit(result);
  return { success: true as const, id: String(target.id) };
}
export async function deleteD36AddressInTransaction(transaction: D36Executor, actor: D36Actor, id: string) {
  const owner = await lockD36AddressOwner(transaction, actor);
  const target = targetOf(await lockAddresses(transaction, owner), id);
  const [result] = await transaction.execute("DELETE FROM miban_addresses WHERE id=? AND user_id=?", [String(target.id), owner]);
  assertHit(result);
  // 删除默认后明确不自动提升其他地址；下一次付款用户须重新选择/确认。
  return { success: true as const, id: String(target.id), defaultCleared: target.is_default === 1 };
}

/** 所有付款入口在原钱包事务内、扣款/优惠占用/订单写入之前调用。 */
export async function assertD36CheckoutAddressInTransaction(transaction: D36Executor, actor: D36Actor, input: {
  receiverName: string; receiverPhone: string; receiverAddress: string; addressId?: string; addressConfirmed?: boolean;
}) {
  const owner = await lockD36AddressOwner(transaction, actor);
  if (input.addressConfirmed !== true) fail("请完整核对收货信息并确认后再付款");
  if (input.addressId) {
    const target = targetOf(await lockAddresses(transaction, owner), input.addressId);
    const result = validateD36Address(target); // 历史可回显但不能绕过付款完整性。
    if (!result.success) fail(`收货地址需完善：${result.message}`);
    if (result.success && (result.address.name !== normalizeD36Text(input.receiverName) || result.address.phone !== input.receiverPhone || formatD36Address(result.address) !== normalizeD36Text(input.receiverAddress))) {
      throw new TRPCError({ code: "CONFLICT", message: "所选收货地址已更新，请返回确认订单页重新核对后付款" });
    }
  }
  const error = getD36ReceiverError(input.receiverName, input.receiverPhone, input.receiverAddress);
  if (error) fail(error);
}
