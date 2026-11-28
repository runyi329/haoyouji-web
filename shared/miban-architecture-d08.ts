import { z } from "zod";
export type D08State = "unknown" | "blocked" | "passed";
export type D08Check = { key: string; state: D08State; expected: string; actual: string | null; observedAtMs: number; source: string };
export const D08_MANUAL_KEYS = [
  "root_annual_checkout", "root_single_checkout", "root_cart_checkout", "split_native_conservation",
  "funding_owner_anchor_chain", "historical_datetime_interpretation", "production_session_timezone",
  "runtime_directory_bundle", "request_migration_identity_separation", "request_initializers_readonly",
  "backup_consistent_snapshot", "isolated_restore_relationships", "csrf_cookie_origin",
  "uncertain_payment_recovery", "logistics_manual_fallback", "operators_rpo_rto_approval",
  "compatible_rollback_program",
] as const;
export type D08EvidenceKey = typeof D08_MANUAL_KEYS[number];
const uuid = z.string().uuid();
export const d08ScopeSchema = z.object({
  entries: z.array(z.enum(["annual", "single", "cart"])).min(1).max(3),
  supplierIds: z.array(z.string().regex(/^[1-9]\d{0,19}$/)).min(1).max(100),
  assetCodes: z.array(z.string().regex(/^[A-Z][A-Z0-9]{1,15}$/)).min(1).max(36),
  runtimeDirectory: z.string().min(1).max(500), bundleHash: z.string().regex(/^[a-f0-9]{64}$/),
  rpoMs: z.number().int().min(0), rtoMs: z.number().int().positive(),
}).strict();
export type D08Scope = z.infer<typeof d08ScopeSchema>;
export const d08CommandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("plan"), requestId: uuid, releaseId: uuid, expectedVersion: z.string().regex(/^\d+$/), scope: d08ScopeSchema }).strict(),
  z.object({ action: z.literal("check"), requestId: uuid, releaseId: uuid, expectedVersion: z.string().regex(/^\d+$/) }).strict(),
  z.object({ action: z.literal("evidence"), requestId: uuid, releaseId: uuid, expectedVersion: z.string().regex(/^\d+$/), key: z.enum(D08_MANUAL_KEYS), state: z.enum(["unknown", "blocked", "passed"]), reference: z.string().trim().min(1).max(500), artifactHash: z.string().regex(/^[a-f0-9]{64}$/), note: z.string().trim().min(1).max(1000) }).strict(),
  z.object({ action: z.enum(["open", "close"]), requestId: uuid, releaseId: uuid, expectedVersion: z.string().regex(/^\d+$/), note: z.string().trim().min(1).max(1000) }).strict(),
]);
export type D08Command = z.infer<typeof d08CommandSchema>;
export type D08Status = { state: D08State; releaseId: string | null; version: string; writeState: "closed" | "open"; scope: D08Scope | null; checks: D08Check[]; checkedAtMs: number | null; checkHash: string | null; manifestHash: string | null; actorId: number };
export const D08_WARNING = "通过只代表记录的检查和人工签字，不能替代生产根付款、渠道到账或恢复演练。回退关闭写入口并保留新表和上线证据，不删表、不恢复旧备份。";
