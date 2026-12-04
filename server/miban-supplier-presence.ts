export type MibanSupplierPresenceExecutor = {
  execute(sql: string, values?: any[]): Promise<any>;
};

/**
 * 旧站点兼容开关：只有完全没有任何卖家档案时才回退历史直营成交。
 * 一旦平台录入卖家，D08/D16/D19 与卖家快照全部恢复严格校验。
 * 本模块不依赖商品目录或 D08，避免形成运行时循环依赖。
 */
export async function hasMibanSupplierProfilesInTransaction(
  db: MibanSupplierPresenceExecutor,
  locking = true
): Promise<boolean> {
  try {
    const [rows] = await db.execute(
      `SELECT id,active FROM miban_suppliers ORDER BY id${locking ? " FOR UPDATE" : ""}`
    );
    return Array.isArray(rows) && rows.length > 0;
  } catch (error: any) {
    if ((error?.code ?? error?.cause?.code) === "ER_NO_SUCH_TABLE") return false;
    throw error;
  }
}
