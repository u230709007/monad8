// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {TaskPayoutVault} from "../src/TaskPayoutVault.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

contract TaskPayoutVaultTest is Test {
    TaskPayoutVault vault;

    address admin = makeAddr("admin");
    address relayer = makeAddr("relayer");
    address worker = makeAddr("worker");
    address worker2 = makeAddr("worker2");
    address funder = makeAddr("funder");

    uint256 constant ONE = 1 ether;

    function setUp() public {
        vault = new TaskPayoutVault(admin, relayer, 0);
        vm.deal(funder, 1_000 * ONE);
        vm.prank(funder);
        vault.fund{value: 1_000 * ONE}();
    }

    function _id(uint256 n) internal pure returns (bytes32) {
        return keccak256(abi.encode("task", n));
    }

    function test_creditAccruesBalance() public {
        vm.prank(relayer);
        vault.credit(worker, 5 * ONE, _id(1), false);
        assertEq(vault.balanceOf(worker), 5 * ONE);
        assertEq(vault.totalLiabilities(), 5 * ONE);
        assertEq(vault.totalEarned(worker), 5 * ONE);
        assertEq(vault.availableFunds(), 995 * ONE);
        assertTrue(vault.taskPaid(_id(1)));
    }

    function test_creditPayNowSendsToWallet() public {
        vm.prank(relayer);
        vault.credit(worker, 5 * ONE, _id(1), true);
        assertEq(worker.balance, 5 * ONE);
        assertEq(vault.balanceOf(worker), 0);
        assertEq(vault.totalLiabilities(), 0);
        assertEq(vault.totalEarned(worker), 5 * ONE);
    }

    function test_cannotPayTaskTwice() public {
        vm.startPrank(relayer);
        vault.credit(worker, 5 * ONE, _id(1), false);
        vm.expectRevert(abi.encodeWithSelector(TaskPayoutVault.TaskAlreadyPaid.selector, _id(1)));
        vault.credit(worker, 5 * ONE, _id(1), true);
        vm.stopPrank();
    }

    function test_onlyRelayerCanCredit() public {
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, worker, vault.RELAYER_ROLE()
            )
        );
        vm.prank(worker);
        vault.credit(worker, 5 * ONE, _id(1), false);
    }

    function test_cannotCreditBeyondFunding() public {
        vm.startPrank(relayer);
        vault.credit(worker, 900 * ONE, _id(1), false);
        vm.expectRevert(
            abi.encodeWithSelector(TaskPayoutVault.InsufficientFunding.selector, 100 * ONE, 101 * ONE)
        );
        vault.credit(worker2, 101 * ONE, _id(2), false);
        vm.stopPrank();
    }

    function test_workerWithdrawsPartially() public {
        vm.prank(relayer);
        vault.credit(worker, 10 * ONE, _id(1), false);
        vm.prank(worker);
        vault.withdraw(4 * ONE);
        assertEq(worker.balance, 4 * ONE);
        assertEq(vault.balanceOf(worker), 6 * ONE);
        assertEq(vault.totalLiabilities(), 6 * ONE);
    }

    function test_cannotWithdrawMoreThanBalance() public {
        vm.prank(relayer);
        vault.credit(worker, 1 * ONE, _id(1), false);
        vm.expectRevert(abi.encodeWithSelector(TaskPayoutVault.InsufficientBalance.selector, ONE, 2 * ONE));
        vm.prank(worker);
        vault.withdraw(2 * ONE);
    }

    function test_withdrawForOnlyPaysWorker() public {
        vm.startPrank(relayer);
        vault.credit(worker, 10 * ONE, _id(1), false);
        vault.withdrawFor(worker, 10 * ONE);
        vm.stopPrank();
        assertEq(worker.balance, 10 * ONE);
        assertEq(relayer.balance, 0);
    }

    function test_strangerCannotWithdrawFor() public {
        vm.prank(relayer);
        vault.credit(worker, 10 * ONE, _id(1), false);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, worker2, vault.RELAYER_ROLE()
            )
        );
        vm.prank(worker2);
        vault.withdrawFor(worker, 10 * ONE);
    }

    function test_dailyCap() public {
        vm.prank(admin);
        vault.setDailyCreditCap(10 * ONE);
        vm.startPrank(relayer);
        vault.credit(worker, 8 * ONE, _id(1), false);
        vm.expectRevert(abi.encodeWithSelector(TaskPayoutVault.DailyCapExceeded.selector, 2 * ONE, 3 * ONE));
        vault.credit(worker, 3 * ONE, _id(2), false);
        vm.warp(block.timestamp + 1 days);
        vault.credit(worker, 3 * ONE, _id(2), false);
        vm.stopPrank();
        assertEq(vault.balanceOf(worker), 11 * ONE);
    }

    function test_batchCredit() public {
        address[] memory w = new address[](2);
        uint256[] memory a = new uint256[](2);
        bytes32[] memory t = new bytes32[](2);
        bool[] memory p = new bool[](2);
        (w[0], w[1]) = (worker, worker2);
        (a[0], a[1]) = (2 * ONE, 3 * ONE);
        (t[0], t[1]) = (_id(1), _id(2));
        (p[0], p[1]) = (false, true);
        vm.prank(relayer);
        vault.batchCredit(w, a, t, p);
        assertEq(vault.balanceOf(worker), 2 * ONE);
        assertEq(worker2.balance, 3 * ONE);
    }

    function test_pauseBlocksCreditAndWithdraw() public {
        vm.prank(relayer);
        vault.credit(worker, 1 * ONE, _id(1), false);
        vm.prank(admin);
        vault.pause();
        vm.expectRevert(Pausable.EnforcedPause.selector);
        vm.prank(relayer);
        vault.credit(worker, 1 * ONE, _id(2), false);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        vm.prank(worker);
        vault.withdraw(1 * ONE);
    }

    function test_sweepCannotTouchWorkerBalances() public {
        vm.prank(relayer);
        vault.credit(worker, 600 * ONE, _id(1), false);
        vm.startPrank(admin);
        vm.expectRevert(abi.encodeWithSelector(TaskPayoutVault.InsufficientFunding.selector, 400 * ONE, 401 * ONE));
        vault.sweepExcess(admin, 401 * ONE);
        vault.sweepExcess(admin, 400 * ONE);
        vm.stopPrank();
        vm.prank(worker);
        vault.withdraw(600 * ONE);
        assertEq(worker.balance, 600 * ONE);
    }

    function testFuzz_liabilitiesAlwaysBacked(uint96 a1, uint96 a2, uint96 w1, bool now1) public {
        uint256 amt1 = bound(a1, 1, 500 * ONE);
        uint256 amt2 = bound(a2, 1, 500 * ONE);
        vm.startPrank(relayer);
        vault.credit(worker, amt1, _id(1), now1);
        vault.credit(worker2, amt2, _id(2), false);
        vm.stopPrank();
        uint256 wd = bound(w1, 0, vault.balanceOf(worker2));
        if (wd > 0) {
            vm.prank(worker2);
            vault.withdraw(wd);
        }
        assertGe(address(vault).balance, vault.totalLiabilities());
        assertEq(vault.totalLiabilities(), vault.balanceOf(worker) + vault.balanceOf(worker2));
    }
}
