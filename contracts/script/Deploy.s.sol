// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {TaskPayoutVault} from "../src/TaskPayoutVault.sol";

/// Usage:
///   PRIVATE_KEY=<deployer key> forge script script/Deploy.s.sol --rpc-url local --broadcast
/// Env (PRIVATE_KEY required, the rest optional):
///   RELAYER          relayer address (default: deployer)
///   DAILY_CAP        daily credit cap in wei (default 0 = none)
///   INITIAL_FUNDING  native MON deposited into the vault (default 10000 ether)
contract Deploy is Script {
    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);
        address relayer = vm.envOr("RELAYER", deployer);
        uint256 cap = vm.envOr("DAILY_CAP", uint256(0));
        uint256 funding = vm.envOr("INITIAL_FUNDING", uint256(10_000 ether));

        vm.startBroadcast(pk);
        TaskPayoutVault vault = new TaskPayoutVault(deployer, relayer, cap);
        if (funding > 0) {
            vault.fund{value: funding}();
        }
        vm.stopBroadcast();

        console.log("vault", address(vault));

        string memory obj = "deployment";
        vm.serializeUint(obj, "chainId", block.chainid);
        vm.serializeBool(obj, "nativeToken", true);
        string memory json = vm.serializeAddress(obj, "vault", address(vault));
        vm.writeJson(json, string.concat("./deployments/", vm.toString(block.chainid), ".json"));
    }
}
