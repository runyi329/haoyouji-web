# 第一版最简单人仲裁：激活、结束、结算窗口 v0.3

> 本稿替代 v0.2 中“双方存够后 24 小时退款”的计时规则。
> v0.2 的充值、裁决、提现结构继续有效；本稿把流程改成“先激活，再结束，再在结算窗口内分配”。
> 本稿不是代码，也不是最终主网版本。

---

## 1. 先回答：时间能不能在创建 round 时设置

可以。所有时间都是创建 round 时的参数，由仲裁者设置：

```text
fundingDeadline      充值截止时间
activationWindow     双方存够后，仲裁者必须在这段时间内激活
maxDuration          激活后，这一轮最长跑多久
settlementWindow     结束后，仲裁者必须在这段时间内完成分配
```

例如：

```text
fundingDeadline      = 1 小时
activationWindow     = 1 小时
maxDuration          = 10 分钟
settlementWindow     = 24 小时
```

含义：

```text
1 小时内双方要存够；
存够后 1 小时内仲裁者要激活；
激活后最长跑 10 分钟，仲裁者可以提前结束；
结束后 24 小时内仲裁者要决定钱怎么分；
超过 24 小时没分，钱自动退回双方钱包。
```

这些参数都可以在创建 round 时由仲裁者设置，不写死。

---

## 2. 一轮的生命周期

```text
CREATED
  ↓
FUNDING
  ├─ 双方存够 → FUNDED
  └─ 到期没存够 → REFUNDABLE

FUNDED
  ├─ 仲裁者激活 → ACTIVE
  └─ 超过 activationWindow 没激活 → REFUNDABLE

ACTIVE
  ├─ 仲裁者提前结束 → ENDED
  └─ 超过 maxDuration 没结束 → ENDED（任何人可触发）

ENDED
  ├─ 仲裁者在 settlementWindow 内分配 → SETTLED
  └─ 超过 settlementWindow 没分配 → REFUNDABLE

REFUNDABLE
  ↓
双方保证金直接退回各自钱包

SETTLED
  ↓
双方余额增加，可提现
```

### 2.1 状态说明

| 状态 | 含义 | 谁能推进 |
|---|---|---|
| `CREATED` | round 已创建 | 仲裁者 |
| `FUNDING` | 等待双方充值 | 买家、卖家 |
| `FUNDED` | 双方都存够 | 仲裁者激活 |
| `ACTIVE` | 已激活，正在跑 | 仲裁者结束，或超时任何人结束 |
| `ENDED` | 已结束，等待分配 | 仲裁者分配 |
| `SETTLED` | 已分配，余额已更新 | 不可逆 |
| `REFUNDABLE` | 可退款 | 任何人触发退款 |
| `CANCELLED` | 仲裁者取消 | 不可逆 |

---

## 3. 创建 Round 的参数

仲裁者调用：

```solidity
createRound(
    bytes32 roundId,
    address buyer,
    address seller,
    uint256 buyerTarget,
    uint256 sellerTarget,
    uint256 fundingDeadline,
    uint256 activationWindow,
    uint256 maxDuration,
    uint256 settlementWindow
)
```

参数：

```text
roundId             唯一编号
buyer               买家地址
seller              卖家地址
buyerTarget         买家目标保证金
sellerTarget        卖家目标保证金
fundingDeadline     充值截止时间
activationWindow    双方存够后，等待仲裁者激活的时间
maxDuration         激活后，这一轮最长运行时间
settlementWindow    结束后，仲裁者完成分配的时间
```

规则：

- 买家和卖家不能相同；
- 地址不能是零地址；
- 目标金额必须大于 0；
- `fundingDeadline` 必须晚于当前时间；
- `activationWindow`、`maxDuration`、`settlementWindow` 都必须大于 0；
- 创建后不能修改买家和卖家；
- 创建后不能缩短或延长这一轮的时间参数；
- 创建事件上链。

---

## 4. 充值阶段

### 4.1 充值

