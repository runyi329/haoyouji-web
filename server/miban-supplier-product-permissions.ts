import { assertMibanD10FullSupplierAccessInTransaction } from "./miban-architecture-d10";
import { assertD11CapabilityInTransaction, readD11CapabilitiesInTransaction } from "./miban-architecture-d11-capabilities";
import { TRPCError } from "@trpc/server";
import { getDbConnection } from "./db";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { MIBAN_SUPPLIER_PRODUCT_PERMISSIONS_DDL } from "./miban-supplier-product-permissions-schema";
import {
  MIBAN_SUPPLIER_PRODUCT_PERMISSIONS_STOREFRONT as STORE,
  defaultSupplierProductPermissions, productPermissionsSchema,
  supplierProductPermissionIdentities, supplierProductPermissionApplies,
  validateSupplierProductPermissionsScope, type ProductPermissions,
} from "../shared/miban-supplier-product-permissions";

export type SupplierProductPermissionsSqlExecutor = { execute(sql: string, values?: any[]): Promise<any> };
export type MibanProductActor = { id: number; role: string };
export type MibanProductActorAccess = {
  products: { productKey: string; canEditBasics: boolean; canManageListing: boolean }[];
  supplierIds: number[];
};
const missingTable = (error: any) => (error?.code ?? error?.cause?.code) === "ER_NO_SUCH_TABLE";
const deny = (): never => { throw new TRPCError({ code: "FORBIDDEN", message: "无此商品操作权限或授权已撤销" }); };
function validActor(actor: MibanProductActor): boolean {
  return !!actor && Number.isSafeInteger(actor.id) && actor.id > 0 && typeof actor.role === "string";
}
async function rows(db: SupplierProductPermissionsSqlExecutor, sql: string, values: any[] = []): Promise<any[]> {
  const [result] = await db.execute(sql, values);
  return Array.isArray(result) ? result : [];
}
async function close(db: any): Promise<void> {
  if (typeof db.release === "function") db.release();
  else if (typeof db.end === "function") await db.end();
}
let infrastructure: Promise<void> | null = null;
/** Lazy empty-table DDL only. Never called by reads, never within an existing business transaction. */
export async function ensureMibanSupplierProductPermissionsInfrastructure(): Promise<void> {
  if (!infrastructure) infrastructure = (async () => {
    const db = await getDbConnection();
    if (!db) throw new Error("数据库不可用，未初始化商品授权");
    try {
      for (const ddl of MIBAN_SUPPLIER_PRODUCT_PERMISSIONS_DDL) await db.execute(ddl, []);
    } finally { await close(db); }
  })().catch(error => { infrastructure = null; throw error; });
  await infrastructure;
}
function parsePermissions(row: any): ProductPermissions {
  if (!row) return defaultSupplierProductPermissions();
  // Do not coerce truthy persisted values (e.g. 'false' or 2) into privileges.
  const flag = (value: unknown) => value === true || value === 1 || value === "1" ? true :
    value === false || value === 0 || value === "0" ? false : undefined;
  try {
    const parsed = productPermissionsSchema.safeParse({
      canEditBasics: flag(row.can_edit_basics), canManageListing: flag(row.can_manage_listing),
      scopeMode: row.scope_mode,
      productKeys: typeof row.product_keys_json === "string" ? JSON.parse(row.product_keys_json) : row.product_keys_json,
    });
    if (!parsed.success) return defaultSupplierProductPermissions();
    const identities = supplierProductPermissionIdentities();
    if (parsed.data.productKeys.some(key => identities.filter(product => product.productKey === key).length !== 1))
      return defaultSupplierProductPermissions();
    return parsed.data;
  } catch { return defaultSupplierProductPermissions(); }
}
async function readPermissions(db: SupplierProductPermissionsSqlExecutor, supplierId: number, locking: boolean): Promise<ProductPermissions> {
  try {
    const found = await rows(db,
      `SELECT can_edit_basics,can_manage_listing,scope_mode,product_keys_json FROM miban_supplier_product_permissions WHERE supplier_id=? AND storefront=?${locking ? " FOR UPDATE" : ""}`,
      [supplierId, STORE]);
    return found.length === 1 ? parsePermissions(found[0]) : defaultSupplierProductPermissions();
  } catch (error) {
    if (missingTable(error)) return defaultSupplierProductPermissions();
    throw error;
  }
}
export async function getSupplierProductPermissions(db: SupplierProductPermissionsSqlExecutor, supplierId: number): Promise<ProductPermissions> {
  return readPermissions(db, supplierId, false);
}
/** Caller already holds series -> supplier -> member locks. No DDL; validate even when revoking. */
export async function saveSupplierProductPermissions(
  db: SupplierProductPermissionsSqlExecutor, actorId: number, supplierId: number,
  permissions: ProductPermissions, seriesKeys: readonly string[]
): Promise<void> {
  let parsed: ProductPermissions;
  try { parsed = validateSupplierProductPermissionsScope(permissions, seriesKeys); }
  catch (error) {
    throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "商品授权输入无效", cause: error });
  }
  await readPermissions(db, supplierId, true);
  await db.execute(
    `INSERT INTO miban_supplier_product_permissions (supplier_id,storefront,can_edit_basics,can_manage_listing,scope_mode,product_keys_json,operator_id) VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE can_edit_basics=VALUES(can_edit_basics),can_manage_listing=VALUES(can_manage_listing),scope_mode=VALUES(scope_mode),product_keys_json=VALUES(product_keys_json),operator_id=VALUES(operator_id),updated_at=NOW()`,
    [supplierId, STORE, parsed.canEditBasics ? 1 : 0, parsed.canManageListing ? 1 : 0, parsed.scopeMode, JSON.stringify(parsed.productKeys), actorId]);
}

