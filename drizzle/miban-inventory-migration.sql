-- D inventory sidecars only. Prepare outside authorized business transactions.
-- Never executes automatically on read; original stock_qty is not copied.

CREATE TABLE IF NOT EXISTS miban_inventory_permissions (supplier_id BIGINT UNSIGNED NOT NULL, storefront VARCHAR(40) NOT NULL, version BIGINT UNSIGNED NOT NULL DEFAULT 0, can_manage_inventory TINYINT NOT NULL DEFAULT 0, scope_mode VARCHAR(20) NOT NULL, product_keys_json JSON NOT NULL, operator_id BIGINT UNSIGNED NOT NULL, updated_at_ms BIGINT UNSIGNED NOT NULL, PRIMARY KEY (supplier_id,storefront)) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS miban_inventory_versions (product_key VARCHAR(80) NOT NULL, sku_id VARCHAR(80) NOT NULL, version BIGINT UNSIGNED NOT NULL DEFAULT 0, PRIMARY KEY (product_key,sku_id)) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS miban_inventory_rules (supplier_id BIGINT UNSIGNED NOT NULL, product_key VARCHAR(80) NOT NULL, sku_id VARCHAR(80) NOT NULL, threshold_qty INT NULL, version BIGINT UNSIGNED NOT NULL DEFAULT 0, PRIMARY KEY (supplier_id,product_key,sku_id)) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS miban_inventory_requests (storefront VARCHAR(40) NOT NULL, operator_id BIGINT UNSIGNED NOT NULL, request_id CHAR(36) NOT NULL, supplier_id BIGINT UNSIGNED NOT NULL, input_hash CHAR(64) NOT NULL, response_json JSON NOT NULL, PRIMARY KEY (storefront,operator_id,request_id)) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS miban_inventory_audits (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, supplier_id BIGINT UNSIGNED NOT NULL, product_key VARCHAR(80) NULL, sku_id VARCHAR(80) NULL, event_type VARCHAR(40) NOT NULL, operator_id BIGINT UNSIGNED NULL, request_id VARCHAR(100) NOT NULL, before_json JSON NOT NULL, after_json JSON NOT NULL, note VARCHAR(500) NOT NULL, observed_at_ms BIGINT UNSIGNED NOT NULL, PRIMARY KEY (id), KEY supplier_page (supplier_id,id)) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS miban_inventory_aftersale_movements (case_id BIGINT UNSIGNED NOT NULL, execution_id CHAR(36) NOT NULL, order_id BIGINT UNSIGNED NOT NULL, supplier_id BIGINT UNSIGNED NOT NULL, product_key VARCHAR(80) NOT NULL, sku_id VARCHAR(80) NOT NULL, direction VARCHAR(40) NOT NULL, quantity INT NOT NULL, input_hash CHAR(64) NOT NULL, evidence_hash CHAR(64) NOT NULL, response_json JSON NOT NULL, PRIMARY KEY (execution_id,product_key,sku_id,direction), KEY order_sku (order_id,product_key,sku_id)) ENGINE=InnoDB;
