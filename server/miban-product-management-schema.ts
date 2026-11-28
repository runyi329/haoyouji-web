/** Listing-only infrastructure. No import-time execution, stock seeds, ALTER or money tables. */
export const MIBAN_PRODUCT_LISTING_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_product_listing_requests (
    storefront VARCHAR(32) COLLATE utf8mb4_bin NOT NULL, operator_id INT NOT NULL,
    request_id CHAR(36) COLLATE utf8mb4_bin NOT NULL,
    product_key VARCHAR(80) COLLATE utf8mb4_bin NOT NULL,
    sku_id VARCHAR(80) COLLATE utf8mb4_bin NOT NULL,
    input_hash CHAR(64) NOT NULL, response_json JSON NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (storefront,operator_id,request_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_product_listing_audits (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    storefront VARCHAR(32) COLLATE utf8mb4_bin NOT NULL,
    product_key VARCHAR(80) COLLATE utf8mb4_bin NOT NULL,
    sku_id VARCHAR(80) COLLATE utf8mb4_bin NOT NULL,
    operator_id INT NOT NULL, request_id CHAR(36) COLLATE utf8mb4_bin NOT NULL,
    before_json JSON NOT NULL, after_json JSON NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_mb_listing_audit_request (storefront,operator_id,request_id),
    KEY idx_mb_listing_audit_sku (storefront,product_key,sku_id,id),
    KEY idx_mb_listing_audit_operator (storefront,operator_id,id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
