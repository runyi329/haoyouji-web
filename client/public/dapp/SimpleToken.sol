// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/**
 * SimpleToken
 *
 * 固定总量 BEP-20 代币：
 * - 部署时一次性把全部初始供应量铸造给部署钱包
 * - 没有 owner，没有增发、暂停、黑白名单、税收或转账限制
 * - 合约部署后规则不可修改
 *
 * 小数位固定为 18 位。页面传入的 initialSupply 是已经按 18 位
 * 小数换算后的最小单位数量（例如 1,000,000 枚 = 1000000 * 10^18）。
 */
contract SimpleToken is ERC20 {
    constructor(
        string memory name_,
        string memory symbol_,
        uint256 initialSupply
    ) ERC20(name_, symbol_) {
        _mint(msg.sender, initialSupply);
    }
}
