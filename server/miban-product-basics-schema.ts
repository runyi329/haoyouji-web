/** Empty-table infrastructure only: no import-time execution, seeds or wallet-transaction DDL. */
export const MIBAN_PRODUCT_BASICS_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_product_basics (
    storefront VARCHAR(32) COLLATE utf8mb4_bin NOT NULL,
    product_key VARCHAR(80) COLLATE utf8mb4_bin NOT NULL,
    version INT NOT NULL, override_json JSON NOT NULL, operator_id INT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (storefront,product_key)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_product_basics_requests (
    storefront VARCHAR(32) COLLATE utf8mb4_bin NOT NULL, operator_id INT NOT NULL,
    request_id CHAR(36) COLLATE utf8mb4_bin NOT NULL, product_key VARCHAR(80) COLLATE utf8mb4_bin NOT NULL,
    input_hash CHAR(64) NOT NULL, response_json JSON NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (storefront,operator_id,request_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_product_basics_audits (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    storefront VARCHAR(32) COLLATE utf8mb4_bin NOT NULL,
    product_key VARCHAR(80) COLLATE utf8mb4_bin NOT NULL, operator_id INT NOT NULL,
    request_id CHAR(36) NOT NULL, before_version INT NOT NULL, after_version INT NOT NULL,
    before_json JSON NOT NULL, after_json JSON NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_mb_basics_audit_product (storefront,product_key,id),
    KEY idx_mb_basics_audit_operator (storefront,operator_id,id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
