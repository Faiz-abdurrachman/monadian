// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {MonadianGame} from "../src/MonadianGame.sol";
import {MonadianCombat} from "../src/MonadianCombat.sol";
import {MonadianVault} from "../src/MonadianVault.sol";
import {MonadianPieces} from "../src/MonadianPieces.sol";
import {AttackType, RoundConfig, RoundStatus, PlayerState} from "../src/Structs.sol";

/// @notice Simulasi penuh 1v1 PvP saling nembak (mutual sabotage) tanpa cheat storage:
///         P1 & P2 bermain lewat Session Key, meledakkan baris secara organik hingga mana >= 30,
///         saling menembak fireSabotage(), memverifikasi collision revert & permanent Glitch Stone
///         baking di papan musuh, counterplay clear baris, hingga eliminasi & klaim hadiah Vault.
contract MonadianPvPCombatTest is Test {
    uint64 private constant ROW_MASK = 0xFF;
    uint64 private constant COL_MASK = 0x0101010101010101;

    MonadianGame public game;
    MonadianCombat public combat;
    MonadianVault public vault;

    address public player1 = address(0x1111);
    address public player2 = address(0x2222);
    address public session1 = address(0x5E550001);
    address public session2 = address(0x5E550002);

    function setUp() public {
        combat = new MonadianCombat();
        vault = new MonadianVault();
        game = new MonadianGame(address(combat), address(vault));
        combat.setGameContract(address(game));
        vault.setGameContract(address(game));

        vm.deal(player1, 10 ether);
        vm.deal(player2, 10 ether);
    }

    function _createAndJoin1v1() internal returns (uint256 roundId) {
        RoundConfig memory cfg = RoundConfig({
            entryFee: 0.1 ether,
            maxPlayers: 2,
            durationSeconds: 120,
            weaponsEnabled: true,
            winnerTakesAll: true,
            sponsorToken: address(0)
        });

        vm.prank(player1);
        roundId = game.createRound(cfg);

        uint64 expiry = uint64(block.timestamp + 3600);
        vm.prank(player1);
        game.joinRoundWithSession{value: 0.1 ether}(roundId, session1, expiry);

        vm.prank(player2);
        game.joinRoundWithSession{value: 0.1 ether}(roundId, session2, expiry);
        vm.roll(block.number + 2);

        assertEq(uint8(game.roundStatuses(roundId)), uint8(RoundStatus.ACTIVE));
    }

    /// @dev Hitung jumlah garis yang ter-clear jika mask ditaruh di board
    function _countSimulatedClears(uint64 boardAfter) internal pure returns (uint8 clears) {
        for (uint8 r = 0; r < 8; r++) {
            uint64 rMask = ROW_MASK << (r * 8);
            if ((boardAfter & rMask) == rMask) clears++;
        }
        for (uint8 c = 0; c < 8; c++) {
            uint64 cMask = COL_MASK << c;
            if ((boardAfter & cMask) == cMask) clears++;
        }
    }

    function _popcount8(uint64 byteVal) internal pure returns (uint8 c) {
        for (uint8 i = 0; i < 8; i++) {
            if (((byteVal >> i) & 1) != 0) c++;
        }
    }

    function _scorePlacement(uint64 nextBoard, uint8 y) internal pure returns (int256 score) {
        uint8 clears = _countSimulatedClears(nextBoard);
        score = int256(uint256(clears)) * 10000 - int256(uint256(y)) * 15;
        for (uint8 r = 0; r < 8; r++) {
            uint8 rowBits = _popcount8((nextBoard >> (r * 8)) & ROW_MASK);
            score += int256(uint256(rowBits) * uint256(rowBits)) * 10;
        }
    }

    /// @dev Heuristic solver: cari penempatan valid terbaik (prioritas clear baris/kolom, lalu mengisi baris yang hampir penuh)
    function _findBestMove(
        uint256 roundId,
        address player
    ) internal view returns (bool found, uint8 bestSlot, uint8 bestX, uint8 bestY) {
        uint64 effectiveBoard = game.getPlayerState(roundId, player).board | combat.getPendingInbox(roundId, player);
        (uint8[3] memory pieces, bool[3] memory used) = game.getHandPieces(roundId, player);

        int256 bestHeuristic = -1_000_000;

        for (uint8 slot = 0; slot < 3; slot++) {
            if (used[slot]) continue;
            (uint8 w, uint8 h,) = MonadianPieces.getPieceData(pieces[slot]);

            for (uint8 y = 0; y <= 8 - h; y++) {
                for (uint8 x = 0; x <= 8 - w; x++) {
                    uint64 mask = MonadianPieces.getMaskAt(pieces[slot], x, y);
                    if ((effectiveBoard & mask) != 0) continue;

                    int256 score = _scorePlacement(effectiveBoard | mask, y);
                    if (score > bestHeuristic) {
                        bestHeuristic = score;
                        bestSlot = slot;
                        bestX = x;
                        bestY = y;
                        found = true;
                    }
                }
            }
        }
    }

    /// @dev Jalankan langkah organik murni lewat Session Key sampai pemain meraih mana >= targetMana
    function _playOrganicallyUntilMana(
        uint256 roundId,
        address player,
        address sessionKey,
        uint32 targetMana
    ) internal returns (uint256 movesPlayed) {
        for (uint256 step = 0; step < 60; step++) {
            if (game.getPlayerState(roundId, player).mana >= targetMana) {
                return movesPlayed;
            }
            (bool ok, uint8 slot, uint8 x, uint8 y) = _findBestMove(roundId, player);
            require(ok, "Organic solver stuck before reaching target mana");

            vm.prank(sessionKey);
            game.makeMove(roundId, slot, x, y);
            movesPlayed++;
        }
        require(game.getPlayerState(roundId, player).mana >= targetMana, "Failed to reach target mana");
    }

    function _pickNonCompletingBit(uint64 occupied, uint64 mask) internal pure returns (bool ok, uint8 bitOut) {
        for (uint8 bit = 0; bit < 64; bit++) {
            if (((mask >> bit) & 1) == 0) continue;
            uint64 withBit = occupied | (uint64(1) << bit);
            uint64 rowMask = ROW_MASK << (bit & 0x38);
            uint64 colMask = COL_MASK << (bit % 8);
            if ((withBit & rowMask) == rowMask || (withBit & colMask) == colMask) continue;
            return (true, bit);
        }
        return (false, 0);
    }

    /// @dev Pilih sel kosong pada papan target yang juga berada dalam jangkauan minimal 1 bidak di tangan target
    function _findReachableEmptyBitOnTarget(
        uint256 roundId,
        address target
    ) internal view returns (uint8 targetBit, uint8 collidingSlot, uint8 collidingX, uint8 collidingY) {
        uint64 occupied = game.getPlayerState(roundId, target).board | combat.getPendingInbox(roundId, target);
        (uint8[3] memory pieces, bool[3] memory used) = game.getHandPieces(roundId, target);

        for (uint8 slot = 0; slot < 3; slot++) {
            if (used[slot]) continue;
            (uint8 w, uint8 h,) = MonadianPieces.getPieceData(pieces[slot]);
            for (uint8 y = 0; y <= 8 - h; y++) {
                for (uint8 x = 0; x <= 8 - w; x++) {
                    uint64 mask = MonadianPieces.getMaskAt(pieces[slot], x, y);
                    if ((occupied & mask) != 0) continue;
                    (bool ok, uint8 chosenBit) = _pickNonCompletingBit(occupied, mask);
                    if (ok) {
                        return (chosenBit, slot, x, y);
                    }
                }
            }
        }
        revert("No reachable empty bit found");
    }

    /// @dev Helper eksekusi tembakan sabotage dan pembuktian 2 dampak nyata (collision revert + permanent board baking)
    function _assertSabotageShotAndImpact(
        uint256 roundId,
        address attacker,
        address attackerSession,
        address victim,
        address victimSession
    ) internal {
        uint8 targetBit;
        {
            uint32 attackerManaBefore = game.getPlayerState(roundId, attacker).mana;
            assertGe(attackerManaBefore, 30, "Attacker needs >= 30 mana");

            (uint8 bit, uint8 colSlot, uint8 colX, uint8 colY) = _findReachableEmptyBitOnTarget(roundId, victim);
            targetBit = bit;
            assertEq((game.getPlayerState(roundId, victim).board >> targetBit) & 1, 0, "Target cell must start empty");

            // 1. Tembakkan Glitch Stone lewat Scoped Session Key
            vm.prank(attackerSession);
            game.fireSabotage(roundId, victim, targetBit);

            assertEq(game.getPlayerState(roundId, attacker).mana, attackerManaBefore - 30, "Mana must drop by 30");
            assertEq(combat.getPendingInbox(roundId, victim), uint64(1) << targetBit, "Victim inbox must hold stone bit");

            // 2. BUKTI PENGARUH NYATA #1: Langkah victim yang tadinya VALID sekarang REVERT tabrakan!
            vm.prank(victimSession);
            vm.expectRevert("Move Invalid: Collision Detected");
            game.makeMove(roundId, colSlot, colX, colY);

            // Glitch Stone TIDAK HILANG walau move victim revert — tetap aman di Combat Inbox!
            assertEq(combat.getPendingInbox(roundId, victim), uint64(1) << targetBit, "Inbox must persist after revert");
        }

        // 3. BUKTI PENGARUH NYATA #2: Victim taruh bidak di tempat aman -> Inbox dikonsumsi & batu terkunci di papan!
        {
            PlayerState memory victimBefore = game.getPlayerState(roundId, victim);
            (bool safeFound, uint8 safeSlot, uint8 safeX, uint8 safeY) = _findBestMove(roundId, victim);
            assertTrue(safeFound, "Victim must have an alternative valid move");

            uint8 pieceId = MonadianPieces.getDeterministicPiece(
                game.roundSeeds(roundId),
                victim,
                victimBefore.handCycle,
                safeSlot
            );
            uint64 preClearBoard = victimBefore.board |
                (uint64(1) << targetBit) |
                MonadianPieces.getMaskAt(pieceId, safeX, safeY);

            vm.prank(victimSession);
            game.makeMove(roundId, safeSlot, safeX, safeY);

            assertEq(combat.getPendingInbox(roundId, victim), 0, "Victim inbox must be consumed");
            PlayerState memory victimAfter = game.getPlayerState(roundId, victim);
            assertGt(victimAfter.score, victimBefore.score, "Victim move recorded on-chain");
            if (_countSimulatedClears(preClearBoard) == 0) {
                assertEq(
                    (victimAfter.board >> targetBit) & 1,
                    1,
                    "Glitch Stone must be permanently baked on victim board"
                );
            }
        }
    }

    /// @notice [SIMULASI 1] 1v1 Penuh Saling Nembak Organik:
    ///         P1 & P2 clear garis -> dapat >=30 mana -> P1 tembak P2 -> P2 kena collision revert & batu permanen ->
    ///         P2 balas tembak P1 -> P1 kena collision revert & batu permanen -> timer habis -> juara klaim 0.19 MON!
    function test_1v1_FullMutualCrossfire_OrganicManaAndCollision() public {
        uint256 roundId = _createAndJoin1v1();

        // 1. P1 & P2 bermain organik (tanpa cheat!) sampai KEDUANYA meraih >= 30 Mana
        uint256 p1Moves = _playOrganicallyUntilMana(roundId, player1, session1, 30);
        uint256 p2Moves = _playOrganicallyUntilMana(roundId, player2, session2, 30);
        assertGt(p1Moves, 0);
        assertGt(p2Moves, 0);

        // 2. P1 MENEMBAK P2 -> Buktikan collision revert & Glitch Stone tertanam di papan P2
        _assertSabotageShotAndImpact(roundId, player1, session1, player2, session2);

        // 3. P2 MEMBALAS TEMBAK P1 (SALING NEMBAK!) -> Buktikan collision revert & Glitch Stone tertanam di papan P1
        _assertSabotageShotAndImpact(roundId, player2, session2, player1, session1);

        // 4. Selesaikan pertandingan lewat endRoundByTimer & klaim hadiah Pull-Over-Push
        vm.warp(block.timestamp + 125);
        vm.prank(player1);
        game.endRoundByTimer(roundId);

        assertEq(uint8(game.roundStatuses(roundId)), uint8(RoundStatus.COMPLETED));
        address winner = game.champions(roundId);
        assertTrue(winner == player1 || winner == player2);

        uint256 balBefore = winner.balance;
        vm.prank(winner);
        vault.claimPrize();
        assertEq(winner.balance - balBefore, 0.19 ether, "Winner must claim 95% of 0.2 MON pot");
        assertEq(vault.totalBurned(), 0.006 ether);
        assertEq(vault.communityTreasury(), 0.004 ether);
    }

    /// @notice [SIMULASI 2] Tembak-Menembak Paralel di Blok yang Sama + Multi-Shot Stacking
    function test_1v1_SimultaneousSameBlockCrossfireAndStacking() public {
        uint256 roundId = _createAndJoin1v1();

        // Main organik sampai P1 >= 60 mana (2 tembakan berturut-turut!) dan P2 >= 30 mana
        _playOrganicallyUntilMana(roundId, player1, session1, 60);
        _playOrganicallyUntilMana(roundId, player2, session2, 30);

        uint64 p2Board = game.getPlayerState(roundId, player2).board;
        uint64 p1Board = game.getPlayerState(roundId, player1).board;

        // Cari 2 bit kosong berbeda di papan P2 dan 1 bit kosong di papan P1
        uint8 p2Bit1 = 255;
        uint8 p2Bit2 = 255;
        for (uint8 b = 0; b < 64; b++) {
            if (((p2Board >> b) & 1) == 0) {
                if (p2Bit1 == 255) p2Bit1 = b;
                else {
                    p2Bit2 = b;
                    break;
                }
            }
        }
        uint8 p1Bit = 255;
        for (uint8 b = 0; b < 64; b++) {
            if (((p1Board >> b) & 1) == 0) {
                p1Bit = b;
                break;
            }
        }
        require(p2Bit2 != 255 && p1Bit != 255, "Need empty bits");

        // Di timestamp / blok yang PERSIS SAMA: P1 tembak 2x ke P2 DAN P2 tembak 1x ke P1
        vm.prank(session1);
        game.fireSabotage(roundId, player2, p2Bit1);
        vm.prank(session2);
        game.fireSabotage(roundId, player1, p1Bit);
        vm.prank(session1);
        game.fireSabotage(roundId, player2, p2Bit2);

        // Kedua inbox terisi akurat tanpa saling menimpa (bitwise OR stacking!)
        uint64 expectedP2Inbox = (uint64(1) << p2Bit1) | (uint64(1) << p2Bit2);
        assertEq(combat.getPendingInbox(roundId, player2), expectedP2Inbox, "2 stacked Glitch Stones in P2 inbox");
        assertEq(combat.getPendingInbox(roundId, player1), uint64(1) << p1Bit, "1 Glitch Stone in P1 inbox");
    }

    /// @notice [SIMULASI 3] Counterplay Nyata: Glitch Stone bisa dihancurkan oleh korban jika berhasil clear barisnya
    function test_1v1_GlitchStoneShatteredByRowClearCounterplay() public {
        // Gunakan harness kecil hanya untuk setup 7 sel baris 0 terisi, lalu uji mekanisme MonadianGame murni
        MonadianCombat c2 = new MonadianCombat();
        MonadianVault v2 = new MonadianVault();
        MonadianGameCounterplayHarness hGame = new MonadianGameCounterplayHarness(address(c2), address(v2));
        c2.setGameContract(address(hGame));
        v2.setGameContract(address(hGame));

        RoundConfig memory cfg = RoundConfig({
            entryFee: 0.1 ether,
            maxPlayers: 2,
            durationSeconds: 120,
            weaponsEnabled: true,
            winnerTakesAll: true,
            sponsorToken: address(0)
        });

        vm.prank(player1);
        uint256 roundId = hGame.createRound(cfg);
        vm.prank(player1);
        hGame.joinRound{value: 0.1 ether}(roundId);
        vm.prank(player2);
        hGame.joinRound{value: 0.1 ether}(roundId);
        vm.roll(block.number + 2);

        // Cari cycle yang menghasilkan DOT_1X1 (pieceId=0) di slot 0 untuk player2
        bytes32 seed = hGame.getEffectiveSeed(roundId);
        uint16 dotCycle = 0;
        for (uint16 cyc = 0; cyc < 300; cyc++) {
            if (MonadianPieces.getDeterministicPiece(seed, player2, cyc, 0) == MonadianPieces.DOT_1X1) {
                dotCycle = cyc;
                break;
            }
        }
        assertEq(MonadianPieces.getDeterministicPiece(seed, player2, dotCycle, 0), MonadianPieces.DOT_1X1);

        // Setup: P1 punya 30 mana; P2 punya baris 0 terisi di x=0..5 (0x3F), kosong di x=6 & x=7
        hGame.setTestState(roundId, player1, 0, 30, 0);
        hGame.setTestState(roundId, player2, 0x3F, 0, dotCycle);

        // P1 menembak Glitch Stone ke x=7, y=0 (bit 7) pada papan P2
        vm.prank(player1);
        hGame.fireSabotage(roundId, player2, 7);
        assertEq(c2.getPendingInbox(roundId, player2), uint64(1) << 7);

        // P2 menaruh DOT_1X1 di x=6, y=0 -> melengkapi baris 0 (6 balok + 1 baru + 1 Glitch Stone = 8/8!)
        vm.prank(player2);
        hGame.makeMove(roundId, 0, 6, 0);

        // Baris 0 meledak total -> Glitch Stone di bit 7 hancur & P2 mendapat 15 mana!
        PlayerState memory p2After = hGame.getPlayerState(roundId, player2);
        assertEq(p2After.board, 0, "Row 0 including Glitch Stone must be shattered");
        assertEq(p2After.mana, 15, "P2 earns 15 mana from shattering the sabotaged row");
    }

    /// @notice [SIMULASI 4] Sabotase Menutup Ruang Gerak Terakhir Lawan -> Lawan Terkunci -> Menang via claimTimeout (8s)
    function test_1v1_SabotageChokesLastSlotLeadingToKOWin() public {
        MonadianCombat c2 = new MonadianCombat();
        MonadianVault v2 = new MonadianVault();
        MonadianGameCounterplayHarness hGame = new MonadianGameCounterplayHarness(address(c2), address(v2));
        c2.setGameContract(address(hGame));
        v2.setGameContract(address(hGame));

        RoundConfig memory cfg = RoundConfig({
            entryFee: 0.1 ether,
            maxPlayers: 2,
            durationSeconds: 120,
            weaponsEnabled: true,
            winnerTakesAll: true,
            sponsorToken: address(0)
        });

        vm.prank(player1);
        uint256 roundId = hGame.createRound(cfg);
        vm.prank(player1);
        hGame.joinRound{value: 0.1 ether}(roundId);
        vm.prank(player2);
        hGame.joinRound{value: 0.1 ether}(roundId);
        vm.roll(block.number + 2);

        // Setup papan P2 sangat padat: hanya tersisa 1 petak kosong tunggal di bit 0 (0xFFFFFFFFFFFFFFFE)
        // dan P1 punya 30 mana untuk menutup petak terakhir tersebut!
        hGame.setTestState(roundId, player1, 0, 30, 0);
        hGame.setTestState(roundId, player2, ~uint64(1), 0, 0);

        // P1 menembak petak kosong terakhir (bit 0) milik P2!
        vm.prank(player1);
        hGame.fireSabotage(roundId, player2, 0);

        // P2 kini 100% terkunci (semua bidak revert collision)
        vm.prank(player2);
        vm.expectRevert("Move Invalid: Collision Detected");
        hGame.makeMove(roundId, 0, 0, 0);

        // Setelah 9 detik (> AFK_TIMEOUT = 8s), P1 mengeksekusi claimTimeout -> P2 KO & P1 Menang 0.19 MON!
        vm.warp(block.timestamp + 9);
        vm.prank(player1);
        hGame.claimTimeout(roundId, player2);

        assertEq(uint8(hGame.roundStatuses(roundId)), uint8(RoundStatus.COMPLETED));
        assertEq(hGame.champions(roundId), player1);
        assertEq(v2.claimable(player1), 0.19 ether);
    }

    function _setupHarness1v1(bool weaponsEnabled)
        internal
        returns (MonadianCombat c2, MonadianVault v2, MonadianGameCounterplayHarness hGame, uint256 roundId)
    {
        c2 = new MonadianCombat();
        v2 = new MonadianVault();
        hGame = new MonadianGameCounterplayHarness(address(c2), address(v2));
        c2.setGameContract(address(hGame));
        v2.setGameContract(address(hGame));

        RoundConfig memory cfg = RoundConfig({
            entryFee: 0.1 ether,
            maxPlayers: 2,
            durationSeconds: 120,
            weaponsEnabled: weaponsEnabled,
            winnerTakesAll: true,
            sponsorToken: address(0)
        });

        uint64 expiry = uint64(block.timestamp + 3600);
        vm.prank(player1);
        roundId = hGame.createRound(cfg);
        vm.prank(player1);
        hGame.joinRoundWithSession{value: 0.1 ether}(roundId, session1, expiry);
        vm.prank(player2);
        hGame.joinRoundWithSession{value: 0.1 ether}(roundId, session2, expiry);
        vm.roll(block.number + 2);
    }

    function _popcount64(uint64 v) internal pure returns (uint8 c) {
        for (uint8 i = 0; i < 64; i++) {
            if (((v >> i) & 1) != 0) c++;
        }
    }

    /// @notice [MULTI-WEAPON 1] Toxic Hand (60 Mana) mengutuk slot kosong -> SQR_3X3, konsisten di getHandPieces & makeMove, bertahan bila dihindari
    function test_MultiWeapon_ToxicHand_CursesSlotTo3x3AndPersistsIfDodged() public {
        (MonadianCombat c2, , MonadianGameCounterplayHarness hGame, uint256 roundId) = _setupHarness1v1(true);
        hGame.setTestState(roundId, player1, 0, 60, 0);
        hGame.setTestState(roundId, player2, 0, 0, 0);

        // P1 menembak TOXIC_HAND via Session Key (biaya 60 Mana)
        vm.prank(session1);
        hGame.fireWeapon(roundId, player2, AttackType.TOXIC_HAND, 0);
        assertEq(hGame.getPlayerState(roundId, player1).mana, 0);

        (uint64 stones, uint8 toxicCharges, bool frostActive) = c2.getInboxStatus(roundId, player2);
        assertEq(stones, 0);
        assertEq(toxicCharges, 1);
        assertFalse(frostActive);

        // getHandPieces() LANGSUNG menampilkan slot 0 = SQR_3X3 (ID 10)
        (uint8[3] memory handAfterCurse, ) = hGame.getHandPieces(roundId, player2);
        assertEq(handAfterCurse[0], MonadianPieces.SQR_3X3);

        // P2 tidak bisa menaruh slot 0 di (6,6) karena ukuran SQR_3X3 butuh x <= 5, y <= 5!
        vm.prank(session2);
        vm.expectRevert("Piece out of X boundary");
        hGame.makeMove(roundId, 0, 6, 6);

        // P2 mencoba menghindari kutukan dengan menaruh slot 1 dulu di (0, 5) atau sudut kosong
        // Temukan posisi valid untuk slot 1 pada papan kosong
        (uint8 w1, uint8 h1, ) = MonadianPieces.getPieceData(handAfterCurse[1]);
        uint8 safeX = 8 - w1;
        uint8 safeY = 8 - h1;
        vm.prank(session2);
        hGame.makeMove(roundId, 1, safeX, safeY);

        // Inbox toxic dikonsumsi, TAPI kutukan tetap menempel di playerToxicSlotMask (slot 0 tetap SQR_3X3!)
        (, uint8 remainingInboxToxic, ) = c2.getInboxStatus(roundId, player2);
        assertEq(remainingInboxToxic, 0);
        assertEq(hGame.playerToxicSlotMask(roundId, player2), 1);

        (uint8[3] memory handAfterDodge, bool[3] memory usedAfterDodge) = hGame.getHandPieces(roundId, player2);
        assertEq(handAfterDodge[0], MonadianPieces.SQR_3X3, "Curse must persist on slot 0 after dodging via slot 1");
        assertTrue(usedAfterDodge[1]);

        // P2 akhirnya menaruh slot 0 (SQR_3X3) di (0,0) -> mengisi 9 bit 0x070707 & membersihkan kutukan
        vm.prank(session2);
        hGame.makeMove(roundId, 0, 0, 0);
        assertEq(hGame.playerToxicSlotMask(roundId, player2), 0);
        assertEq(hGame.getPlayerState(roundId, player2).board & 0x070707, 0x070707);
    }

    /// @notice [MULTI-WEAPON 2] Frost Lock (100 Mana) menanam klaster 3 batu Frost + membekukan comboStreak & memangkas 50% mana
    function test_MultiWeapon_FrostLock_Plants3TileClusterAndFreezesComboMana() public {
        (MonadianCombat c2, , MonadianGameCounterplayHarness hGame, uint256 roundId) = _setupHarness1v1(true);

        // Cari cycle dengan DOT_1X1 di slot 0 untuk player2
        bytes32 seed = hGame.getEffectiveSeed(roundId);
        uint16 dotCycle = 0;
        for (uint16 cyc = 0; cyc < 300; cyc++) {
            if (MonadianPieces.getDeterministicPiece(seed, player2, cyc, 0) == MonadianPieces.DOT_1X1) {
                dotCycle = cyc;
                break;
            }
        }
        assertEq(MonadianPieces.getDeterministicPiece(seed, player2, dotCycle, 0), MonadianPieces.DOT_1X1);

        // P1 punya 100 mana; P2 punya comboStreak = 4 & baris 0 hampir penuh (7 bit: x=0..6 -> 0x7F)
        hGame.setTestState(roundId, player1, 0, 100, 0);
        hGame.setTestState(roundId, player2, 0x7F, 0, dotCycle);
        hGame.setComboForTest(roundId, player2, 4);

        // P1 menembakkan FROST_LOCK (100 Mana) ke sudut bawah-kanan bit 63 (7,7) pada papan P2
        vm.prank(session1);
        hGame.fireWeapon(roundId, player2, AttackType.FROST_LOCK, 63);
        assertEq(hGame.getPlayerState(roundId, player1).mana, 0);

        (uint64 stones, , bool frostActive) = c2.getInboxStatus(roundId, player2);
        // Bit 63 (7,7) + tetangga kiri 62 (6,7) + tetangga atas 55 (7,6) = tepat 3 bit!
        uint64 expectedCluster = (uint64(1) << 63) | (uint64(1) << 62) | (uint64(1) << 55);
        assertEq(stones, expectedCluster);
        assertEq(_popcount64(stones), 3);
        assertTrue(frostActive);

        // P2 meledakkan baris 0 dengan DOT_1X1 di (7,0):
        // Tanpa Frost: comboStreak 4 -> 5, mana = (10 * 35)/10 = 35
        // DENGAN Frost: comboStreak di-reset 0 -> 1, mana = ((10 * 15)/10) / 2 = 15 / 2 = 7!
        vm.prank(session2);
        hGame.makeMove(roundId, 0, 7, 0);

        PlayerState memory p2After = hGame.getPlayerState(roundId, player2);
        assertEq(p2After.comboStreak, 1, "Frost Lock must break combo streak down to 1");
        assertEq(p2After.mana, 7, "Frost Lock must halve earned mana on frozen clear");
        // 3 batu Frost kini tertanam permanen di papan P2 (baris 0 sudah meledak -> sisa tepat 3 batu Frost)
        assertEq(p2After.board, expectedCluster);
    }

    /// @notice [MULTI-WEAPON 3] Fuzz seluruh 64 koordinat Frost Lock (0..63): selalu tepat 3 bit valid tanpa row-wrapping
    function testFuzz_MultiWeapon_FrostClusterNeverWrapsRow(uint8 bitPos) public {
        vm.assume(bitPos < 64);
        (MonadianCombat c2, , MonadianGameCounterplayHarness hGame, uint256 roundId) = _setupHarness1v1(true);
        hGame.setTestState(roundId, player1, 0, 100, 0);

        vm.prank(session1);
        hGame.fireWeapon(roundId, player2, AttackType.FROST_LOCK, bitPos);

        (uint64 stones, , bool frostActive) = c2.getInboxStatus(roundId, player2);
        assertTrue(frostActive);
        assertEq(_popcount64(stones), 3, "Frost Lock must always plant exactly 3 unique tiles");

        uint8 cx = bitPos % 8;
        uint8 cy = bitPos / 8;
        for (uint8 b = 0; b < 64; b++) {
            if (((stones >> b) & 1) != 0) {
                uint8 bx = b % 8;
                uint8 by = b / 8;
                uint8 dx = bx > cx ? bx - cx : cx - bx;
                uint8 dy = by > cy ? by - cy : cy - by;
                assertLe(dx + dy, 1, "Every frost stone must be adjacent within 8x8 bounds (zero row wrap)");
            }
        }
    }

    /// @notice [MULTI-WEAPON 4] Toxic Hand charge dibatasi maks 3 (revert jika inbox penuh agar Mana tidak terbakar) & mengutuk 3 slot sekaligus
    function test_MultiWeapon_ToxicChargesCappedAt3_CursesAll3Slots() public {
        (MonadianCombat c2, , MonadianGameCounterplayHarness hGame, uint256 roundId) = _setupHarness1v1(true);
        hGame.setTestState(roundId, player1, 0, 300, 0);

        for (uint8 i = 0; i < 3; i++) {
            vm.prank(session1);
            hGame.fireWeapon(roundId, player2, AttackType.TOXIC_HAND, 0);
        }

        // Tembakan ke-4 saat inbox Toxic penuh harus revert & tidak membakar 60 Mana
        vm.prank(session1);
        vm.expectRevert("Target toxic inbox full");
        hGame.fireWeapon(roundId, player2, AttackType.TOXIC_HAND, 0);
        assertEq(hGame.getPlayerState(roundId, player1).mana, 120, "Remaining mana must not be burned on full inbox");

        (, uint8 toxicCharges, ) = c2.getInboxStatus(roundId, player2);
        assertEq(toxicCharges, 3, "Pending toxic charges must cap cleanly at MAX_PENDING_TOXIC (3)");

        (uint8[3] memory pieces, ) = hGame.getHandPieces(roundId, player2);
        assertEq(pieces[0], MonadianPieces.SQR_3X3);
        assertEq(pieces[1], MonadianPieces.SQR_3X3);
        assertEq(pieces[2], MonadianPieces.SQR_3X3);
    }

    /// @notice [MULTI-WEAPON 5] Validasi insufficient mana & Zen Mode guard untuk seluruh 3 senjata
    function test_MultiWeapon_ManaAndZenGuards() public {
        (, , MonadianGameCounterplayHarness hGame, uint256 roundId) = _setupHarness1v1(true);
        hGame.setTestState(roundId, player1, 0, 59, 0);

        vm.prank(session1);
        vm.expectRevert("Insufficient mana");
        hGame.fireWeapon(roundId, player2, AttackType.TOXIC_HAND, 0);

        hGame.setTestState(roundId, player1, 0, 99, 0);
        vm.prank(session1);
        vm.expectRevert("Insufficient mana");
        hGame.fireWeapon(roundId, player2, AttackType.FROST_LOCK, 0);

        // Mode Zen (weaponsEnabled = false) menolak semua senjata
        (, , MonadianGameCounterplayHarness zenGame, uint256 zenRoundId) = _setupHarness1v1(false);
        zenGame.setTestState(zenRoundId, player1, 0, 200, 0);

        vm.prank(session1);
        vm.expectRevert("Weapons disabled in Zen mode");
        zenGame.fireWeapon(zenRoundId, player2, AttackType.FROST_LOCK, 10);
    }
}

contract MonadianGameCounterplayHarness is MonadianGame {
    constructor(address _combat, address _vault) MonadianGame(_combat, _vault) {}

    function setTestState(
        uint256 roundId,
        address player,
        uint64 board,
        uint32 mana,
        uint16 handCycle
    ) external {
        PlayerState storage st = playerStates[roundId][player];
        st.board = board;
        st.mana = mana;
        st.handCycle = handCycle;
        st.usedPiecesMask = 0;
    }

    function setComboForTest(uint256 roundId, address player, uint8 comboStreak) external {
        playerStates[roundId][player].comboStreak = comboStreak;
    }
}
