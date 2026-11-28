-- Empty schema only. Production execution requires separate approval.

CREATE TABLE IF NOT EXISTS miban_operation_tasks (
    task_key VARCHAR(160) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, order_id INT NOT NULL, supplier_id INT NULL, case_id INT NULL,
    category VARCHAR(32) NOT NULL, audience VARCHAR(16) NOT NULL, title VARCHAR(128) NOT NULL, status VARCHAR(16) NOT NULL,
    version INT NOT NULL, assignee_id INT NULL, source_hash CHAR(64) NOT NULL, source_at BIGINT NOT NULL, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL,
    KEY idx_mb_ops_tasks_order (order_id,task_key), KEY idx_mb_ops_tasks_supplier (supplier_id,audience,status,updated_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miban_operation_outbox (
    event_key VARCHAR(160) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, order_id INT NOT NULL, event_type VARCHAR(32) NOT NULL,
    actor_id INT NOT NULL, input_hash CHAR(64) NOT NULL, payload_json JSON NOT NULL, status VARCHAR(16) NOT NULL,
    attempts INT NOT NULL DEFAULT 0, last_error VARCHAR(256) NULL, next_attempt_at BIGINT NOT NULL, created_at BIGINT NOT NULL, delivered_at BIGINT NULL,
    KEY idx_mb_ops_outbox_due (status,next_attempt_at,event_key), KEY idx_mb_ops_outbox_order (order_id,status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miban_operation_inbox (
    notification_id CHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, event_key VARCHAR(160) COLLATE utf8mb4_bin NOT NULL,
    order_id INT NOT NULL, recipient_id INT NOT NULL, audience VARCHAR(16) NOT NULL, supplier_id INT NULL, created_at BIGINT NOT NULL, read_at BIGINT NULL,
    UNIQUE KEY uk_mb_ops_inbox_recipient (event_key,recipient_id,audience), KEY idx_mb_ops_inbox_user (recipient_id,audience,created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miban_operation_state (
    order_id INT NOT NULL PRIMARY KEY, source_hash CHAR(64) NOT NULL, revision INT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miban_operation_requests (
    request_key VARCHAR(80) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, input_hash CHAR(64) NOT NULL, response_json JSON NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miban_operation_audits (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, task_key VARCHAR(160) COLLATE utf8mb4_bin NOT NULL, actor_id INT NOT NULL,
    request_id CHAR(36) COLLATE utf8mb4_bin NOT NULL, note VARCHAR(1000) NOT NULL, created_at BIGINT NOT NULL, KEY idx_mb_ops_audit_task (task_key,id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miban_operation_rules (
    rule_key VARCHAR(16) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, version INT NOT NULL, shipping_hours INT NULL, aftersale_hours INT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miban_operation_cursor (
    cursor_key VARCHAR(16) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, last_order_id INT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miban_operation_refund_failures (
    failure_key VARCHAR(80) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, order_id INT NOT NULL, case_id INT NOT NULL, actor_id INT NOT NULL,
    input_hash CHAR(64) NOT NULL, failure_code VARCHAR(64) NOT NULL, created_at BIGINT NOT NULL,
    KEY idx_mb_ops_refund_failure_order (order_id,case_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
