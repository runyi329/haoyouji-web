/**
 * 37号账本补充的 BNB Chain 现货资产。
 *
 * VBT（Vebit Token）不在 Gate/HTX 的普通现货目录内，不能伪装成交易所报价。
 * 唯一有实质流动性的市场是 PancakeSwap V2 的 VBT/USDT 池；价格只从该池的
 * 链上储备读取，日结则读取截止区块前的最后一个 Sync 事件。
 */
export const VBT_ASSET_CODE = "VBT" as const;
export const VBT_BSC_CONTRACT = "0xa40dEA9da281A39a96b650beFE4d21766D309261" as const;
export const VBT_BSC_USDT = "0x55d398326f99059fF775485246999027B3197955" as const;
export const VBT_PANCAKE_V2_PAIR = "0xD913af31a0c9666835be31C6024ACe4e3D83a99a" as const;
export const VBT_DEX_SOURCE = "PancakeSwap V2 (BSC)" as const;
export const VBT_DEX_CLOSE_SOURCE = "crypto_close_bsc_pancake_1505" as const;
export const VBT_DEX_DECIMALS = 18;
