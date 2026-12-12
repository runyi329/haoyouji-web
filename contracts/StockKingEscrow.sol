// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * StockKingEscrow
 *
 * 链上股王第一版：单人仲裁、双边 USDT 保证金、只做结算。
 *
 * 流程：
 * 1. 仲裁者创建 round，设置充值截止、激活窗口、最长运行时间、结算窗口。
 * 2. 买家、卖家分别存入 USDT，双方都达到目标后进入待激活。
 * 3. 仲裁者激活，round 开始计时。
 * 4. 仲裁者可以随时结束；超过最长运行时间，任何人可以结束。
 * 5. 结束后，仲裁者在结算窗口内决定双方各拿多少。
 * 6. 超过结算窗口未分配，任何人可以触发退款，保证金直接退回双方钱包。
 *
 * 设计边界：
 * - 只有一个仲裁者，没有 guardian、多签、挑战期、申诉。
 * - 合约不可升级，部署后规则不可修改。
 * - 合约不托管股票，只托管 USDT 保证金。
 * - 合约不能自己定时执行；时间条件由 keeper 或任何人手动触发。
 */
interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

library SafeERC20 {
    function safeTransfer(IERC20 token, address to, uint256 value) internal {
        (bool success, bytes memory data) = address(token).call(
            abi.encodeWithSelector(IERC20.transfer.selector, to, value)
        );
        require(success && (data.length == 0 || abi.decode(data, (bool))), "USDT_TRANSFER_FAILED");
    }

    function safeTransferFrom(IERC20 token, address from, address to, uint256 value) internal {
        (bool success, bytes memory data) = address(token).call(
            abi.encodeWithSelector(IERC20.transferFrom.selector, from, to, value)
        );
        require(success && (data.length == 0 || abi.decode(data, (bool))), "USDT_TRANSFER_FROM_FAILED");
    }
}

