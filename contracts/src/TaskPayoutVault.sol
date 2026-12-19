// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title TaskPayoutVault
/// @notice Holds a native MON budget and pays task workers the moment their work is approved.
///         The platform relayer credits approved tasks (idempotent by taskId). Credits either
///         go straight to the worker's wallet (`payNow`) or accrue as an on-chain balance the
///         worker can withdraw at any time, with or without the platform.
contract TaskPayoutVault is AccessControl, Pausable, ReentrancyGuard {
    bytes32 public constant RELAYER_ROLE = keccak256("RELAYER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    /// @notice Withdrawable balance per worker wallet, in wei.
    mapping(address => uint256) public balanceOf;
    /// @notice Task ids that were already paid, so an approval can never be paid twice.
    mapping(bytes32 => bool) public taskPaid;
    /// @notice Lifetime amount credited per worker (instant payouts included).
    mapping(address => uint256) public totalEarned;

    /// @notice Sum of all worker balances: MON the vault owes and must keep.
    uint256 public totalLiabilities;

    /// @notice Maximum the relayer may credit per UTC day (0 = no cap). Limits damage if the relayer key leaks.
    uint256 public dailyCreditCap;
    uint256 public creditedToday;
    uint256 public currentDay;

    event Funded(address indexed from, uint256 amount);
    event Credited(address indexed worker, bytes32 indexed taskId, uint256 amount, bool paidOut);
    event Withdrawn(address indexed worker, uint256 amount, address indexed caller);
    event DailyCreditCapUpdated(uint256 cap);
    event ExcessSwept(address indexed to, uint256 amount);

    error ZeroAddress();
    error ZeroAmount();
    error TaskAlreadyPaid(bytes32 taskId);
    error InsufficientFunding(uint256 available, uint256 needed);
    error InsufficientBalance(uint256 balance, uint256 requested);
    error DailyCapExceeded(uint256 remaining, uint256 requested);
    error LengthMismatch();
    error TransferFailed();

    constructor(address admin, address relayer, uint256 dailyCreditCap_) {
        if (admin == address(0) || relayer == address(0)) revert ZeroAddress();
        dailyCreditCap = dailyCreditCap_;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
        _grantRole(RELAYER_ROLE, relayer);
    }

    receive() external payable {
        emit Funded(msg.sender, msg.value);
    }

    // ---------------------------------------------------------------- funding

    /// @notice Add native MON budget to the vault.
    function fund() external payable {
        if (msg.value == 0) revert ZeroAmount();
        emit Funded(msg.sender, msg.value);
    }

    /// @notice MON held that is not owed to any worker.
    function availableFunds() public view returns (uint256) {
        uint256 held = address(this).balance;
        return held > totalLiabilities ? held - totalLiabilities : 0;
    }

    // ---------------------------------------------------------------- crediting

    /// @notice Pay a worker for an approved task.
    /// @param payNow true sends the MON to the worker's wallet in the same transaction.
    function credit(address worker, uint256 amount, bytes32 taskId, bool payNow)
        external
        onlyRole(RELAYER_ROLE)
        whenNotPaused
        nonReentrant
    {
        _useDailyCap(amount);
        _credit(worker, amount, taskId, payNow);
    }

    /// @notice Credit many approved tasks in one transaction.
    function batchCredit(
        address[] calldata workers,
        uint256[] calldata amounts,
        bytes32[] calldata taskIds,
        bool[] calldata payNow
    ) external onlyRole(RELAYER_ROLE) whenNotPaused nonReentrant {
        uint256 n = workers.length;
        if (amounts.length != n || taskIds.length != n || payNow.length != n) revert LengthMismatch();
        uint256 sum;
        for (uint256 i; i < n; ++i) {
            sum += amounts[i];
        }
        _useDailyCap(sum);
        for (uint256 i; i < n; ++i) {
            _credit(workers[i], amounts[i], taskIds[i], payNow[i]);
        }
    }

    function _credit(address worker, uint256 amount, bytes32 taskId, bool payNow) internal {
        if (worker == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        if (taskPaid[taskId]) revert TaskAlreadyPaid(taskId);

        uint256 available = availableFunds();
        if (available < amount) revert InsufficientFunding(available, amount);

        taskPaid[taskId] = true;
        totalEarned[worker] += amount;

        if (payNow) {
            _send(worker, amount);
        } else {
            balanceOf[worker] += amount;
            totalLiabilities += amount;
        }
        emit Credited(worker, taskId, amount, payNow);
    }

    function _useDailyCap(uint256 amount) internal {
        uint256 cap = dailyCreditCap;
        if (cap == 0) return;
        uint256 day = block.timestamp / 1 days;
        if (day != currentDay) {
            currentDay = day;
            creditedToday = 0;
        }
        uint256 remaining = cap > creditedToday ? cap - creditedToday : 0;
        if (amount > remaining) revert DailyCapExceeded(remaining, amount);
        creditedToday += amount;
    }

    // ---------------------------------------------------------------- withdrawals

    /// @notice Worker withdraws their own balance to their wallet. Works without the platform.
    function withdraw(uint256 amount) external whenNotPaused nonReentrant {
        _withdraw(msg.sender, amount);
    }

    /// @notice Relayer withdraws on a worker's behalf (gasless / auto-withdraw).
    ///         Funds can only ever go to the worker's own address.
    function withdrawFor(address worker, uint256 amount) external onlyRole(RELAYER_ROLE) whenNotPaused nonReentrant {
        _withdraw(worker, amount);
    }

    function _withdraw(address worker, uint256 amount) internal {
        if (amount == 0) revert ZeroAmount();
        uint256 bal = balanceOf[worker];
        if (bal < amount) revert InsufficientBalance(bal, amount);
        balanceOf[worker] = bal - amount;
        totalLiabilities -= amount;
        _send(worker, amount);
        emit Withdrawn(worker, amount, msg.sender);
    }

    function _send(address to, uint256 amount) internal {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    // ---------------------------------------------------------------- admin

    function setDailyCreditCap(uint256 cap) external onlyRole(DEFAULT_ADMIN_ROLE) {
        dailyCreditCap = cap;
        emit DailyCreditCapUpdated(cap);
    }

    /// @notice Recover budget that is not owed to workers. Worker balances can never be swept.
    function sweepExcess(address to, uint256 amount) external onlyRole(DEFAULT_ADMIN_ROLE) nonReentrant {
        if (to == address(0)) revert ZeroAddress();
        uint256 available = availableFunds();
        if (amount > available) revert InsufficientFunding(available, amount);
        _send(to, amount);
        emit ExcessSwept(to, amount);
    }

    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }
}
