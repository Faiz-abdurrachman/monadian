// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {MonadianGame} from "../src/MonadianGame.sol";
import {MonadianCombat} from "../src/MonadianCombat.sol";
import {MonadianVault} from "../src/MonadianVault.sol";
import {RoundConfig, RoundStatus} from "../src/Structs.sol";

interface IHevm {
    function warp(uint256 newTimestamp) external;
    function prank(address msgSender) external;
    function deal(address who, uint256 newBalance) external;
}

/**
 * @title MonadianMedusa
 * @notice Crytic Medusa stateful property-based fuzzer harness untuk Monadian.
 *         Memverifikasi konservasi saldo Vault 100% eksak, zero trapped MON di Game,
 *         integritas wiring kontrak, dan keamanan refund/payout lintas urutan transaksi acak.
 */
contract MonadianMedusa {
    IHevm internal constant HEVM = IHevm(0x7109709ECfa91a80626fF3989D68f67F5b1DD12D);

    MonadianCombat public combat;
    MonadianVault public vault;
    MonadianGame public game;

    address[4] internal actors;
    uint256[] internal rounds;
    uint256 internal lastObservedBurned;
    bool internal unauthorizedFireBlocked = true;

    constructor() payable {
        combat = new MonadianCombat();
        vault = new MonadianVault();
        game = new MonadianGame(address(combat), address(vault));
        combat.setGameContract(address(game));
        vault.setGameContract(address(game));

        actors[0] = address(0xA001);
        actors[1] = address(0xA002);
        actors[2] = address(0xA003);
        actors[3] = address(0xA004);

        for (uint256 i = 0; i < 4; i++) {
            HEVM.deal(actors[i], 100 ether);
        }
    }

    receive() external payable {}

    function action_createRound(uint8 actorIdx, uint96 feeRaw, uint8 maxPRaw, bool wta) external {
        if (rounds.length >= 20) return;
        address actor = actors[actorIdx % 4];
        uint256 fee = (uint256(feeRaw) % 1 ether) + 0.01 ether;
        uint16 maxP = uint16((uint256(maxPRaw) % 3) + 2); // 2..4

        HEVM.prank(actor);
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
        rounds.push(rid);
    }

    function action_joinRound(uint8 roundIdx, uint8 actorIdx) external {
        if (rounds.length == 0) return;
        uint256 rid = rounds[roundIdx % rounds.length];
        if (game.roundStatuses(rid) != RoundStatus.MATCHMAKING) return;

        address actor = actors[actorIdx % 4];
        (uint256 fee, , , , , ) = game.roundConfigs(rid);
        HEVM.deal(actor, actor.balance + fee);

        HEVM.prank(actor);
        try game.joinRound{value: fee}(rid) {} catch {}
    }

    function action_depositBounty(uint8 roundIdx, uint8 actorIdx, uint96 amtRaw) external {
        if (rounds.length == 0) return;
        uint256 rid = rounds[roundIdx % rounds.length];
        address actor = actors[actorIdx % 4];
        uint256 amt = (uint256(amtRaw) % 1 ether) + 0.01 ether;
        HEVM.deal(actor, actor.balance + amt);

        HEVM.prank(actor);
        try vault.depositSponsorBounty{value: amt}(rid) {} catch {}
    }

    function action_cancelRound(uint8 roundIdx) external {
        if (rounds.length == 0) return;
        uint256 rid = rounds[roundIdx % rounds.length];
        if (game.roundStatuses(rid) != RoundStatus.MATCHMAKING) return;

        address creator = game.roundCreators(rid);
        HEVM.prank(creator);
        try game.cancelRound(rid) {} catch {}
    }

    function action_timeoutEliminate(uint8 roundIdx, uint8 targetIdx) external {
        if (rounds.length == 0) return;
        uint256 rid = rounds[roundIdx % rounds.length];
        if (game.roundStatuses(rid) != RoundStatus.ACTIVE) return;

        address[] memory players = game.getRoundPlayers(rid);
        if (players.length == 0) return;
        address target = players[targetIdx % players.length];

        HEVM.warp(block.timestamp + 10);
        try game.claimTimeout(rid, target) {} catch {}
        uint256 b = vault.totalBurned();
        if (b >= lastObservedBurned) {
            lastObservedBurned = b;
        }
    }

    function action_endRoundByTimer(uint8 roundIdx) external {
        if (rounds.length == 0) return;
        uint256 rid = rounds[roundIdx % rounds.length];
        if (game.roundStatuses(rid) != RoundStatus.ACTIVE) return;

        HEVM.warp(block.timestamp + 65);
        try game.endRoundByTimer(rid) {} catch {}
        uint256 b = vault.totalBurned();
        if (b >= lastObservedBurned) {
            lastObservedBurned = b;
        }
    }

    function action_sponsorCancelAfterTimeout(uint8 roundIdx, uint8 actorIdx) external {
        if (rounds.length == 0) return;
        uint256 rid = rounds[roundIdx % rounds.length];
        if (game.roundStatuses(rid) != RoundStatus.MATCHMAKING) return;

        address actor = actors[actorIdx % 4];
        HEVM.warp(block.timestamp + game.MATCHMAKING_TIMEOUT());
        HEVM.prank(actor);
        try game.cancelRound(rid) {} catch {}
    }

    function action_claimPrize(uint8 actorIdx) external {
        address actor = actors[actorIdx % 4];
        if (vault.claimable(actor) == 0) return;
        HEVM.prank(actor);
        try vault.claimPrize() {} catch {}
    }

    function action_claimSponsorRefund(uint8 roundIdx, uint8 actorIdx) external {
        if (rounds.length == 0) return;
        uint256 rid = rounds[roundIdx % rounds.length];
        address actor = actors[actorIdx % 4];
        HEVM.prank(actor);
        try vault.claimSponsorRefund(rid) {} catch {}
    }

    function action_withdrawTreasury() external {
        if (vault.communityTreasury() == 0) return;
        try vault.withdrawTreasury(payable(address(this))) {} catch {}
    }

    // --- MEDUSA PROPERTIES ---

    function property_vault_solvency_exact() external view returns (bool) {
        return address(vault).balance == vault.totalActivePools() + vault.totalClaimable() + vault.communityTreasury();
    }

    function property_game_zero_balance() external view returns (bool) {
        return address(game).balance == 0;
    }

    function property_wiring_immutable() external view returns (bool) {
        return combat.gameContract() == address(game) && vault.gameContract() == address(game);
    }

    function property_burned_monotonic() external view returns (bool) {
        return vault.totalBurned() >= lastObservedBurned;
    }
}
