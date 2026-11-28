/** Infrastructure definition only. Explicit permission submission ensures outside the business transaction. */
export const MIBAN_SUPPLIER_PRODUCT_PERMISSIONS_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_supplier_product_permissions (
    supplier_id INT NOT NULL,
    storefront VARCHAR(32) COLLATE utf8mb4_bin NOT NULL,
    can_edit_basics TINYINT(1) NOT NULL DEFAULT 0,
    can_manage_listing TINYINT(1) NOT NULL DEFAULT 0,
    scope_mode VARCHAR(16) COLLATE utf8mb4_bin NOT NULL DEFAULT 'series',
    product_keys_json JSON NOT NULL,
    operator_id INT NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (supplier_id,storefront)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
