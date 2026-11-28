import { mysqlTable, bigint, varchar, char, json, primaryKey } from "drizzle-orm/mysql-core";
const big = (name: string) => bigint(name, { mode: "bigint", unsigned: true });
export const mibanD11MemberCapabilities = mysqlTable("miban_d11_member_capabilities", {
  supplierId: big("supplier_id").notNull(), userId: big("user_id").notNull(), memberId: varchar("member_id", { length: 20 }).notNull(),
  version: big("version").notNull(), responsibility: varchar("responsibility", { length: 20 }).notNull(), jobTitle: varchar("job_title", { length: 80 }).notNull(),
  capabilitiesJson: json("capabilities_json").notNull(), operatorId: big("operator_id").notNull(), updatedAtMs: big("updated_at_ms").notNull(),
}, t => [primaryKey({ columns: [t.supplierId, t.userId] })]);
export const mibanD11CapabilityRequests = mysqlTable("miban_d11_capability_requests", {
  operatorId: big("operator_id").notNull(), requestId: char("request_id", { length: 36 }).notNull(), supplierId: big("supplier_id").notNull(),
  inputHash: char("input_hash", { length: 64 }).notNull(), responseJson: json("response_json").notNull(), createdAtMs: big("created_at_ms").notNull(),
}, t => [primaryKey({ columns: [t.operatorId, t.requestId] })]);
export const mibanD11CapabilityAudits = mysqlTable("miban_d11_capability_audits", {
  id: char("id", { length: 36 }).notNull().primaryKey(), supplierId: big("supplier_id").notNull(), userId: big("user_id").notNull(),
  operatorId: big("operator_id").notNull(), requestId: char("request_id", { length: 36 }), eventType: varchar("event_type", { length: 40 }).notNull(),
  beforeJson: json("before_json").notNull(), afterJson: json("after_json").notNull(), note: varchar("note", { length: 500 }).notNull(), createdAtMs: big("created_at_ms").notNull(),
});
export const MIBAN_D11_CAPABILITIES_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_d11_member_capabilities (supplier_id BIGINT UNSIGNED NOT NULL,user_id BIGINT UNSIGNED NOT NULL,member_id VARCHAR(20) NOT NULL,version BIGINT UNSIGNED NOT NULL,responsibility VARCHAR(20) NOT NULL,job_title VARCHAR(80) NOT NULL,capabilities_json JSON NOT NULL,operator_id BIGINT UNSIGNED NOT NULL,updated_at_ms BIGINT UNSIGNED NOT NULL,PRIMARY KEY(supplier_id,user_id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS miban_d11_capability_requests (operator_id BIGINT UNSIGNED NOT NULL,request_id CHAR(36) NOT NULL,supplier_id BIGINT UNSIGNED NOT NULL,input_hash CHAR(64) NOT NULL,response_json JSON NOT NULL,created_at_ms BIGINT UNSIGNED NOT NULL,PRIMARY KEY(operator_id,request_id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS miban_d11_capability_audits (id CHAR(36) NOT NULL,supplier_id BIGINT UNSIGNED NOT NULL,user_id BIGINT UNSIGNED NOT NULL,operator_id BIGINT UNSIGNED NOT NULL,request_id CHAR(36) NULL,event_type VARCHAR(40) NOT NULL,before_json JSON NOT NULL,after_json JSON NOT NULL,note VARCHAR(500) NOT NULL,created_at_ms BIGINT UNSIGNED NOT NULL,PRIMARY KEY(id),KEY supplier_page(supplier_id,created_at_ms)) ENGINE=InnoDB`,
] as const;