```solidity
deposit(bytes32 roundId, uint256 amount)
```

- 只有这个 round 的买家或卖家可以充值；
- 充值记入 `buyerDeposit` 或 `sellerDeposit`；
- 双方都达到目标，状态变为 `FUNDED`；
- 记录 `fundedAt = block.timestamp`；
- 超过目标的部分也记入 round，结算时一起分配；
- 充值后不能单方撤走。

### 4.2 没存够

到 `fundingDeadline` 还没存够：

- 状态变为 `REFUNDABLE`；
- 买家、卖家各自取回已存金额；
- 不收费；
- 不进入激活。

---

## 5. 激活阶段

### 5.1 仲裁者激活

```solidity
activate(bytes32 roundId)
```

- 只有仲裁者可以调用；
- round 必须是 `FUNDED`；
- 记录 `activatedAt = block.timestamp`；
- 状态变为 `ACTIVE`；
- 发事件。

### 5.2 仲裁者不激活

如果到 `fundedAt + activationWindow` 仲裁者还没激活：

- 任何人可以调用 `refund`；
- 买家、卖家保证金直接退回各自钱包；
- 状态变为 `REFUNDABLE`；
- 不裁决。

---

## 6. 运行阶段

### 6.1 仲裁者提前结束

```solidity
endRound(bytes32 roundId)
```

- 只有仲裁者可以调用；
- round 必须是 `ACTIVE`；
- 记录 `endedAt = block.timestamp`；
- 状态变为 `ENDED`；
- 结束本身不分配钱，只是停止这一轮；
- 发事件。

### 6.2 到时间自动结束

如果到 `activatedAt + maxDuration` 仲裁者还没结束：

- 任何人可以调用 `endRound`；
- 记录 `endedAt = block.timestamp`；
- 状态变为 `ENDED`；
- 发事件。

### 6.3 结束后的分配窗口

结束后的 `settlementWindow` 内，仲裁者可以分配。

---

## 7. 分配阶段

### 7.1 仲裁者分配

```solidity
settle(
    bytes32 roundId,
    uint256 buyerPayout,
    uint256 sellerPayout
)
```

规则：

- 只有仲裁者可以调用；
- round 必须是 `ENDED`；
- 必须在 `endedAt + settlementWindow` 之前；
- `buyerPayout + sellerPayout = buyerDeposit + sellerDeposit`；
- 两个 payout 都不能为负数；
- 只能记给这个 round 的买家和卖家；
- 执行后状态变为 `SETTLED`；
- 发事件。

示例：

```text
买家存 1000 USDT；
卖家存 1000 USDT；
资金池 2000 USDT；

仲裁者分配：
buyerPayout = 1500；
sellerPayout = 500；

执行后：
买家余额 +1500；
卖家余额 +500；
round 状态 SETTLED。
```

### 7.2 仲裁者可以直接“结束 + 分配”吗

可以做成便捷接口：

```solidity
settleNow(roundId, buyerPayout, sellerPayout)
```

- 如果 round 是 `ACTIVE`，先记录 `endedAt = now`，再分配；
- 如果 round 是 `ENDED`，直接分配；
- 仍然只能在 `settlementWindow` 内；
- 仍然要满足总额相等。

这样仲裁者不用先点“结束”，再点“分配”。

### 7.3 超过结算窗口没分配

如果到 `endedAt + settlementWindow` 仲裁者还没分配：

- 任何人可以调用 `refund`；
- 买家、卖家保证金直接退回各自钱包；
- 状态变为 `REFUNDABLE`；
- 不收费；
- 不裁决。

---

## 8. 退款阶段

### 8.1 退款条件

满足任一条件即可退款：

```text
1. 到 fundingDeadline 没存够；
2. 双方存够后，超过 activationWindow 仲裁者没激活；
3. 结束后，超过 settlementWindow 仲裁者没分配；
4. 仲裁者主动取消 round。
```

### 8.2 退款函数

```solidity
refund(bytes32 roundId)
```

