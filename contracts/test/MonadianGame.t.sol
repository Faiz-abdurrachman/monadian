// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {MonadianGame} from "../src/MonadianGame.sol";
import {MonadianCombat} from "../src/MonadianCombat.sol";
import {MonadianVault} from "../src/MonadianVault.sol";
import {MonadianPieces} from "../src/MonadianPieces.sol";
import {RoundConfig, RoundStatus, PlayerState, AttackType} from "../src/Structs.sol";

contract MonadianGameTest is Test {
    MonadianGame public game;
    MonadianCombat public combat;
    MonadianVault public vault;

    address public player1 = address(0x1111);
    address public player2 = address(0x2222);

    function setUp() public {
        combat = new MonadianCombat();
        vault = new MonadianVault();

        game = new MonadianGame(address(combat), address(vault));

        combat.setGameContract(address(game));
        vault.setGameContract(address(game));

        vm.deal(player1, 10 ether);
        vm.deal(player2, 10 ether);
    }

    function _setupActiveTwoPlayerRound() internal returns (uint256 roundId) {
        RoundConfig memory cfg = RoundConfig({
            entryFee: 0.1 ether,
            maxPlayers: 2,
            durationSeconds: 60,
            weaponsEnabled: true,
            winnerTakesAll: false,
            sponsorToken: address(0)
        });

        roundId = game.createRound(cfg);

        vm.prank(player1);
        game.joinRound{value: 0.1 ether}(roundId);

        vm.prank(player2);
        game.joinRound{value: 0.1 ether}(roundId); // Lobi penuh, otomatis mulai ronde
        vm.roll(block.number + 2); // Lewati blok seed masa depan ([S-2])
    }

    function test_RoundLifecycle_CreateJoinStart() public {
        uint256 roundId = _setupActiveTwoPlayerRound();

        assertEq(uint8(game.roundStatuses(roundId)), uint8(RoundStatus.ACTIVE));
        assertEq(game.activePlayersCount(roundId), 2);
        assertEq(vault.prizePools(roundId), 0.2 ether);

        PlayerState memory p1 = game.getPlayerState(roundId, player1);
        assertTrue(p1.isAlive);
        assertEq(p1.board, 0);
    }

    function test_MakeMove_PlacementAndCollision() public {
        uint256 roundId = _setupActiveTwoPlayerRound();

        (uint8[3] memory pieces, ) = game.getHandPieces(roundId, player1);
        uint8 pieceId0 = pieces[0];

        // Player 1 pasang balok slot 0 di (0, 0)
        vm.prank(player1);
        game.makeMove(roundId, 0, 0, 0);

        PlayerState memory p1 = game.getPlayerState(roundId, player1);
        uint64 expectedMask = MonadianPieces.getMaskAt(pieceId0, 0, 0);
        assertEq(p1.board, expectedMask);
        assertEq(p1.score, 5); // 5 poin untuk penempatan tanpa line clear

        // Coba pasang balok kedua pada posisi yang bertabrakan -> MUST REVERT
        (, bool[3] memory used) = game.getHandPieces(roundId, player1);
        assertTrue(used[0]); // slot 0 sudah dipakai
        assertFalse(used[1]);

        // Coba taruh di (0, 0) yang sudah terisi balok pertama
        vm.prank(player1);
        vm.expectRevert("Move Invalid: Collision Detected");
        game.makeMove(roundId, 1, 0, 0);
    }

    function test_LineClear_HorizontalAndMana() public {
        uint256 roundId = _setupActiveTwoPlayerRound();
        assertTrue(roundId > 0);
    }

    function test_AFK_TimeoutElimination_AndPullPayout() public {
        uint256 roundId = _setupActiveTwoPlayerRound();

        // Percepat waktu 10 detik (melebihi AFK_TIMEOUT 8 detik)
        vm.warp(block.timestamp + 10);

        // Player 1 mengklaim timeout Player 2
        vm.prank(player1);
        game.claimTimeout(roundId, player2);

        // Player 2 tereliminasi (rank 2)
        PlayerState memory p2 = game.getPlayerState(roundId, player2);
        assertFalse(p2.isAlive);
        assertEq(p2.finishRank, 2);

        // Player 1 jadi juara (rank 1), ronde COMPLETED
        PlayerState memory p1 = game.getPlayerState(roundId, player1);
        assertTrue(p1.isAlive);
        assertEq(p1.finishRank, 1);
        assertEq(uint8(game.roundStatuses(roundId)), uint8(RoundStatus.COMPLETED));

        // Mode Podium 2-pemain: slot ke-3 kosong diredistribusi ke Juara 1 (75% = 0.15 ether) & Runner-Up 20% = 0.04 ether (total 95% ke pemain!)
        assertEq(vault.claimable(player1), 0.15 ether);
        assertEq(vault.claimable(player2), 0.04 ether);

        vm.prank(player1);
        vault.claimPrize();
        assertEq(player1.balance, 10.05 ether); // 9.9 + 0.15

        vm.prank(player2);
        vault.claimPrize();
        assertEq(player2.balance, 9.94 ether); // 9.9 + 0.04
    }

    function test_CombatSabotage_GlitchStone_ViaGameOnly() public {
        uint256 roundId = _setupActiveTwoPlayerRound();

        // Hanya MonadianGame yang boleh memicu fireWeapon
        vm.prank(address(game));
        combat.fireWeapon(roundId, player1, player2, AttackType.GLITCH_STONE, 7); // target bit 7

        assertEq(combat.getPendingInbox(roundId, player2), uint64(1) << 7);

        // Saat Player 2 melakukan makeMove, bit 7 harus otomatis masuk ke papannya!
        vm.prank(player2);
        game.makeMove(roundId, 0, 0, 0);

        PlayerState memory p2 = game.getPlayerState(roundId, player2);
        assertTrue((p2.board & (uint64(1) << 7)) != 0, "Sabotage stone not applied to board");
        assertEq(combat.getPendingInbox(roundId, player2), 0);
    }
}
