-- C history reconciliation: empty sidecars only. No original seller/payment/scope/ledger updates.
CREATE TABLE IF NOT EXISTS miban_legacy_reconciliation_cases (
 order_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, version INT NOT NULL, updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS miban_legacy_reconciliation_evidence (
 id CHAR(36) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, order_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL, evidence_json JSON NOT NULL,
 KEY idx_mb_legacy_evidence_order(order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS miban_legacy_reconciliation_audits (
 request_id CHAR(36) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, order_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL, actor_id INT NOT NULL,
 action VARCHAR(32) NOT NULL, input_hash CHAR(64) NOT NULL, before_json JSON NULL, after_json JSON NOT NULL, response_json JSON NOT NULL, created_at BIGINT NOT NULL,
 KEY idx_mb_legacy_audit_order(order_id,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS miban_legacy_reconciliation_claims (
 source_kind VARCHAR(32) COLLATE utf8mb4_bin NOT NULL, source_entry_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL, asset_code VARCHAR(16) COLLATE utf8mb4_bin NOT NULL,
 order_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL, evidence_id CHAR(36) COLLATE utf8mb4_bin NOT NULL, amount VARCHAR(40) NOT NULL, source_digest CHAR(64) NOT NULL,
 PRIMARY KEY(source_kind,source_entry_id,asset_code,order_id), UNIQUE KEY uk_mb_legacy_claim_evidence(evidence_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
