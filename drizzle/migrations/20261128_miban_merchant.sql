-- Reviewed explicit migration. Do not run on production as part of this development task.
-- No seller seeds, no historical reassignment, no foreign/global role changes.
CREATE TABLE IF NOT EXISTS miban_merchant_profiles (
  supplier_id INT NOT NULL PRIMARY KEY, version INT NOT NULL, profile_json JSON NOT NULL,
  reviewed_by INT NULL, reviewed_at BIGINT NULL, updated_by INT NOT NULL, updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS miban_merchant_requests (
  request_key VARCHAR(80) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  supplier_id INT NOT NULL, actor_id INT NOT NULL, request_id CHAR(36) COLLATE utf8mb4_bin NOT NULL,
  input_hash CHAR(64) NOT NULL, response_json JSON NOT NULL, created_at BIGINT NOT NULL,
  KEY idx_merchant_request_supplier (supplier_id,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS miban_merchant_audits (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, supplier_id INT NOT NULL, actor_id INT NOT NULL,
  request_id CHAR(36) COLLATE utf8mb4_bin NOT NULL, before_version INT NOT NULL, after_version INT NOT NULL,
  before_json JSON NULL, after_json JSON NOT NULL, created_at BIGINT NOT NULL,
  KEY idx_merchant_audit_supplier (supplier_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS miban_order_sellers (
  order_id INT NOT NULL PRIMARY KEY, supplier_id INT NULL, seller_json JSON NOT NULL,
  actor_id INT NOT NULL, captured_at BIGINT NOT NULL,
  KEY idx_order_seller_supplier (supplier_id,order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