规则：

- 任何人都可以调用；
- round 必须满足退款条件；
- 合约直接把 `buyerDeposit` 转回买家钱包；
- 合约直接把 `sellerDeposit` 转回卖家钱包；
- 不经过内部余额，不需要再点提现；
- 状态先改为 `REFUNDABLE`，再转账，防重入；
- 发事件。

### 8.3 仲裁者取消

```solidity
cancelRound(bytes32 roundId)
```

- 只有仲裁者可以调用；
- 只要还没 `SETTLED`，都可以取消；
- 取消后进入 `REFUNDABLE`；
- 双方保证金退回各自钱包；
- 取消原因写 `reasonHash`。

---

## 9. 提现

```solidity
withdraw(uint256 amount)
```

- 分配完成后，买家/卖家余额增加；
- 用户只能提自己的余额；
- 提现地址是 `msg.sender`；
- 提现直接转 USDT 到钱包；
- 提现事件上链；
- 提现前检查重入。

第一版不做小额自动/大额审核，所有提现直接执行。

---

## 10. 时间线示例

参数：

```text
fundingDeadline      = 1 小时
activationWindow     = 1 小时
maxDuration          = 10 分钟
settlementWindow     = 24 小时
```

时间线：

```text
20:00  创建 round
20:10  买家充值
20:20  卖家充值，双方存够 → FUNDED，fundedAt = 20:20
20:30  仲裁者激活 → ACTIVE，activatedAt = 20:30
20:35  仲裁者提前结束 → ENDED，endedAt = 20:35
20:40  仲裁者分配 1500/500 → SETTLED

如果仲裁者 20:35 没结束：
20:40  maxDuration 10 分钟到，任何人可以 endRound → ENDED

如果仲裁者结束后 24 小时没分配：
次日 20:35  settlementWindow 到，任何人可以 refund；
买家、卖家保证金直接退回各自钱包。
```

---

## 11. 链上不能自己定时执行

EVM 合约没有定时器，不能自己到点执行。时间参数是“到期后允许谁调用”，不是“合约自己会动”。

所以需要：

```text
平台 keeper 机器人：
  到 maxDuration → 调 endRound；
  到 settlementWindow → 调 refund；
  到 activationWindow → 调 refund。

keeper 不在时：
  任何人手动调用 endRound / refund 也能触发。
```

合约只检查时间条件，不依赖 keeper 才能保证资金安全。

---

## 12. 最小合约接口

```solidity
contract StockKingEscrow {
    address public immutable arbiter;

    struct Round {
        address buyer;
        address seller;
        uint256 buyerTarget;
        uint256 sellerTarget;
        uint256 buyerDeposit;
        uint256 sellerDeposit;
        uint256 fundingDeadline;
        uint256 activationWindow;
        uint256 maxDuration;
        uint256 settlementWindow;
        uint256 fundedAt;
        uint256 activatedAt;
        uint256 endedAt;
        RoundStatus status;
    }

    enum RoundStatus {
        NONE,
        FUNDING,
        FUNDED,
        ACTIVE,
        ENDED,
        SETTLED,
        REFUNDABLE,
        CANCELLED
    }

    mapping(bytes32 => Round) public rounds;
    mapping(address => uint256) public balance;

    function createRound(
        bytes32 roundId,
        address buyer,
        address seller,
        uint256 buyerTarget,
        uint256 sellerTarget,
        uint256 fundingDeadline,
        uint256 activationWindow,
        uint256 maxDuration,
        uint256 settlementWindow
    ) external; // only arbiter

    function deposit(bytes32 roundId, uint256 amount) external;
    function activate(bytes32 roundId) external; // only arbiter
    function endRound(bytes32 roundId) external; // arbiter, or anyone after maxDuration
    function settle(bytes32 roundId, uint256 buyerPayout, uint256 sellerPayout) external; // only arbiter
    function settleNow(bytes32 roundId, uint256 buyerPayout, uint256 sellerPayout) external; // only arbiter
    function cancelRound(bytes32 roundId, bytes32 reasonHash) external; // only arbiter
    function refund(bytes32 roundId) external; // anyone after conditions
    function withdraw(uint256 amount) external;
}
```

