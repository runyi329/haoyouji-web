-- Explicit pre-release migration; not executed in sandbox or production.
-- New tables only. Legacy miban_aftersale_requests remains read-only.

CREATE TABLE IF NOT EXISTS miban_aftersale_cases (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, order_id INT NOT NULL, order_no VARCHAR(32) NOT NULL,
    user_id INT NOT NULL, supplier_id INT NULL, type VARCHAR(16) NOT NULL, reason TEXT NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'pending', refund_status VARCHAR(16) NOT NULL,
    admin_reply TEXT NULL, wallet_payments_json JSON NULL, version INT NOT NULL DEFAULT 1,
    active_order_id INT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_mb_aftersale_active_order (active_order_id), KEY idx_mb_aftersale_buyer (user_id,id),
    KEY idx_mb_aftersale_supplier (supplier_id,id), KEY idx_mb_aftersale_order (order_id,id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miban_aftersale_events (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, case_id INT NOT NULL, actor_id INT NOT NULL,
    request_id CHAR(36) NOT NULL, action VARCHAR(32) NOT NULL, input_hash CHAR(64) NOT NULL,
    before_json JSON NULL, after_json JSON NOT NULL, response_json JSON NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_mb_aftersale_request (actor_id,request_id), KEY idx_mb_aftersale_event_case (case_id,id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
