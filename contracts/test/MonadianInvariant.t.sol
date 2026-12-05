// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {MonadianGame} from "../src/MonadianGame.sol";
import {MonadianCombat} from "../src/MonadianCombat.sol";
import {MonadianVault} from "../src/MonadianVault.sol";
import {RoundConfig, RoundStatus} from "../src/Structs.sol";

contract MonadianHandler is Test {
    MonadianGame public game;
    MonadianVault public vault;
    address[] public actors;
    uint256[] public createdRounds;

    constructor(MonadianGame _game, MonadianVault _vault) {
        game = _game;
        vault = _vault;
        for (uint160 i = 1; i <= 6; i++) {
            address a = address(0x10000 + i);
            actors.push(a);
            vm.deal(a, 100 ether);
        }
    }

    function createRound(uint8 actorSeed, uint96 feeSeed, uint8 maxPSeed, bool wta) external {
        address actor = actors[actorSeed % actors.length];
        uint256 fee = bound(uint256(feeSeed), 0.01 ether, 1 ether);
        uint16 maxP = uint16(bound(uint256(maxPSeed), 2, 4));

        vm.prank(actor);
        uint256 rid = game.createRound(
            RoundConfig({
                entryFee: fee,
                maxPlayers: maxP,
                durationSeconds: 60,
                weaponsEnabled: true,
                winnerTakesAll: wta,
                sponsorToken: address(0)
            })
        );
        createdRounds.push(rid);
    }

    function joinRound(uint256 roundSeed, uint8 actorSeed) external {
        if (createdRounds.length == 0) return;
        uint256 rid = createdRounds[roundSeed % createdRounds.length];
        if (game.roundStatuses(rid) != RoundStatus.MATCHMAKING) return;

        address actor = actors[actorSeed % actors.length];
        (uint256 fee, , , , , ) = game.roundConfigs(rid);
        vm.deal(actor, actor.balance + fee);

        vm.prank(actor);
        try game.joinRound{value: fee}(rid) {} catch {}
    }

    function depositBounty(uint256 roundSeed, uint8 actorSeed, uint96 amountSeed) external {
        if (createdRounds.length == 0) return;
        uint256 rid = createdRounds[roundSeed % createdRounds.length];
        address actor = actors[actorSeed % actors.length];
        uint256 amt = bound(uint256(amountSeed), 0.01 ether, 2 ether);
        vm.deal(actor, actor.balance + amt);

        vm.prank(actor);
        try vault.depositSponsorBounty{value: amt}(rid) {} catch {}
    }

    function cancelRound(uint256 roundSeed) external {
        if (createdRounds.length == 0) return;
        uint256 rid = createdRounds[roundSeed % createdRounds.length];
        if (game.roundStatuses(rid) != RoundStatus.MATCHMAKING) return;

        address creator = game.roundCreators(rid);
        vm.prank(creator);
        try game.cancelRound(rid) {} catch {}
    }

    function timeoutEliminate(uint256 roundSeed, uint8 targetSeed) external {
        if (createdRounds.length == 0) return;
        uint256 rid = createdRounds[roundSeed % createdRounds.length];
        if (game.roundStatuses(rid) != RoundStatus.ACTIVE) return;

        address[] memory players = game.getRoundPlayers(rid);
        if (players.length == 0) return;
        address target = players[targetSeed % players.length];

        vm.warp(block.timestamp + 10);
        try game.claimTimeout(rid, target) {} catch {}
    }

    function claimPrize(uint8 actorSeed) external {
        address actor = actors[actorSeed % actors.length];
        if (vault.claimable(actor) == 0) return;
        vm.prank(actor);
        try vault.claimPrize() {} catch {}
    }

    function claimSponsorRefund(uint256 roundSeed, uint8 actorSeed) external {
        if (createdRounds.length == 0) return;
        uint256 rid = createdRounds[roundSeed % createdRounds.length];
        address actor = actors[actorSeed % actors.length];
        vm.prank(actor);
        try vault.claimSponsorRefund(rid) {} catch {}
    }
}

contract MonadianInvariantTest is Test {
    MonadianGame public game;
    MonadianCombat public combat;
    MonadianVault public vault;
    MonadianHandler public handler;

    function setUp() public {
        combat = new MonadianCombat();
        vault = new MonadianVault();
        game = new MonadianGame(address(combat), address(vault));
        combat.setGameContract(address(game));
        vault.setGameContract(address(game));

        handler = new MonadianHandler(game, vault);
        targetContract(address(handler));
    }

    /// @notice INVARIAN UTAMA: Saldo MON Vault selalu tepat sama dengan totalActivePools + totalClaimable + communityTreasury
    function invariant_VaultSolvencyConservation() public view {
        uint256 accounted = vault.totalActivePools() + vault.totalClaimable() + vault.communityTreasury();
        assertEq(address(vault).balance, accounted, "Vault balance diverged from accounted liabilities");
    }

    /// @notice INVARIAN KEDUA: Kontrak MonadianGame tidak boleh menahan saldo MON tersangkut
    function invariant_GameHoldsZeroNativeBalance() public view {
        assertEq(address(game).balance, 0, "Game contract should never trap native MON");
    }
}
