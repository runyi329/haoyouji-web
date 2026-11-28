-- Explicit approved infrastructure migration only. No seeds or history reassignment.
CREATE TABLE IF NOT EXISTS miban_settlement_rules (
    supplier_id INT NOT NULL, version INT NOT NULL, rule_json JSON NOT NULL,
    saved_at BIGINT NOT NULL, order_cutoff INT NOT NULL, actor_id INT NOT NULL,
    PRIMARY KEY (supplier_id,version)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miban_settlement_ledgers (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, order_id INT NOT NULL, supplier_id INT NULL,
    version INT NOT NULL, snapshot_json JSON NOT NULL, state_json JSON NOT NULL,
    external_payment_json JSON NULL, review_flag_json JSON NULL, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL,
    UNIQUE KEY uk_mb_settlement_order (order_id), KEY idx_mb_settlement_supplier (supplier_id,id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miban_settlement_events (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, event_key VARCHAR(200) COLLATE utf8mb4_bin NOT NULL,
    ledger_id INT NULL, supplier_id INT NULL, actor_id INT NOT NULL, action VARCHAR(40) NOT NULL,
    input_hash CHAR(64) NOT NULL, before_json JSON NULL, after_json JSON NOT NULL, response_json JSON NOT NULL,
    evidence_reference VARCHAR(160) NULL, note VARCHAR(500) NULL, created_at BIGINT NOT NULL,
    UNIQUE KEY uk_mb_settlement_event (event_key), KEY idx_mb_settlement_audit (ledger_id,id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
