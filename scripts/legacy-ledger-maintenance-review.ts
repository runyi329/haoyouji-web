/**
 * QAS-01 offline review ONLY. No DB imports, credentials, timers, request hooks
 * or execution on import. Original maintenance source is text, NOT callable SQL.
 * A production migration/data repair needs a separately reviewed runner with
 * scoped authorization, backup/rollback, timezone and exact row/DDL evidence.
 * Never treat these historical predicates as proof of accidental deletion.
 */
import { pathToFileURL } from 'node:url';

export interface LegacyLedgerMaintenanceReview {
  readonly name: string;
  readonly risk: string;
  readonly scope: string;
  readonly state: 'review-required-execution-disabled';
  readonly originalSource: string;
}

export const LEGACY_LEDGER_MAINTENANCE_REVIEW: readonly LegacyLedgerMaintenanceReview[] = Object.freeze([
  {
    "name": "ensureSoftDeleteColumns",
    "risk": "schema",
    "scope": "ledger_records.deleted_at/deleted_by",
    "state": "review-required-execution-disabled",
    "originalSource": "async function ensureSoftDeleteColumns() {\n  if (_softDeleteMigrated) return;\n  try {\n    const db = await getLedgerDb();\n    if (!db) return;\n    // 尝试添加列，如果已存在则忽略\n    await db.execute(sql`ALTER TABLE ledger_records ADD COLUMN deleted_at TIMESTAMP NULL DEFAULT NULL`);\n  } catch (e: any) {\n    // 列已存在时忽略错误\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[ensureSoftDeleteColumns] deleted_at error:', e.message);\n    }\n  }\n  try {\n    const db = await getLedgerDb();\n    if (!db) return;\n    await db.execute(sql`ALTER TABLE ledger_records ADD COLUMN deleted_by INT NULL DEFAULT NULL`);\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[ensureSoftDeleteColumns] deleted_by error:', e.message);\n    }\n  }\n  _softDeleteMigrated = true;\n}"
  },
  {
    "name": "ensurePermissionFieldTypes",
    "risk": "schema",
    "scope": "ledger_members.permission_*; ledgers.default_permission_* ENUM",
    "state": "review-required-execution-disabled",
    "originalSource": "async function ensurePermissionFieldTypes() {\n  if (_permissionFieldsMigrated) return;\n  const conn = await getDbConnection();\n  if (!conn) { _permissionFieldsMigrated = true; return; }\n  // 修复 ledger_members 的权限字段类型\n  const memberFields = [\n    { col: 'permission_view', def: `ENUM('all','own','none') NOT NULL DEFAULT 'all'` },\n    { col: 'permission_add', def: `ENUM('all','own','none') NOT NULL DEFAULT 'all'` },\n    { col: 'permission_edit', def: `ENUM('all','own','none') NOT NULL DEFAULT 'own'` },\n    { col: 'permission_delete', def: `ENUM('all','own','none') NOT NULL DEFAULT 'own'` },\n  ];\n  for (const f of memberFields) {\n    try {\n      await conn.execute(`ALTER TABLE ledger_members MODIFY COLUMN \\`${f.col}\\` ${f.def}`);\n      console.log(`[ensurePermissionFieldTypes] ${f.col} 类型已修复`);\n    } catch (e: any) {\n      // 如果已经是正确类型则忽略\n      if (!e.message?.includes('already') && !e.message?.includes('Duplicate')) {\n        console.error(`[ensurePermissionFieldTypes] ${f.col} error:`, e.message);\n      }\n    }\n  }\n  // 修复 ledgers 的默认权限字段类型\n  const ledgerFields = [\n    { col: 'default_permission_view', def: `ENUM('all','own','none') NOT NULL DEFAULT 'all'` },\n    { col: 'default_permission_add', def: `ENUM('all','own','none') NOT NULL DEFAULT 'all'` },\n    { col: 'default_permission_edit', def: `ENUM('all','own','none') NOT NULL DEFAULT 'own'` },\n    { col: 'default_permission_delete', def: `ENUM('all','own','none') NOT NULL DEFAULT 'own'` },\n  ];\n  for (const f of ledgerFields) {\n    try {\n      await conn.execute(`ALTER TABLE ledgers MODIFY COLUMN \\`${f.col}\\` ${f.def}`);\n      console.log(`[ensurePermissionFieldTypes] ledgers.${f.col} 类型已修复`);\n    } catch (e: any) {\n      if (!e.message?.includes('already') && !e.message?.includes('Duplicate')) {\n        console.error(`[ensurePermissionFieldTypes] ledgers.${f.col} error:`, e.message);\n      }\n    }\n  }\n  _permissionFieldsMigrated = true;\n}"
  },
  {
    "name": "ensureBackupPermissionColumn",
    "risk": "schema",
    "scope": "ledger_members.permission_backup",
    "state": "review-required-execution-disabled",
    "originalSource": "async function ensureBackupPermissionColumn() {\n  if (_backupPermissionMigrated) return;\n  try {\n    const db = await getLedgerDb();\n    if (!db) return;\n    // 添加 permission_backup 字段\n    await db.execute(sql`ALTER TABLE ledger_members ADD COLUMN permission_backup ENUM('allow','none') NOT NULL DEFAULT 'allow'`);\n    console.log('[ensureBackupPermissionColumn] permission_backup 字段添加成功');\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[ensureBackupPermissionColumn] error:', e.message);\n    }\n  }\n  _backupPermissionMigrated = true;\n}"
  },
  {
    "name": "dropUniqueKeyConstraint",
    "risk": "index-drop",
    "scope": "ledger_members.unique_ledger_user",
    "state": "review-required-execution-disabled",
    "originalSource": "async function dropUniqueKeyConstraint() {\n  if (_uniqueKeyDropped) return;\n  try {\n    const conn = await getDbConnection();\n    if (!conn) return;\n    await conn.execute('ALTER TABLE ledger_members DROP INDEX unique_ledger_user');\n    console.log('[dropUniqueKeyConstraint] unique_ledger_user 索引已删除');\n  } catch (e: any) {\n    // 索引不存在时忽略错误\n    if (!e.message?.includes(\"check that it exists\") && !e.message?.includes(\"Can't DROP\")) {\n      console.error('[dropUniqueKeyConstraint] error:', e.message);\n    }\n  }\n  _uniqueKeyDropped = true;\n}"
  },
  {
    "name": "cleanDuplicateAIMembers",
    "risk": "historical-delete",
    "scope": "ledger_members duplicate AI and userId=0",
    "state": "review-required-execution-disabled",
    "originalSource": "async function cleanDuplicateAIMembers() {\n  if (_duplicateAICleaned) return;\n  try {\n    const conn = await getDbConnection();\n    if (!conn) return;\n    // 查找所有重复的AI分身（同一个ledgerId+userId有多条member_type='ai'的记录）\n    const [duplicates] = await conn.execute(\n      `SELECT ledgerId, userId, COUNT(*) as cnt, MIN(id) as keepId \n       FROM ledger_members \n       WHERE member_type = 'ai' \n       GROUP BY ledgerId, userId \n       HAVING cnt > 1`\n    ) as any;\n    \n    if (duplicates && duplicates.length > 0) {\n      for (const dup of duplicates) {\n        await conn.execute(\n          'DELETE FROM ledger_members WHERE ledgerId = ? AND userId = ? AND member_type = ? AND id != ?',\n          [dup.ledgerId, dup.userId, 'ai', dup.keepId]\n        );\n        console.log(`[cleanDuplicateAI] 清理账本${dup.ledgerId}用户${dup.userId}的${dup.cnt - 1}条重复AI分身`);\n      }\n    }\n    // 额外清理userId=0的孤立AI分身（旧版本遗留数据）\n    const [legacyAI] = await conn.execute(\n      `SELECT id, ledgerId FROM ledger_members WHERE member_type = 'ai' AND userId = 0`\n    ) as any;\n    if (legacyAI && legacyAI.length > 0) {\n      const legacyIds = legacyAI.map((r: any) => r.id);\n      await conn.execute(\n        `DELETE FROM ledger_members WHERE id IN (${legacyIds.join(',')})`\n      );\n      console.log(`[cleanDuplicateAI] 清理${legacyAI.length}条userId=0的旧版AI分身`);\n    }\n  } catch (e: any) {\n    console.error('[cleanDuplicateAI] error:', e.message);\n  }\n  _duplicateAICleaned = true;\n}"
  },
  {
    "name": "ensureFunderRole",
    "risk": "schema",
    "scope": "ledger_members.role ENUM funder",
    "state": "review-required-execution-disabled",
    "originalSource": "async function ensureFunderRole() {\n  if (_funderRoleMigrated) return;\n  try {\n    const conn = await getDbConnection();\n    if (!conn) return;\n    // MySQL 修改 ENUM 需要 MODIFY COLUMN，包含所有已有值\n    await conn.execute(\n      `ALTER TABLE ledger_members MODIFY COLUMN role ENUM('owner','admin','member','funder') NOT NULL DEFAULT 'member'`\n    );\n    console.log('[ensureFunderRole] role 枚举已扩展为包含 funder');\n  } catch (e: any) {\n    // 如果已经包含 funder 则忽略\n    if (!e.message?.includes('funder')) {\n      console.error('[ensureFunderRole] error:', e.message);\n    }\n  }\n  _funderRoleMigrated = true;\n}"
  },
  {
    "name": "ensureLedgerFeaturesColumns",
    "risk": "schema",
    "scope": "reimbursement/pending columns and idx_pending_type",
    "state": "review-required-execution-disabled",
    "originalSource": "async function ensureLedgerFeaturesColumns() {\n  if (_ledgerFeaturesMigrated) return;\n  try {\n    const db = await getLedgerDb();\n    if (!db) return;\n    // 添加 enable_reimbursement 字段\n    await db.execute(sql`ALTER TABLE ledgers ADD COLUMN enable_reimbursement TINYINT DEFAULT 1 NOT NULL COMMENT '是否启用报销功能（1=启用，0=禁用）'`);\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[ensureLedgerFeaturesColumns] enable_reimbursement error:', e.message);\n    }\n  }\n  try {\n    const db = await getLedgerDb();\n    if (!db) return;\n    // 添加 enable_pending 字段\n    await db.execute(sql`ALTER TABLE ledgers ADD COLUMN enable_pending TINYINT DEFAULT 0 NOT NULL COMMENT '是否启用待结功能（1=启用，0=禁用）'`);\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[ensureLedgerFeaturesColumns] enable_pending error:', e.message);\n    }\n  }\n  try {\n    const db = await getLedgerDb();\n    if (!db) return;\n    // 添加 pending_type 字段\n    await db.execute(sql`ALTER TABLE ledger_records ADD COLUMN pending_type ENUM('receivable', 'payable') DEFAULT NULL COMMENT '待结类型（receivable=代收，payable=代付，NULL=无）'`);\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[ensureLedgerFeaturesColumns] pending_type error:', e.message);\n    }\n  }\n  try {\n    const db = await getLedgerDb();\n    if (!db) return;\n    // 添加 pending_include_stats 字段\n    await db.execute(sql`ALTER TABLE ledger_records ADD COLUMN pending_include_stats TINYINT DEFAULT 1 COMMENT '待结账目是否计入统计（0=仅显示不计入，1=显示并计入）'`);\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[ensureLedgerFeaturesColumns] pending_include_stats error:', e.message);\n    }\n  }\n  try {\n    const db = await getLedgerDb();\n    if (!db) return;\n    // 添加 pending_default_include_stats 字段（账本级别默认统计模式）\n    await db.execute(sql`ALTER TABLE ledgers ADD COLUMN pending_default_include_stats TINYINT DEFAULT 1 NOT NULL COMMENT '待结默认统计模式（0=仅显示不计入，1=显示并计入）'`);\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[ensureLedgerFeaturesColumns] pending_default_include_stats error:', e.message);\n    }\n  }\n  try {\n    const db = await getLedgerDb();\n    if (!db) return;\n    // 创建索引\n    await db.execute(sql`CREATE INDEX idx_pending_type ON ledger_records(pending_type)`);\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate key')) {\n      console.error('[ensureLedgerFeaturesColumns] idx_pending_type error:', e.message);\n    }\n  }\n  _ledgerFeaturesMigrated = true;\n  console.log('[ensureLedgerFeaturesColumns] 账本功能字段迁移完成');\n}"
  },
  {
    "name": "ensureOpinionBookColumns",
    "risk": "schema-and-historical-update",
    "scope": "category type, opinion book category rewrite and rating/guest fields",
    "state": "review-required-execution-disabled",
    "originalSource": "async function ensureOpinionBookColumns() {\n  if (_opinionBookMigrated) return;\n  const db = await getLedgerDb();\n  if (!db) return;\n\n  // 1. 将 ledger_categories.type 从 ENUM 改为 VARCHAR(20)，彻底消除枚举约束\n  //    这样 'branch' 类型就不会因枚举限制而写入失败\n  try {\n    await db.execute(sql`ALTER TABLE ledger_categories MODIFY COLUMN type VARCHAR(20) NOT NULL DEFAULT 'expense'`);\n    console.log('[ensureOpinionBookColumns] ledger_categories.type 已改为 VARCHAR(20)');\n  } catch (e: any) {\n    // 如果已经是 VARCHAR 就不会报错，其他错误才记录\n    if (!e.message?.includes('already exists') && !e.message?.includes('Nothing to change')) {\n      console.error('[ensureOpinionBookColumns] type varchar error:', e.message);\n    }\n  }\n\n  // 2. 修正旧数据：把 opinion_book 账本下所有 type='expense'/'income' 的分类改为 type='branch'\n  //    这些是用旧的 addCategory 接口创建的，需要一次性修正\n  try {\n    const conn = await getDbConnection();\n    if (conn) {\n      const [result] = await conn.execute(\n        `UPDATE ledger_categories lc\n         INNER JOIN ledgers l ON l.id = lc.ledgerId\n         SET lc.type = 'branch'\n         WHERE l.type = 'opinion_book'\n           AND lc.type IN ('expense', 'income')\n           AND (lc.isDefault = 0 OR lc.isDefault IS NULL)`\n      ) as any;\n      console.log(`[ensureOpinionBookColumns] 旧分店数据修正完成，共修正 ${result?.affectedRows || 0} 条`);\n    }\n  } catch (e: any) {\n    console.error('[ensureOpinionBookColumns] 分店数据修正失败:', e.message);\n  }\n\n  // 2. ledger_records 新增 rating 字段（评分 1-5）\n  try {\n    await db.execute(sql`ALTER TABLE ledger_records ADD COLUMN rating TINYINT NULL DEFAULT NULL COMMENT 'AB型意见本评分 1-5'`);\n    console.log('[ensureOpinionBookColumns] ledger_records.rating 字段已添加');\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[ensureOpinionBookColumns] rating error:', e.message);\n    }\n  }\n\n  // 3. ledger_records 新增 guest_name 字段（访客昵称）\n  try {\n    await db.execute(sql`ALTER TABLE ledger_records ADD COLUMN guest_name VARCHAR(50) NULL DEFAULT NULL COMMENT 'AB型意见本访客昵称'`);\n    console.log('[ensureOpinionBookColumns] ledger_records.guest_name 字段已添加');\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[ensureOpinionBookColumns] guest_name error:', e.message);\n    }\n  }\n\n  // 4. ledger_records 新增 guest_ip 字段（访客IP，防刷）\n  try {\n    await db.execute(sql`ALTER TABLE ledger_records ADD COLUMN guest_ip VARCHAR(45) NULL DEFAULT NULL COMMENT 'AB型意见本访客IP'`);\n    console.log('[ensureOpinionBookColumns] ledger_records.guest_ip 字段已添加');\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[ensureOpinionBookColumns] guest_ip error:', e.message);\n    }\n  }\n\n  // 5. ledger_records 新增 is_read 字段（是否已读）\n  try {\n    await db.execute(sql`ALTER TABLE ledger_records ADD COLUMN is_read TINYINT DEFAULT 0 COMMENT 'AB型意见本是否已读（0=未读，1=已读）'`);\n    console.log('[ensureOpinionBookColumns] ledger_records.is_read 字段已添加');\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[ensureOpinionBookColumns] is_read error:', e.message);\n    }\n  }\n\n  _opinionBookMigrated = true;\n  console.log('[ensureOpinionBookColumns] AB型意见本字段迁移完成');\n}"
  },
  {
    "name": "ensureLedgerGroupsTable",
    "risk": "schema",
    "scope": "ledger_groups and ledgers.group_id",
    "state": "review-required-execution-disabled",
    "originalSource": "async function ensureLedgerGroupsTable() {\n  if (_ledgerGroupsMigrated) return;\n  try {\n    const conn = await getDbConnection();\n    if (!conn) return;\n    // 创建 ledger_groups 表\n    await conn.execute(`\n      CREATE TABLE IF NOT EXISTS ledger_groups (\n        id INT AUTO_INCREMENT PRIMARY KEY,\n        user_id INT NOT NULL,\n        name VARCHAR(100) NOT NULL,\n        sort_order INT NOT NULL DEFAULT 0,\n        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,\n        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,\n        INDEX idx_user_id (user_id)\n      )\n    `);\n  } catch (e: any) {\n    console.error('[ensureLedgerGroupsTable] 创建 ledger_groups 表失败:', e.message);\n  }\n  try {\n    const conn = await getDbConnection();\n    if (!conn) return;\n    // 给 ledgers 表添加 group_id 字段\n    await conn.execute(`ALTER TABLE ledgers ADD COLUMN group_id INT NULL DEFAULT NULL`);\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[ensureLedgerGroupsTable] 添加 group_id 字段失败:', e.message);\n    }\n  }\n  _ledgerGroupsMigrated = true;\n  console.log('[ensureLedgerGroupsTable] 账本分组迁移完成');\n}"
  },
  {
    "name": "ensureDisplayConfigColumn",
    "risk": "schema",
    "scope": "funder_asset_orders.display_config",
    "state": "review-required-execution-disabled",
    "originalSource": "async function ensureDisplayConfigColumn() {\n  if (_displayConfigMigrated) return;\n  try {\n    const db = await getLedgerDb();\n    if (!db) return;\n    await db.execute(sql`ALTER TABLE funder_asset_orders ADD COLUMN display_config JSON NULL COMMENT '字段展示配置，控制前端卡片各字段的显示/隐藏'`);\n    console.log('[ensureDisplayConfigColumn] display_config 字段添加成功');\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[ensureDisplayConfigColumn] error:', e.message);\n    }\n  }\n  _displayConfigMigrated = true;\n}"
  },
  {
    "name": "ensureCommissionShareColumn",
    "risk": "schema",
    "scope": "funder_asset_orders.commission_share",
    "state": "review-required-execution-disabled",
    "originalSource": "async function ensureCommissionShareColumn() {\n  if (_commissionShareMigrated) return;\n  try {\n    const db = await getLedgerDb();\n    if (!db) return;\n    await db.execute(sql`ALTER TABLE funder_asset_orders ADD COLUMN commission_share VARCHAR(200) NULL DEFAULT NULL COMMENT '佣金分成说明'`);\n    console.log('[ensureCommissionShareColumn] commission_share 字段添加成功');\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[ensureCommissionShareColumn] error:', e.message);\n    }\n  }\n  _commissionShareMigrated = true;\n}"
  },
  {
    "name": "restoreMay27MisDeletedRecords",
    "risk": "historical-restore",
    "scope": "broad DATE(deleted_at)=2026-05-27 and ledger_id != 37; NOT an approved row scope",
    "state": "review-required-execution-disabled",
    "originalSource": "async function restoreMay27MisDeletedRecords() {\n  if (_may27RestoreDone) return;\n  try {\n    const conn = await getDbConnection();\n    if (!conn) return;\n\n    // 先检查是否有需要恢复的数据\n    const [preview] = await conn.execute(`\n      SELECT COUNT(*) as cnt\n      FROM ledger_records\n      WHERE deleted_at IS NOT NULL\n        AND DATE(deleted_at) = '2026-05-27'\n        AND ledger_id != 37\n    `) as any[];\n\n    const count = preview?.[0]?.cnt || 0;\n    if (count === 0) {\n      console.log('[restoreMay27] 无需恢复的账目，跳过');\n      _may27RestoreDone = true;\n      return;\n    }\n\n    console.log(`[restoreMay27] 发现 ${count} 条被误删账目（37号账本以外），开始恢复...`);\n\n    // 恢复：37号账本以外所有5月27日被软删的账目（全部是误删）\n    const [result] = await conn.execute(`\n      UPDATE ledger_records\n      SET deleted_at = NULL, deleted_by = NULL\n      WHERE deleted_at IS NOT NULL\n        AND DATE(deleted_at) = '2026-05-27'\n        AND ledger_id != 37\n    `) as any[];\n\n    console.log(`[restoreMay27] ✅ 恢复完成，共恢复 ${result?.affectedRows || 0} 条被误删账目`);\n  } catch (e: any) {\n    console.error('[restoreMay27] 恢复失败:', e.message);\n  }\n  _may27RestoreDone = true;\n}"
  },
  {
    "name": "ensureAssetTypeColumn",
    "risk": "schema",
    "scope": "funder_asset_orders.asset_type",
    "state": "review-required-execution-disabled",
    "originalSource": "async function ensureAssetTypeColumn() {\n  if (_assetTypeMigrated) return;\n  try {\n    const db = await getLedgerDb();\n    if (!db) return;\n    await db.execute(sql`ALTER TABLE funder_asset_orders ADD COLUMN asset_type VARCHAR(20) NULL DEFAULT NULL COMMENT '资产类型：stock=股票, crypto=数字币, NULL=未设置'`);\n    console.log('[ensureAssetTypeColumn] asset_type 字段添加成功');\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[ensureAssetTypeColumn] error:', e.message);\n    }\n  }\n  _assetTypeMigrated = true;\n}"
  }
].map(entry => Object.freeze({ ...entry, state: 'review-required-execution-disabled' as const })));

