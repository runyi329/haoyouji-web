# 链上股王测试版 1.0 部署记录

## 正式使用地址

- 网络：BNB Smart Chain 主网（chainId 56）
- 合约地址：`0x3c0339f6759E91990B8d4E74b55DF79C110694Bd`
- 部署者 / 仲裁者：`0x988020506256952eE8b97c4c5649204B9093CE0E`
- 保证金币种：BSC USDT
- USDT 合约：`0x55d398326f99059fF775485246999027B3197955`
- 当前 `nextRoundId`：1（尚未创建第一轮）

## 编译参数

- Solidity：0.8.20
- optimizer：启用，runs 200
- viaIR：启用
- EVM 目标：paris
- 源码：`contracts/StockKingEscrow.sol`
- 编译脚本：`scripts/compile-stock-king.mjs`
- 编译产物：`client/public/dapp/build/StockKingEscrow.json`

## 另一份同款部署

`0x87cA154ddEE93d9A0F9571Ae15716C8Ef3a3BaAf` 与正式地址参数相同，仲裁者、USDT、`nextRoundId` 均一致，属于同一部署者的重复部署。当前前端和后续试点只使用 `0x3c0339f6759E91990B8d4E74b55DF79C110694Bd`，不要向另一份合约充值。

## 当前边界

- 合约不可升级，部署后规则固定。
- 单人仲裁，没有 guardian、多签、挑战期、申诉。
- 双边 USDT 保证金，合约只做资金托管与结算，不托管股票。
- 仲裁者创建轮次、激活、结束并在结算窗口内分配；超时由任何人触发退款。
- 当前仅用于 BSC 主网小额试点，不公开推广。