contract StockKingEscrow {
    using SafeERC20 for IERC20;

    enum Status {
        None,
        Funding,
        Funded,
        Active,
        Ended,
        Settled,
        Refunded
    }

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
        Status status;
    }

    IERC20 public immutable usdt;
    address public immutable arbiter;
    uint256 public nextRoundId = 1;

    mapping(uint256 => Round) public rounds;
    mapping(address => uint256) public balance;

    uint256 private _reentrancyStatus = 1;

    event RoundCreated(
        uint256 indexed roundId,
        address indexed buyer,
        address indexed seller,
        uint256 buyerTarget,
        uint256 sellerTarget,
        uint256 fundingDeadline,
        uint256 activationWindow,
        uint256 maxDuration,
        uint256 settlementWindow
    );
    event Deposited(
        uint256 indexed roundId,
        address indexed account,
        uint256 amount,
        uint256 buyerDeposit,
        uint256 sellerDeposit
    );
    event RoundFunded(uint256 indexed roundId, uint256 fundedAt);
    event RoundActivated(uint256 indexed roundId, uint256 activatedAt);
    event RoundEnded(uint256 indexed roundId, uint256 endedAt, bool byArbiter);
    event RoundSettled(uint256 indexed roundId, uint256 buyerPayout, uint256 sellerPayout);
    event RoundCancelled(uint256 indexed roundId, bytes32 reasonHash);
    event RoundRefunded(uint256 indexed roundId, uint256 buyerAmount, uint256 sellerAmount);
    event Withdrawn(address indexed account, uint256 amount);

    modifier onlyArbiter() {
        require(msg.sender == arbiter, "NOT_ARBITER");
        _;
    }

    modifier nonReentrant() {
        require(_reentrancyStatus == 1, "REENTRANT");
        _reentrancyStatus = 2;
        _;
        _reentrancyStatus = 1;
    }

    constructor(address usdt_, address arbiter_) {
        require(usdt_ != address(0), "ZERO_USDT");
        require(arbiter_ != address(0), "ZERO_ARBITER");
        require(usdt_.code.length > 0, "USDT_NOT_CONTRACT");
        usdt = IERC20(usdt_);
        arbiter = arbiter_;
    }

    function createRound(
        address buyer,
        address seller,
        uint256 buyerTarget,
        uint256 sellerTarget,
        uint256 fundingDeadline,
        uint256 activationWindow,
        uint256 maxDuration,
        uint256 settlementWindow
    ) external onlyArbiter returns (uint256 roundId) {
        require(buyer != address(0) && seller != address(0), "ZERO_PARTY");
        require(buyer != seller, "SAME_PARTY");
        require(buyerTarget > 0 && sellerTarget > 0, "ZERO_TARGET");
        require(fundingDeadline > block.timestamp, "BAD_FUNDING_DEADLINE");
        require(activationWindow > 0, "BAD_ACTIVATION_WINDOW");
        require(maxDuration > 0, "BAD_MAX_DURATION");
        require(settlementWindow > 0, "BAD_SETTLEMENT_WINDOW");

        roundId = nextRoundId++;
        Round storage round = rounds[roundId];
        round.buyer = buyer;
        round.seller = seller;
        round.buyerTarget = buyerTarget;
        round.sellerTarget = sellerTarget;
        round.fundingDeadline = fundingDeadline;
        round.activationWindow = activationWindow;
        round.maxDuration = maxDuration;
        round.settlementWindow = settlementWindow;
        round.status = Status.Funding;

        emit RoundCreated(
            roundId,
            buyer,
            seller,
            buyerTarget,
            sellerTarget,
            fundingDeadline,
            activationWindow,
            maxDuration,
            settlementWindow
        );
    }

    function deposit(uint256 roundId, uint256 amount) external nonReentrant {
        Round storage round = _getRound(roundId);
        require(round.status == Status.Funding, "NOT_FUNDING");
        require(block.timestamp <= round.fundingDeadline, "FUNDING_CLOSED");
        require(amount > 0, "ZERO_AMOUNT");

        if (msg.sender == round.buyer) {
            round.buyerDeposit += amount;
        } else if (msg.sender == round.seller) {
            round.sellerDeposit += amount;
        } else {
            revert("NOT_PARTY");
        }

        usdt.safeTransferFrom(msg.sender, address(this), amount);

        if (round.buyerDeposit >= round.buyerTarget && round.sellerDeposit >= round.sellerTarget) {
            round.status = Status.Funded;
            round.fundedAt = block.timestamp;
            emit RoundFunded(roundId, round.fundedAt);
        }

        emit Deposited(roundId, msg.sender, amount, round.buyerDeposit, round.sellerDeposit);
    }

    function activate(uint256 roundId) external onlyArbiter {
        Round storage round = _getRound(roundId);
        require(round.status == Status.Funded, "NOT_FUNDED");
        require(block.timestamp <= round.fundedAt + round.activationWindow, "ACTIVATION_CLOSED");

        round.status = Status.Active;
        round.activatedAt = block.timestamp;
        emit RoundActivated(roundId, round.activatedAt);
    }

    function endRound(uint256 roundId) external {
        Round storage round = _getRound(roundId);
        require(round.status == Status.Active, "NOT_ACTIVE");

        bool byArbiter = msg.sender == arbiter;
        if (!byArbiter) {
            require(block.timestamp >= round.activatedAt + round.maxDuration, "TOO_EARLY");
        }

        round.status = Status.Ended;
        round.endedAt = block.timestamp;
        emit RoundEnded(roundId, round.endedAt, byArbiter);
    }

    function settle(uint256 roundId, uint256 buyerPayout, uint256 sellerPayout) external onlyArbiter nonReentrant {
        Round storage round = _getRound(roundId);
        require(round.status == Status.Ended, "NOT_ENDED");
        require(block.timestamp <= round.endedAt + round.settlementWindow, "SETTLEMENT_CLOSED");

        uint256 total = round.buyerDeposit + round.sellerDeposit;
        require(buyerPayout + sellerPayout == total, "BAD_TOTAL");

        round.status = Status.Settled;
        balance[round.buyer] += buyerPayout;
        balance[round.seller] += sellerPayout;

        emit RoundSettled(roundId, buyerPayout, sellerPayout);
    }

    function cancelRound(uint256 roundId, bytes32 reasonHash) external onlyArbiter nonReentrant {
        Round storage round = _getRound(roundId);
        require(
            round.status == Status.Funding ||
                round.status == Status.Funded ||
                round.status == Status.Active ||
                round.status == Status.Ended,
            "NOT_CANCELLABLE"
        );

        uint256 buyerAmount = round.buyerDeposit;
        uint256 sellerAmount = round.sellerDeposit;
        round.buyerDeposit = 0;
        round.sellerDeposit = 0;
        round.status = Status.Refunded;

        if (buyerAmount > 0) usdt.safeTransfer(round.buyer, buyerAmount);
        if (sellerAmount > 0) usdt.safeTransfer(round.seller, sellerAmount);

        emit RoundCancelled(roundId, reasonHash);
        emit RoundRefunded(roundId, buyerAmount, sellerAmount);
    }

    function refund(uint256 roundId) external nonReentrant {
        Round storage round = _getRound(roundId);
        require(_canRefund(round), "NOT_REFUNDABLE");

        uint256 buyerAmount = round.buyerDeposit;
        uint256 sellerAmount = round.sellerDeposit;
        round.buyerDeposit = 0;
        round.sellerDeposit = 0;
        round.status = Status.Refunded;

        if (buyerAmount > 0) usdt.safeTransfer(round.buyer, buyerAmount);
        if (sellerAmount > 0) usdt.safeTransfer(round.seller, sellerAmount);

        emit RoundRefunded(roundId, buyerAmount, sellerAmount);
    }

    function withdraw(uint256 amount) external nonReentrant {
        require(amount > 0, "ZERO_AMOUNT");
        uint256 available = balance[msg.sender];
        require(amount <= available, "INSUFFICIENT_BALANCE");

        balance[msg.sender] = available - amount;
        usdt.safeTransfer(msg.sender, amount);
        emit Withdrawn(msg.sender, amount);
    }

    function canRefund(uint256 roundId) external view returns (bool) {
        Round storage round = rounds[roundId];
        return round.status != Status.None && _canRefund(round);
    }

    function getRound(uint256 roundId) external view returns (Round memory) {
        require(rounds[roundId].status != Status.None, "ROUND_NOT_FOUND");
        return rounds[roundId];
    }

    function roundCount() external view returns (uint256) {
        return nextRoundId - 1;
    }

    function _getRound(uint256 roundId) private view returns (Round storage round) {
        round = rounds[roundId];
        require(round.status != Status.None, "ROUND_NOT_FOUND");
    }

    function _canRefund(Round storage round) private view returns (bool) {
        if (round.status == Status.Funding) {
            return block.timestamp > round.fundingDeadline;
        }
        if (round.status == Status.Funded) {
            return block.timestamp > round.fundedAt + round.activationWindow;
        }
        if (round.status == Status.Ended) {
            return block.timestamp > round.endedAt + round.settlementWindow;
        }
        if (round.status == Status.Active) {
            return block.timestamp > round.activatedAt + round.maxDuration + round.settlementWindow;
        }
        return false;
    }
}
