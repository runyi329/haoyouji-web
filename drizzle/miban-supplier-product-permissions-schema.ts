import { sql } from "drizzle-orm";
import { mysqlTable, varchar, int, json, datetime, boolean, primaryKey } from "drizzle-orm/mysql-core";

export const mibanSupplierProductPermissions = mysqlTable("miban_supplier_product_permissions", {
  supplierId: int("supplier_id").notNull(),
  storefront: varchar("storefront", { length: 32 }).notNull(),
  canEditBasics: boolean("can_edit_basics").default(false).notNull(),
  canManageListing: boolean("can_manage_listing").default(false).notNull(),
  scopeMode: varchar("scope_mode", { length: 16 }).$type<"series" | "products">().default("series").notNull(),
  productKeysJson: json("product_keys_json").$type<string[]>().notNull(),
  operatorId: int("operator_id").notNull(),
  updatedAt: datetime("updated_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, table => [primaryKey({ columns: [table.supplierId, table.storefront] })]);