export function reviewLegacyLedgerMaintenance(name?: string): readonly LegacyLedgerMaintenanceReview[] {
  if (name === undefined) return LEGACY_LEDGER_MAINTENANCE_REVIEW;
  const action = LEGACY_LEDGER_MAINTENANCE_REVIEW.find(entry => entry.name === name);
  if (!action) throw new Error('Unknown legacy ledger maintenance action');
  return [action];
}

// No actual maintenance authorization was supplied in QAS-01. In particular,
// an environment boolean, CLI flag, ctx admin or approval-shaped object is NOT
// an authority. Keep even explicit execute attempts closed before all storage I/O.
export function executeLegacyLedgerMaintenance(_request?: unknown): never {
  throw new Error('LEGACY_LEDGER_MAINTENANCE_NOT_AUTHORIZED: execution disabled; separate scoped migration/data-repair review and authorization required');
}

function main(args: string[]): void {
  if (args[0] !== 'review' || args.length > 2) {
    executeLegacyLedgerMaintenance(args);
  }
  process.stdout.write(JSON.stringify(reviewLegacyLedgerMaintenance(args[1]), null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(process.argv.slice(2)); } catch (error) {
    process.stderr.write((error instanceof Error ? error.message : String(error)) + '\n');
    process.exitCode = 1;
  }
}

// The two historical request DDL blocks are also inert review evidence.
export const LEGACY_LEDGER_SECRET_KEY_DDL_REVIEW: readonly LegacyLedgerMaintenanceReview[] = Object.freeze([
  {
    "name": "getLedgerSecretKey",
    "risk": "request-schema",
    "scope": "ledgers.secret_key",
    "state": "review-required-execution-disabled",
    "originalSource": "try {\n    await db.execute(sql`ALTER TABLE ledgers ADD COLUMN secret_key VARCHAR(130) NULL DEFAULT NULL`);\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      console.error('[getLedgerSecretKey] add column error:', e.message);\n    }\n  }"
  },
  {
    "name": "joinLedgerBySecretKey",
    "risk": "request-schema",
    "scope": "ledgers.secret_key",
    "state": "review-required-execution-disabled",
    "originalSource": "try {\n    await db.execute(sql`ALTER TABLE ledgers ADD COLUMN secret_key VARCHAR(130) NULL DEFAULT NULL`);\n  } catch (e: any) {\n    if (!e.message?.includes('Duplicate column')) {\n      // ignore\n    }\n  }"
  }
].map(entry => Object.freeze({ ...entry, state: "review-required-execution-disabled" as const })));
