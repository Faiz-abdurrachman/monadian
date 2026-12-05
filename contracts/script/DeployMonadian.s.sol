// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";
import {MonadianCombat} from "../src/MonadianCombat.sol";
import {MonadianVault} from "../src/MonadianVault.sol";
import {MonadianGame} from "../src/MonadianGame.sol";

contract DeployMonadian is Script {
    function run() external {
        // Gunakan Foundry encrypted keystore (--account) atau --interactive / hardware wallet
        vm.startBroadcast();

        MonadianCombat combat = new MonadianCombat();
        MonadianVault vault = new MonadianVault();
        MonadianGame game = new MonadianGame(address(combat), address(vault));

        combat.setGameContract(address(game));
        vault.setGameContract(address(game));

        vm.stopBroadcast();

        require(combat.gameContract() == address(game), "Combat wiring mismatch");
        require(vault.gameContract() == address(game), "Vault wiring mismatch");

        console.log("=== Monadian Deployment Info ===");
        console.log("MonadianCombat deployed to:", address(combat));
        console.log("MonadianVault deployed to: ", address(vault));
        console.log("MonadianGame deployed to:  ", address(game));
    }
}