说明：

- 这是产品草图，不是最终 Solidity；
- 实际实现要加 SafeERC20、ReentrancyGuard；
- 金额以 USDT 最小单位计；
- 事件包含 `roundId`、地址、金额、时间、原因哈希。

---

## 13. 事件

```text
RoundCreated(roundId, buyer, seller, buyerTarget, sellerTarget, fundingDeadline, activationWindow, maxDuration, settlementWindow)
Deposited(roundId, account, amount, buyerDeposit, sellerDeposit)
RoundFunded(roundId, fundedAt)
RoundActivated(roundId, activatedAt)
RoundEnded(roundId, endedAt, byArbiter)
RoundSettled(roundId, buyerPayout, sellerPayout)
RoundCancelled(roundId, reasonHash)
RoundRefunded(roundId, buyerAmount, sellerAmount)
Withdrawn(account, amount)
```

---

## 14. 安全限制

1. **只有仲裁者能激活、结束、分配、取消**。
2. **分配总额必须等于资金池**。
3. **只能分给 round 双方**，不能转给仲裁者或任意地址。
4. **不能负数**。
5. **不能重复分配**：`SETTLED` 后不能再 `settle`。
6. **不能重复退款**：`REFUNDABLE` 后不能再次退款。
7. **充值只能来自 round 双方**。
8. **提现只能提自己的余额**。
9. **重入保护**：所有转账使用 checks-effects-interactions + ReentrancyGuard。
10. **USDT 使用 SafeERC20**。
11. **事件留痕**：创建、充值、激活、结束、分配、取消、退款、提现都发事件。
12. **合约不可升级**：第一版不设代理、不设管理员，减少攻击面；有 bug 就重新部署。

---

## 15. 第一版仍然不解决什么

```text
仲裁者作恶；
仲裁者被收买；
仲裁者私钥泄露；
买卖双方对分配不服；
平台跑路；
监管合规。
```

这些留给正式版，用多签、挑战期、仲裁委员会、审计来解决。

第一版只验证：

> 两个人把 USDT 存进来，仲裁者点“激活”，这一轮开始；仲裁者点“结束”或在 10 分钟后自动结束；仲裁者在 24 小时内决定怎么分；不分配就自动退回双方钱包。

---

## 16. 测试计划

### 16.1 单元测试

- 创建 round；
- 买家充值；
- 卖家充值；
- 双方存够 → FUNDED；
- 仲裁者激活 → ACTIVE；
- 仲裁者提前结束 → ENDED；
- 到 maxDuration 任何人可以结束；
- 仲裁者在 settlementWindow 内分配 → SETTLED；
- 超过 settlementWindow 分配失败；
- 超过 settlementWindow 任何人可以退款到钱包；
- 超过 activationWindow 仲裁者没激活，任何人可以退款；
- 没存够，任何人可以退款；
- 仲裁者取消；
- 重复分配失败；
- 重复退款失败；
- 非仲裁者激活/结束/分配/取消失败；
- 重入测试；
- USDT 转账失败回滚。

### 16.2 集成测试

```text
case 1：买家 1000，卖家 1000，激活后分配 1500/500；
case 2：买家 1000，卖家 500，分配 1200/300；
case 3：买家存 1000，卖家不存，到期退款；
case 4：双方存够，仲裁者不激活，activationWindow 后退款；
case 5：激活后仲裁者不结束，maxDuration 后任何人结束；
case 6：结束后仲裁者不分配，settlementWindow 后退款；
case 7：非仲裁者尝试激活/分配，失败；
case 8：分配后提现。
```

### 16.3 主网小规模测试

```text
第一周：单笔 10–100 USDT；
第二周：单笔 100–1000 USDT；
第三周：根据问题调整参数；
稳定后再提高限额。
```
