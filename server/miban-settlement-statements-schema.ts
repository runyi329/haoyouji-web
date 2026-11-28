import {
  int,
  bigint,
  json,
  mysqlTable,
  varchar,
  char,
  primaryKey,
  uniqueIndex,
  index,
  boolean,
} from "drizzle-orm/mysql-core";
export const mibanSettlementStatements = mysqlTable(
  "miban_settlement_statements",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    supplierId: int("supplier_id").notNull(),
    startAt: bigint("start_at", { mode: "number" }).notNull(),
    endAt: bigint("end_at", { mode: "number" }).notNull(),
    revision: int("revision").notNull(),
    version: int("version").notNull(),
    contentHash: char("content_hash", { length: 64 }).notNull(),
    platformActor: int("platform_actor"),
    supplierActor: int("supplier_actor"),
    openDispute: boolean("open_dispute").notNull(),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  t => [
    uniqueIndex("uk_mb_stmt_period").on(t.supplierId, t.startAt, t.endAt),
    index("idx_mb_stmt_supplier").on(t.supplierId, t.id),
  ]
);
export const mibanSettlementStatementRevisions = mysqlTable(
  "miban_settlement_statement_revisions",
  {
    statementId: varchar("statement_id", { length: 36 }).notNull(),
    revision: int("revision").notNull(),
    asOf: bigint("as_of", { mode: "number" }).notNull(),
    contentHash: char("content_hash", { length: 64 }).notNull(),
    snapshotJson: json("snapshot_json").notNull(),
  },
  t => [primaryKey({ columns: [t.statementId, t.revision] })]
);
export const mibanSettlementStatementOrders = mysqlTable(
  "miban_settlement_statement_orders",
  {
    orderId: varchar("order_id", { length: 20 }).primaryKey(),
    supplierId: int("supplier_id").notNull(),
    statementId: varchar("statement_id", { length: 36 }).notNull(),
  },
  t => [index("idx_mb_stmt_orders").on(t.statementId)]
);
export const mibanSettlementStatementEvents = mysqlTable(
  "miban_settlement_statement_events",
  {
    eventKey: varchar("event_key", { length: 160 }).primaryKey(),
    statementId: varchar("statement_id", { length: 36 }).notNull(),
    revision: int("revision").notNull(),
    statementVersion: int("statement_version").notNull(),
    actorId: int("actor_id").notNull(),
    action: varchar("action", { length: 40 }).notNull(),
    inputHash: char("input_hash", { length: 64 }).notNull(),
    eventJson: json("event_json").notNull(),
    responseJson: json("response_json").notNull(),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  t => [index("idx_mb_stmt_events").on(t.statementId, t.createdAt)]
);
export const MIBAN_SETTLEMENT_STATEMENTS_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_settlement_statements (id VARCHAR(36) COLLATE utf8mb4_bin PRIMARY KEY,supplier_id INT NOT NULL,start_at BIGINT NOT NULL,end_at BIGINT NOT NULL,revision INT NOT NULL,version INT NOT NULL,content_hash CHAR(64) NOT NULL,platform_actor INT NULL,supplier_actor INT NULL,open_dispute BOOLEAN NOT NULL,created_at BIGINT NOT NULL,UNIQUE KEY uk_mb_stmt_period(supplier_id,start_at,end_at),KEY idx_mb_stmt_supplier(supplier_id,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_settlement_statement_revisions (statement_id VARCHAR(36) COLLATE utf8mb4_bin NOT NULL,revision INT NOT NULL,as_of BIGINT NOT NULL,content_hash CHAR(64) NOT NULL,snapshot_json JSON NOT NULL,PRIMARY KEY(statement_id,revision)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_settlement_statement_orders (order_id VARCHAR(20) COLLATE utf8mb4_bin PRIMARY KEY,supplier_id INT NOT NULL,statement_id VARCHAR(36) COLLATE utf8mb4_bin NOT NULL,KEY idx_mb_stmt_orders(statement_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_settlement_statement_events (event_key VARCHAR(160) COLLATE utf8mb4_bin PRIMARY KEY,statement_id VARCHAR(36) COLLATE utf8mb4_bin NOT NULL,revision INT NOT NULL,statement_version INT NOT NULL,actor_id INT NOT NULL,action VARCHAR(40) NOT NULL,input_hash CHAR(64) NOT NULL,event_json JSON NOT NULL,response_json JSON NOT NULL,created_at BIGINT NOT NULL,KEY idx_mb_stmt_events(statement_id,created_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
