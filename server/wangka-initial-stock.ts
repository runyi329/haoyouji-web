// 仅接受调用方提供的独占事务连接；不导入 DB/app/server，也不执行 DDL。
export interface WangkaInitialStockConnection {
  beginTransaction(): Promise<unknown>;
  execute(sql: string, values: unknown[]): Promise<unknown>;
  commit(): Promise<unknown>;
  rollback(): Promise<unknown>;
}

export type WangkaInitialStockInput = {
  productKey: string;
  skuId: string;
  isActive: boolean;
};

type WangkaInitialStockSku = {
  productKey: string;
  skuId: string;
  note: string;
};

const WANGKA_LAUNCH_NOTE =
  "wangka-launch-20261203；用户于2026-12-03 17:56（Asia/Shanghai）明确确认“库存1000好了”；仅首次注册初始库存1000，不是管理员补库。";
const WANGKA_BATCH1_NOTE =
  "wangka-batch1-20261204；首批新品统一初始库存1000；仅首次注册，不是管理员补库。";
const WANGKA_BATCH2_NOTE =
  "wangka-batch2-20261204；第二批新品统一初始库存1000；仅首次注册，不是管理员补库。";
const WANGKA_BATCH3_NOTE =
  "wangka-batch3-20261204；第三批新品统一初始库存1000；仅首次注册，不是管理员补库。";

const WANGKA_INITIAL_STOCK_SKUS: readonly WangkaInitialStockSku[] = [
  {
    productKey: "wangka-granatapet-surf-turf",
    skuId: "surf-turf-beef-seafood-200g",
    note: WANGKA_LAUNCH_NOTE,
  },
  {
    productKey: "wangka-bubalicious-roe-sarna",
    skuId: "roe-sarna-185g",
    note: WANGKA_BATCH1_NOTE,
  },
  {
    productKey: "wangka-goodstuff-pferd-apfel",
    skuId: "pferd-apfel-200g",
    note: WANGKA_BATCH1_NOTE,
  },
  {
    productKey: "wangka-goodstuff-ente-huhn-kuerbis",
    skuId: "ente-huhn-kuerbis-200g",
    note: WANGKA_BATCH1_NOTE,
  },
  {
    productKey: "wangka-granatapet-wild-huhn",
    skuId: "wild-huehnerherzen-200g",
    note: WANGKA_BATCH1_NOTE,
  },
  {
    productKey: "wangka-mjamjam-duett-pute",
    skuId: "duett-pute-190g",
    note: WANGKA_BATCH1_NOTE,
  },
  {
    productKey: "wangka-mjamjam-duett-rind",
    skuId: "duett-rind-190g",
    note: WANGKA_BATCH1_NOTE,
  },
  {
    productKey: "wangka-goodstuff-wild-huhn",
    skuId: "wild-huhn-preiselbeeren-200g",
    note: WANGKA_BATCH1_NOTE,
  },
  {
    productKey: "wangka-katzenliebe-bio-ente",
    skuId: "bio-ente-200g",
    note: WANGKA_BATCH1_NOTE,
  },
  {
    productKey: "wangka-puro-miau-fiesta",
    skuId: "puro-miau-fiesta-100g",
    note: WANGKA_BATCH2_NOTE,
  },
  {
    productKey: "wangka-felia-winter-gefluegel",
    skuId: "felia-winter-190g",
    note: WANGKA_BATCH2_NOTE,
  },
  {
    productKey: "wangka-felia-junior-huhn",
    skuId: "felia-junior-190g",
    note: WANGKA_BATCH2_NOTE,
  },
  {
    productKey: "wangka-felia-huhn",
    skuId: "felia-huhn-190g",
    note: WANGKA_BATCH2_NOTE,
  },
  {
    productKey: "wangka-felia-seehecht",
    skuId: "felia-seehecht-190g",
    note: WANGKA_BATCH2_NOTE,
  },
  {
    productKey: "wangka-felia-hirsch",
    skuId: "felia-hirsch-190g",
    note: WANGKA_BATCH2_NOTE,
  },
  {
    productKey: "wangka-cookas-beef-salmon",
    skuId: "cookas-beef-100g",
    note: WANGKA_BATCH2_NOTE,
  },
  {
    productKey: "wangka-cookas-chicken-catnip",
    skuId: "cookas-chicken-100g",
    note: WANGKA_BATCH2_NOTE,
  },
  {
    productKey: "wangka-baltica-cielecina",
    skuId: "baltica-cielecina-185g",
    note: WANGKA_BATCH2_NOTE,
  },
  {
    productKey: "wangka-baltica-gesina",
    skuId: "baltica-gesina-185g",
    note: WANGKA_BATCH2_NOTE,
  },
  {
    productKey: "wangka-eden-organic-trout",
    skuId: "eden-organic-trout",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-bettys-wild-gefluegel-prei",
    skuId: "bettys-wild-gefluegel-prei",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-bettys-hirsch-kartoffel",
    skuId: "bettys-hirsch-kartoffel",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-bettys-pferd-kartoffel-distel",
    skuId: "bettys-pferd-kartoffel-distel",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-bettys-kangaroo-kartoffel",
    skuId: "bettys-kangaroo-kartoffel",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-ruitomo-seafood",
    skuId: "ruitomo-seafood",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-ruitomo-hirsch",
    skuId: "ruitomo-hirsch",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-ruitomo-pferd",
    skuId: "ruitomo-pferd",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-fred-champions-turkey-pumpkin",
    skuId: "fred-champions-turkey-pumpkin",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-fred-tricolore",
    skuId: "fred-tricolore",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-fred-halloween-biscuits",
    skuId: "fred-halloween-biscuits",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-fred-veggie-squares",
    skuId: "fred-veggie-squares",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-cookas-rainbow-dogfetti",
    skuId: "cookas-rainbow-dogfetti",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-terra-canis-puppy-chicken-pumpkin",
    skuId: "terra-canis-puppy-chicken-pumpkin",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-terra-canis-puppy-beef-apple",
    skuId: "terra-canis-puppy-beef-apple",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-pets-truly-wipes",
    skuId: "pets-truly-wipes",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-strayz-salmon-potato",
    skuId: "strayz-salmon-potato",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-deserve-crocodile",
    skuId: "deserve-crocodile",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-muvore-shrimp",
    skuId: "muvore-shrimp",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-muvore-quail-neck",
    skuId: "muvore-quail-neck",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-muvore-crocodile",
    skuId: "muvore-crocodile",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-herzenshund-winter-zauber",
    skuId: "herzenshund-winter-zauber",
    note: WANGKA_BATCH3_NOTE,
  },
  {
    productKey: "wangka-cookas-real-venison",
    skuId: "cookas-real-venison",
    note: WANGKA_BATCH3_NOTE,
  },
];