/** ctx.user only. SELECT-only; global series-first order serializes adminSave revocations and scope changes.
 * Mutation callers must pass their SAME physical transaction and locking=true, after basics locks. */
export async function getMibanProductActorAccess(
  db: SupplierProductPermissionsSqlExecutor, actor: MibanProductActor,
  options: { supplierId?: number; locking?: boolean } = {}
): Promise<MibanProductActorAccess> {
  const empty = (): MibanProductActorAccess => ({ products: [], supplierIds: [] });
  if (!actor || !Number.isSafeInteger(actor.id) || actor.id <= 0) return empty();
  actor = await readCurrentMibanActor(db, actor);
  const identities = supplierProductPermissionIdentities();
  if (actor.role === "super_admin") return {
    products: identities.map(product => ({ productKey: product.productKey, canEditBasics: true, canManageListing: true })),
    supplierIds: [],
  }; // No dependency on supplier infrastructure for system admins.
  if (options.supplierId !== undefined && (!Number.isSafeInteger(options.supplierId) || options.supplierId <= 0)) return empty();
  const lock = options.locking ? " FOR UPDATE" : "";
  try {
    const series = await rows(db,
      `SELECT series_key AS seriesKey,supplier_id AS supplierId FROM miban_supplier_series ORDER BY series_key${lock}`);
    const suppliers = await rows(db, `SELECT id,name,active FROM miban_suppliers ORDER BY id${lock}`);
    const members = await rows(db,
      `SELECT supplier_id AS supplierId,user_id AS userId,active FROM miban_supplier_members WHERE user_id=? ORDER BY supplier_id,user_id${lock}`, [actor.id]);
    const eligible = suppliers.filter(supplier => Number(supplier.active) === 1 &&
      (options.supplierId === undefined || Number(supplier.id) === options.supplierId) &&
      members.some(member => Number(member.supplierId) === Number(supplier.id) && Number(member.userId) === actor.id && Number(member.active) === 1))
      .sort((a, b) => Number(a.id) - Number(b.id));
    const grants = new Map<string, MibanProductActorAccess["products"][number]>();
    for (const supplier of eligible) {
      await assertMibanD10FullSupplierAccessInTransaction(db, String(supplier.id));
      const personal = await readD11CapabilitiesInTransaction(db, actor, String(supplier.id));
      const rawPermissions = await readPermissions(db, Number(supplier.id), !!options.locking);
      const permissions = { ...rawPermissions, canEditBasics: rawPermissions.canEditBasics && personal.capabilities.editBasics, canManageListing: rawPermissions.canManageListing && personal.capabilities.inventory };
      const assigned = series.filter(row => Number(row.supplierId) === Number(supplier.id)).map(row => String(row.seriesKey));
      for (const product of identities) {
        if (!supplierProductPermissionApplies(permissions, assigned, product)) continue;
        if (!permissions.canEditBasics && !permissions.canManageListing) continue;
        const previous = grants.get(product.productKey);
        grants.set(product.productKey, { productKey: product.productKey,
          canEditBasics: permissions.canEditBasics || !!previous?.canEditBasics,
          canManageListing: permissions.canManageListing || !!previous?.canManageListing });
      }
    }
    return { products: Array.from(grants.values()), supplierIds: eligible.map(supplier => Number(supplier.id)) };
  } catch (error) {
    if (missingTable(error)) return empty();
    throw error;
  }
}
export async function assertMibanProductActorPermission(
  db: SupplierProductPermissionsSqlExecutor, actor: MibanProductActor, productKey: string,
  capability: "edit" | "listing", locking = true
): Promise<void> {
  if (!validActor(actor) || !["edit", "listing"].includes(capability) ||
    !supplierProductPermissionIdentities().some(product => product.productKey === productKey)) deny();
  const access = await getMibanProductActorAccess(db, actor, { locking });
  const product = access.products.find(product => product.productKey === productKey);
  if (!product || !(capability === "edit" ? product.canEditBasics : product.canManageListing)) deny();
}

/** Real entrypoints must call this BEFORE basics/supplier locks and retain their
 * physical transaction. The legacy low-level helpers above accept an already
 * verified actor to preserve edit/listing DTO and supplier-free admin behavior. */
export async function readCurrentMibanProductActorInTransaction(
  db: SupplierProductPermissionsSqlExecutor, actor: { id: number },
): Promise<MibanProductActor> {
  return readCurrentMibanActor(db, actor);
}