function getWangkaInitialStockSku(
  productKey: string,
  skuId: string
): WangkaInitialStockSku | undefined {
  return WANGKA_INITIAL_STOCK_SKUS.find(
    item => item.productKey === productKey && item.skuId === skuId
  );
}

export function isWangkaInitialStockSku(productKey: string, skuId: string): boolean {
  return getWangkaInitialStockSku(productKey, skuId) !== undefined;
}

/** 只注册不存在的精确 SKU；已有库存、开关、奖金配置及修改人一律不改。 */
export async function initializeWangkaInitialStock(
  conn: WangkaInitialStockConnection,
  input: WangkaInitialStockInput
): Promise<"not_target" | "existing" | "initialized"> {
  const target = getWangkaInitialStockSku(input.productKey, input.skuId);
  if (!target) return "not_target";

  try {
    await conn.beginTransaction();
    const result = await conn.execute(
      `INSERT IGNORE INTO miban_limited_sku_state
       (product_key, sku_id, is_active, stock_qty, commission_enabled, updated_by)
       VALUES (?, ?, ?, 1000, 0, NULL)`,
      [input.productKey, input.skuId, input.isActive ? 1 : 0]
    );
    const affectedRows = (result as [{ affectedRows?: unknown }])?.[0]?.affectedRows;
    if (affectedRows !== 0 && affectedRows !== 1) {
      throw new Error("旺咔初始库存注册结果无法确认");
    }
    if (affectedRows === 1) {
      await conn.execute(
        `INSERT INTO miban_limited_stock_movements
         (product_key, sku_id, event_type, delta_qty, stock_before, stock_after,
          order_id, operator_user_id, note)
         VALUES (?, ?, 'manual_adjust', 1000, 0, 1000, NULL, NULL, ?)`,
        [input.productKey, input.skuId, target.note]
      );
    }
    // commit 响应不明也必须抛错，绝不把尝试提交当作成功；后续仍靠 INSERT IGNORE 幂等。
    await conn.commit();
    return affectedRows === 1 ? "initialized" : "existing";
  } catch (error) {
    try {
      await conn.rollback();
    } catch {
      // 保留原始故障，不因回滚故障伪报初始化成功。
    }
    throw error;
  }
}
