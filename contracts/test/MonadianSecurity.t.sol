// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {MonadianGame} from "../src/MonadianGame.sol";
import {MonadianCombat} from "../src/MonadianCombat.sol";
import {MonadianVault} from "../src/MonadianVault.sol";
import {RoundConfig, RoundStatus, PlayerState, AttackType} from "../src/Structs.sol";

/// @notice Kontrak penerima yang selalu menolak transfer MON untuk menguji anti-DoS Pull-Over-Push
contract RevertingPlayer {
    function join(MonadianGame game, uint256 roundId) external payable {
        game.joinRound{value: msg.value}(roundId);
    }

    receive() external payable {
        revert("Reject native MON");
    }
}

/// @notice Kontrak penyerang reentrancy pada claimPrize()
contract ReentrantClaimer {
    MonadianVault public vault;
    uint256 public attempts;

    constructor(MonadianVault _vault) {
        vault = _vault;
    }

    function join(MonadianGame game, uint256 roundId) external payable {
        game.joinRound{value: msg.value}(roundId);
    }

    function attackClaim() external {
        vault.claimPrize();
    }

    receive() external payable {
        if (attempts < 2) {
            attempts++;
            try vault.claimPrize() {} catch {}
        }
    }
}

/// @notice Kontrak penyerang yang mencoba membaca seed/tangan di transaksi yang sama saat memicu _startRound ([S-2])
contract SeedGrinderAttacker {
    function joinAndInspectSameTx(MonadianGame game, uint256 roundId)
        external
        payable
        returns (bytes32 storedSeed, bytes32 effectiveSeed, bool handReverted, bool moveReverted)
    {
        game.joinRound{value: msg.value}(roundId);
        storedSeed = game.roundSeeds(roundId);
        effectiveSeed = game.getEffectiveSeed(roundId);
        try game.getHandPieces(roundId, address(this)) {
            handReverted = false;
        } catch {
            handReverted = true;
        }
        try game.makeMove(roundId, 0, 0, 0) {
            moveReverted = false;
        } catch {
            moveReverted = true;
        }
    }
}

/// @notice Harness khusus test untuk mengatur state board & comboStreak tinggi
contract MonadianGameHarness is MonadianGame {
    constructor(address _combat, address _vault) MonadianGame(_combat, _vault) {}

    function setBoardAndComboForTest(
        uint256 roundId,
        address player,
        uint64 board,
        uint8 comboStreak,
        uint16 handCycle
    ) external {
        PlayerState storage st = playerStates[roundId][player];
        st.board = board;
        st.comboStreak = comboStreak;
        st.handCycle = handCycle;
    }
}

contract MonadianSecurityTest is Test {
    MonadianGame public game;
    MonadianCombat public combat;
    MonadianVault public vault;

    address public host = address(0xA11CE);
    address public player1 = address(0x1111);
    address public player2 = address(0x2222);
    address public player3 = address(0x3333);
    address public attacker = address(0xBAD);
    address public sponsor = address(0x5904);
    address public sessionKey1 = address(0x5E551041);

    function setUp() public {
        combat = new MonadianCombat();
        vault = new MonadianVault();
        game = new MonadianGame(address(combat), address(vault));
        combat.setGameContract(address(game));
        vault.setGameContract(address(game));

        vm.deal(host, 50 ether);
        vm.deal(player1, 50 ether);
        vm.deal(player2, 50 ether);
        vm.deal(player3, 50 ether);
        vm.deal(attacker, 50 ether);
        vm.deal(sponsor, 50 ether);
    }

    function _defaultConfig(uint16 maxPlayers, bool weapons, bool wta)
        internal
        pure
        returns (RoundConfig memory)
    {
        return RoundConfig({
            entryFee: 0.1 ether,
            maxPlayers: maxPlayers,
            durationSeconds: 60,
            weaponsEnabled: weapons,
            winnerTakesAll: wta,
            sponsorToken: address(0)
        });
    }

    /// @notice [C-SC-1] Attacker eksternal tidak bisa lagi memanggil MonadianCombat.fireWeapon langsung
    function test_C_SC_1_RevertDirectFireWeapon() public {
        vm.prank(host);
        uint256 roundId = game.createRound(_defaultConfig(2, true, true));

        vm.prank(player1);
        game.joinRound{value: 0.1 ether}(roundId);
        vm.prank(player2);
        game.joinRound{value: 0.1 ether}(roundId);

        vm.prank(attacker);
        vm.expectRevert("Only game contract");
        combat.fireWeapon(roundId, attacker, player1, AttackType.GLITCH_STONE, 0);
    }

    /// @notice [C-SC-2] Front-runner tidak dapat membajak setGameContract() di Vault atau Combat
    function test_C_SC_2_RevertFrontRunSetGameContract() public {
        MonadianVault freshVault = new MonadianVault();
        MonadianCombat freshCombat = new MonadianCombat();

        vm.startPrank(attacker);
        vm.expectRevert("Only deployer");
        freshVault.setGameContract(attacker);

        vm.expectRevert("Only deployer");
        freshCombat.setGameContract(attacker);
        vm.stopPrank();
    }

    /// @notice [C-SC-3] Kontrak Runner-Up yang menolak native MON tidak lagi mengunci prize pool
    function test_C_SC_3_NoPushPaymentDoS_RevertingRunnerUp() public {
        RevertingPlayer griefingRunnerUp = new RevertingPlayer();
        vm.deal(address(griefingRunnerUp), 1 ether);

        vm.prank(host);
        uint256 roundId = game.createRound(_defaultConfig(2, true, false));

        vm.prank(player1);
        game.joinRound{value: 0.1 ether}(roundId);
        griefingRunnerUp.join{value: 0.1 ether}(game, roundId);

        vm.warp(block.timestamp + 10);

        // Eliminasi griefingRunnerUp tidak boleh revert meski kontraknya menolak MON!
        vm.prank(player1);
        game.claimTimeout(roundId, address(griefingRunnerUp));

        assertEq(uint8(game.roundStatuses(roundId)), uint8(RoundStatus.COMPLETED));
        assertEq(vault.claimable(player1), 0.15 ether);
        assertEq(vault.claimable(address(griefingRunnerUp)), 0.04 ether);

        // Player 1 tetap bisa menarik hadiahnya tanpa terblokir oleh griefingRunnerUp
        uint256 beforeBal = player1.balance;
        vm.prank(player1);
        vault.claimPrize();
        assertEq(player1.balance - beforeBal, 0.15 ether);
    }

    /// @notice [C-SC-4] Cancel round & full refund untuk pemain dan sponsor + tolak deposit ke ronde settled/invalid
    function test_C_SC_4_CancelRoundFullRefundAndDepositGuards() public {
        vm.prank(host);
        uint256 roundId = game.createRound(_defaultConfig(4, true, false));

        vm.prank(player1);
        game.joinRound{value: 0.1 ether}(roundId);

        vm.prank(sponsor);
        vault.depositSponsorBounty{value: 1 ether}(roundId);

        // Deposit ke roundId yang tidak ada harus revert
        vm.prank(sponsor);
        vm.expectRevert("Round not open for bounty");
        vault.depositSponsorBounty{value: 0.5 ether}(999);

        // Deposit entry langsung ke Vault (bukan via Game) harus revert
        vm.prank(attacker);
        vm.expectRevert("Only game contract");
        vault.depositEntry{value: 0.1 ether}(roundId);

        // Host membatalkan ronde -> pemain dan sponsor mendapat refund 100%
        vm.prank(host);
        game.cancelRound(roundId);
        assertEq(uint8(game.roundStatuses(roundId)), uint8(RoundStatus.CANCELLED));

        uint256 p1Before = player1.balance;
        vm.prank(player1);
        vault.claimPrize();
        assertEq(player1.balance - p1Before, 0.1 ether);

        uint256 sponsorBefore = sponsor.balance;
        vm.prank(sponsor);
        vault.claimSponsorRefund(roundId);
        assertEq(sponsor.balance - sponsorBefore, 1 ether);

        assertEq(address(vault).balance, 0);

        // Deposit bounty ke ronde yang sudah dibatalkan harus revert
        vm.prank(sponsor);
        vm.expectRevert("Round already settled");
        vault.depositSponsorBounty{value: 0.5 ether}(roundId);
    }

    /// @notice [C-SC-5] Winner-Takes-All 95% + pemisahan 3% burn / 2% treasury nyata di Vault
    function test_C_SC_5_WinnerTakesAll_And_RealTreasuryAccounting() public {
        vm.prank(host);
        uint256 roundId = game.createRound(_defaultConfig(2, true, true));

        vm.prank(player1);
        game.joinRound{value: 0.1 ether}(roundId);
        vm.prank(player2);
        game.joinRound{value: 0.1 ether}(roundId);

        vm.warp(block.timestamp + 10);
        vm.prank(player1);
        game.claimTimeout(roundId, player2);

        // 95% dari 0.2 ether = 0.19 ether untuk juara 1 (0 untuk runner-up pada WTA)
        assertEq(vault.claimable(player1), 0.19 ether);
        assertEq(vault.claimable(player2), 0);

        // Fee 5% = 0.01 ether -> 0.006 ether burn, 0.004 ether communityTreasury nyata di Vault
        assertEq(vault.totalBurned(), 0.006 ether);
        assertEq(vault.communityTreasury(), 0.004 ether);

        vm.prank(player1);
        vault.claimPrize();

        // Deployer dapat menarik treasury nyata dari Vault
        address payable treasuryWallet = payable(address(0x7EA5));
        vault.withdrawTreasury(treasuryWallet);
        assertEq(treasuryWallet.balance, 0.004 ether);
        assertEq(address(vault).balance, 0);
    }

    /// @notice [H-SC-1] Tidak ada overflow uint8 saat clear >= 2 baris pada comboStreak tinggi (sebelumnya Panic 0x11)
    function test_H_SC_1_NoUint8ScoreOverflowOnHighCombo() public {
        MonadianCombat c2 = new MonadianCombat();
        MonadianVault v2 = new MonadianVault();
        MonadianGameHarness hGame = new MonadianGameHarness(address(c2), address(v2));
        c2.setGameContract(address(hGame));
        v2.setGameContract(address(hGame));

        vm.prank(host);
        uint256 roundId = hGame.createRound(_defaultConfig(2, true, true));

        vm.prank(player1);
        hGame.joinRound{value: 0.1 ether}(roundId);
        vm.prank(player2);
        hGame.joinRound{value: 0.1 ether}(roundId);
        vm.roll(block.number + 2);

        // Pasang papan dengan hampir penuh 1 baris & 1 kolom tepat menyisakan piece slot 0 di (0, 0)
        // dan comboStreak = 25, handCycle = 300 (> 255)
        (uint8[3] memory pieces, ) = hGame.getHandPieces(roundId, player1);
        // Gunakan helper board yang kosong di posisi piece[0]@(0,0), namun mengisi penuh baris 0 dan kolom 0 sisanya
        // Langkah 1: tempatkan piece[0] di papan kosong untuk mengetahui mask tepatnya
        vm.prank(player1);
        hGame.makeMove(roundId, 0, 0, 0);
        uint64 mask0 = hGame.getPlayerState(roundId, player1).board;
        assertTrue(mask0 != 0 && pieces[0] < 19);

        // Reset ke ronde baru & pasang komplementer baris 0 + kolom 0 di luar mask0 + comboStreak 25 + handCycle 300
        vm.prank(host);
        uint256 roundId2 = hGame.createRound(_defaultConfig(2, true, true));
        vm.prank(player1);
        hGame.joinRound{value: 0.1 ether}(roundId2);
        vm.prank(player2);
        hGame.joinRound{value: 0.1 ether}(roundId2);
        vm.roll(block.number + 2);

        // Ambil mask piece[0] pada handCycle = 300 dengan mengubah handCycle terlebih dahulu
        hGame.setBoardAndComboForTest(roundId2, player1, 0, 25, 300);
        (uint8[3] memory pieces300, ) = hGame.getHandPieces(roundId2, player1);
        assertTrue(pieces300[0] < 19);

        // Isi semua bit baris 0 (0xFF) dan kolom 0 (0x0101010101010101) KECUALI area 3x3 kiri atas (maks ukuran balok)
        // Lalu isi tepat sisa baris 0 & kolom 0 di luar piece mask menggunakan snapshot
        uint256 snap = vm.snapshotState();
        vm.prank(player1);
        hGame.makeMove(roundId2, 0, 0, 0);
        uint64 mask300 = hGame.getPlayerState(roundId2, player1).board;
        vm.revertToState(snap);

        // Baris 0 (0xFF) dan Kolom 0 (0x0101010101010101) di-clear simultan -> 2 lines * 10 * 25 = 500 (> 255!)
        uint64 preBoard = (uint64(0xFF) | uint64(0x0101010101010101)) & ~mask300;
        hGame.setBoardAndComboForTest(roundId2, player1, preBoard, 25, 300);

        vm.prank(player1);
        hGame.makeMove(roundId2, 0, 0, 0);

        PlayerState memory st = hGame.getPlayerState(roundId2, player1);
        assertEq(st.comboStreak, 25); // Terjaga pada MAX_COMBO_STREAK, tidak overflow
        assertEq(st.handCycle, 300);  // uint16 mendukung > 255
        assertTrue(st.score >= 500, "Expected >= 500 score without uint8 overflow");
    }

    /// @notice [H-SC-2] Penyerang Sybil tidak dapat memulai ronde lebih awal sebelum MATCHMAKING_TIMEOUT
    function test_H_SC_2_RevertSybilEarlyStartRound() public {
        vm.prank(host);
        uint256 roundId = game.createRound(_defaultConfig(16, true, false));

        vm.prank(sponsor);
        vault.depositSponsorBounty{value: 5 ether}(roundId);

        vm.prank(player1);
        game.joinRound{value: 0.1 ether}(roundId);
        vm.prank(player2);
        game.joinRound{value: 0.1 ether}(roundId);

        // Sybil player1 mencoba startRound sebelum timeout -> MUST REVERT
        vm.prank(player1);
        vm.expectRevert("Only creator before timeout");
        game.startRound(roundId);

        // Setelah MATCHMAKING_TIMEOUT, siapa pun bisa memulai agar dana tidak tersandera host AFK
        vm.warp(block.timestamp + game.MATCHMAKING_TIMEOUT());
        vm.prank(player1);
        game.startRound(roundId);
        assertEq(uint8(game.roundStatuses(roundId)), uint8(RoundStatus.ACTIVE));
    }

    /// @notice [M-SC-1] Mode Zen (weaponsEnabled == false) memblokir fireSabotage & endRoundByTimer memenangkan skor tertinggi
    function test_M_SC_1_ZenModeBlocksWeapons_And_EndRoundByTimer() public {
        vm.prank(host);
        uint256 roundId = game.createRound(_defaultConfig(2, false, true));

        vm.prank(player1);
        game.joinRound{value: 0.1 ether}(roundId);
        vm.prank(player2);
        game.joinRound{value: 0.1 ether}(roundId);
        vm.roll(block.number + 2);

        vm.prank(player1);
        vm.expectRevert("Weapons disabled in Zen mode");
        game.fireSabotage(roundId, player2, 10);

        // Player 1 melangkah (score 5), Player 2 tidak melangkah (score 0)
        vm.prank(player1);
        game.makeMove(roundId, 0, 0, 0);

        // Waktu ronde habis -> endRoundByTimer menyelesaikan ronde dengan Player 1 sebagai juara
        vm.warp(block.timestamp + 61);
        game.endRoundByTimer(roundId);

        assertEq(uint8(game.roundStatuses(roundId)), uint8(RoundStatus.COMPLETED));
        assertEq(game.champions(roundId), player1);
        assertEq(vault.claimable(player1), 0.19 ether);
    }

    /// @notice [C-FE-3] Scoped Session Key dapat mengeksekusi makeMove atas nama pemain, tetapi TIDAK BISA claimPrize
    function test_C_FE_3_ScopedSessionKey_CanMove_CannotClaimPrize() public {
        vm.prank(host);
        uint256 roundId = game.createRound(_defaultConfig(2, true, true));

        uint64 expiry = uint64(block.timestamp + 30 minutes);

        vm.prank(player1);
        game.joinRoundWithSession{value: 0.1 ether}(roundId, sessionKey1, expiry);

        vm.prank(player2);
        game.joinRound{value: 0.1 ether}(roundId);
        vm.roll(block.number + 2);

        // Session key mengeksekusi makeMove atas nama player1!
        vm.prank(sessionKey1);
        game.makeMove(roundId, 0, 0, 0);

        PlayerState memory p1 = game.getPlayerState(roundId, player1);
        assertTrue(p1.board != 0);
        assertEq(p1.score, 5);

        // Akhiri ronde dengan kemenangan player1
        vm.warp(block.timestamp + 10);
        vm.prank(player1);
        game.claimTimeout(roundId, player2);

        // Session key TIDAK bisa mencuri hadiah dari Vault!
        vm.prank(sessionKey1);
        vm.expectRevert("Nothing to claim");
        vault.claimPrize();

        // Hanya pemilik asli (player1) yang bisa claimPrize
        vm.prank(player1);
        uint256 claimed = vault.claimPrize();
        assertEq(claimed, 0.19 ether);
    }

    /// @notice Uji anti-reentrancy pada claimPrize()
    function test_NoReentrancyOnClaimPrize() public {
        ReentrantClaimer evil = new ReentrantClaimer(vault);
        vm.deal(address(evil), 1 ether);

        vm.prank(host);
        uint256 roundId = game.createRound(_defaultConfig(2, true, true));

        evil.join{value: 0.1 ether}(game, roundId);
        vm.prank(player2);
        game.joinRound{value: 0.1 ether}(roundId);

        vm.warp(block.timestamp + 10);
        game.claimTimeout(roundId, player2);

        uint256 balBefore = address(evil).balance;
        evil.attackClaim();
        assertEq(address(evil).balance - balBefore, 0.19 ether);
        assertEq(vault.claimable(address(evil)), 0);
    }

    /// @notice Fuzz test: konservasi 100% wei untuk semua nilai pot acak pada Podium & Winner-Takes-All
    function testFuzz_VaultPayoutConservation(uint96 rawEntryFee, bool winnerTakesAll, bool hasThird) public {
        uint256 entryFee = bound(uint256(rawEntryFee), 1000, 100 ether);
        uint16 maxP = hasThird ? 3 : 2;

        vm.prank(host);
        uint256 roundId = game.createRound(
            RoundConfig({
                entryFee: entryFee,
                maxPlayers: maxP,
                durationSeconds: 60,
                weaponsEnabled: true,
                winnerTakesAll: winnerTakesAll,
                sponsorToken: address(0)
            })
        );

        vm.deal(player1, entryFee);
        vm.deal(player2, entryFee);
        vm.deal(player3, entryFee);

        vm.prank(player1);
        game.joinRound{value: entryFee}(roundId);
        vm.prank(player2);
        game.joinRound{value: entryFee}(roundId);
        if (hasThird) {
            vm.prank(player3);
            game.joinRound{value: entryFee}(roundId);
        }

        vm.warp(block.timestamp + 10);
        if (hasThird) {
            game.claimTimeout(roundId, player3);
        }
        game.claimTimeout(roundId, player2);

        uint256 totalPot = entryFee * maxP;
        uint256 totalDistributed =
            vault.claimable(player1) +
            vault.claimable(player2) +
            vault.claimable(player3) +
            vault.totalBurned() +
            vault.communityTreasury();

        // Konservasi 100% tepat hingga 1 wei!
        assertEq(totalDistributed, totalPot);
        // Saldo Vault tepat sama dengan totalClaimable + communityTreasury
        assertEq(address(vault).balance, vault.totalClaimable() + vault.communityTreasury());
    }

    /// @notice [C-1] Setelah durationSeconds berakhir, pecundang TIDAK boleh memanggil claimTimeout untuk mencuri pot juara!
    function test_C_1_RevertPostTimerClaimTimeoutHijack() public {
        vm.prank(host);
        uint256 roundId = game.createRound(_defaultConfig(2, true, true));

        vm.prank(player1);
        game.joinRound{value: 0.1 ether}(roundId);
        vm.prank(player2);
        game.joinRound{value: 0.1 ether}(roundId);
        vm.roll(block.number + 2);

        // Player 1 mencetak skor, Player 2 diam (skor 0)
        vm.prank(player1);
        game.makeMove(roundId, 0, 0, 0);

        // Waktu ronde 60 detik berakhir (sekarang t = start + 69 > start + 60 dan > lastMove + 8)
        vm.warp(block.timestamp + 69);

        // Pecundang (player2) mencoba claimTimeout pada juara (player1) -> MUST REVERT!
        vm.prank(player2);
        vm.expectRevert("Round duration expired");
        game.claimTimeout(roundId, player1);

        // Hanya endRoundByTimer yang sah, dan Player 1 tetap menang!
        vm.prank(player2);
        game.endRoundByTimer(roundId);
        assertEq(game.champions(roundId), player1);
        assertEq(vault.claimable(player1), 0.19 ether);
        assertEq(vault.claimable(player2), 0);
    }

    /// @notice [H-1] Sponsor eksternal dapat membatalkan ronde macet setelah MATCHMAKING_TIMEOUT & menarik 100% bounty
    function test_H_1_SponsorCanCancelStalledMatchmakingAfterTimeout() public {
        vm.prank(host);
        uint256 roundId = game.createRound(_defaultConfig(2, true, true));

        // Sponsor menyetor bounty, tetapi hanya 0 atau 1 pemain yang join lalu host menghilang
        vm.prank(sponsor);
        vault.depositSponsorBounty{value: 2 ether}(roundId);

        vm.prank(player1);
        game.joinRound{value: 0.1 ether}(roundId);

        // Sebelum timeout, sponsor belum boleh membatalkan
        vm.prank(sponsor);
        vm.expectRevert("Not authorized to cancel");
        game.cancelRound(roundId);

        // Setelah MATCHMAKING_TIMEOUT, sponsor berhak membatalkan & menarik penuh 2 ether + player1 mendapat refund 0.1 ether
        vm.warp(block.timestamp + game.MATCHMAKING_TIMEOUT());
        vm.prank(sponsor);
        game.cancelRound(roundId);

        assertEq(uint8(game.roundStatuses(roundId)), uint8(RoundStatus.CANCELLED));

        uint256 sponsorBefore = sponsor.balance;
        vm.prank(sponsor);
        vault.claimSponsorRefund(roundId);
        assertEq(sponsor.balance - sponsorBefore, 2 ether);

        uint256 p1Before = player1.balance;
        vm.prank(player1);
        vault.claimPrize();
        assertEq(player1.balance - p1Before, 0.1 ether);
        assertEq(address(vault).balance, 0);
    }

    /// @notice [L-2 & L-5] Eliminated player tidak bisa menyalahgunakan stale session binding & pemilik dapat revokeSessionKey
    function test_L_2_L_5_SessionKeyRevocationAndPreJoinCleanup() public {
        vm.prank(host);
        uint256 roundId = game.createRound(_defaultConfig(3, true, false));

        uint64 expiry = uint64(block.timestamp + 30 minutes);

        // Player 1 join dan tidak sengaja mengikat alamat player2 sebagai sessionKey SEBELUM player2 join
        vm.prank(player1);
        game.joinRoundWithSession{value: 0.1 ether}(roundId, player2, expiry);

        // Player 2 join -> binding lama pada roundSessionKeys[roundId][player2] otomatis terhapus!
        vm.prank(player2);
        game.joinRound{value: 0.1 ether}(roundId);
        vm.prank(player3);
        game.joinRound{value: 0.1 ether}(roundId);

        // Eliminasi player2 via AFK
        vm.warp(block.timestamp + 10);
        vm.prank(player1);
        game.claimTimeout(roundId, player2);

        // Player 2 yang sudah tereliminasi mencoba makeMove -> MUST REVERT (tidak fall-through ke player1!)
        vm.prank(player2);
        vm.expectRevert("Player eliminated");
        game.makeMove(roundId, 0, 0, 0);

        // Player 1 authorize sessionKey1 lalu revokeSessionKey -> sessionKey1 langsung ditolak
        vm.prank(player1);
        game.authorizeSessionKey(roundId, sessionKey1, uint64(block.timestamp + 30 minutes));

        vm.prank(attacker);
        vm.expectRevert("Not session key owner");
        game.revokeSessionKey(roundId, sessionKey1);

        vm.prank(player1);
        game.revokeSessionKey(roundId, sessionKey1);

        vm.prank(sessionKey1);
        vm.expectRevert("Player eliminated");
        game.makeMove(roundId, 0, 0, 0);
    }

    /// @notice [L-3] TOXIC_HAND ke target dengan inbox penuh (3 charges) revert alih-alih membakar 60 Mana diam-diam
    function test_L_3_RevertToxicHandWhenInboxFull() public {
        MonadianCombat c2 = new MonadianCombat();
        MonadianVault v2 = new MonadianVault();
        MonadianGameHarness hGame = new MonadianGameHarness(address(c2), address(v2));
        c2.setGameContract(address(hGame));
        v2.setGameContract(address(hGame));

        vm.prank(host);
        uint256 roundId = hGame.createRound(_defaultConfig(2, true, true));

        vm.prank(player1);
        hGame.joinRound{value: 0.1 ether}(roundId);
        vm.prank(player2);
        hGame.joinRound{value: 0.1 ether}(roundId);
        vm.roll(block.number + 2);

        // Bangun mana >= 240 untuk player1 dengan line clears di combo tinggi
        uint256 snap = vm.snapshotState();
        vm.prank(player1);
        hGame.makeMove(roundId, 0, 0, 0);
        uint64 mask0 = hGame.getPlayerState(roundId, player1).board;
        vm.revertToState(snap);

        uint64 preBoard = (uint64(0xFF) | uint64(0x0101010101010101)) & ~mask0;
        hGame.setBoardAndComboForTest(roundId, player1, preBoard, 25, 0);
        vm.prank(player1);
        hGame.makeMove(roundId, 0, 0, 0); // +337 mana

        uint32 manaBefore = hGame.getPlayerState(roundId, player1).mana;
        assertTrue(manaBefore >= 240);

        // 3x TOXIC_HAND berhasil mengisi penuh MAX_PENDING_TOXIC = 3
        vm.startPrank(player1);
        hGame.fireWeapon(roundId, player2, AttackType.TOXIC_HAND, 0);
        hGame.fireWeapon(roundId, player2, AttackType.TOXIC_HAND, 0);
        hGame.fireWeapon(roundId, player2, AttackType.TOXIC_HAND, 0);

        // Tembakan ke-4 MUST REVERT & Mana tidak terbakar
        uint32 manaAfter3 = hGame.getPlayerState(roundId, player1).mana;
        vm.expectRevert("Target toxic inbox full");
        hGame.fireWeapon(roundId, player2, AttackType.TOXIC_HAND, 0);
        vm.stopPrank();

        assertEq(hGame.getPlayerState(roundId, player1).mana, manaAfter3);
    }

    /// @notice [L-4] Tie-breaker berbasis skill di endRoundByTimer (score -> mana -> comboStreak -> lastMoveTimestamp)
    function test_L_4_SkillBasedTieBreakerOnTimerEnd() public {
        vm.prank(host);
        uint256 roundId = game.createRound(_defaultConfig(2, true, true));

        // Player 1 join lebih dulu, Player 2 join belakangan
        vm.prank(player1);
        game.joinRound{value: 0.1 ether}(roundId);
        vm.prank(player2);
        game.joinRound{value: 0.1 ether}(roundId);
        vm.roll(block.number + 2);

        // Player 1 melangkah pada t+1 (score = 5), Player 2 melangkah lebih baru pada t+5 (score = 5)
        vm.warp(block.timestamp + 1);
        vm.prank(player1);
        game.makeMove(roundId, 0, 0, 0);

        vm.warp(block.timestamp + 4);
        vm.prank(player2);
        game.makeMove(roundId, 0, 0, 0);

        // Kedua pemain skor sama (5), mana sama (0), combo sama (0), tetapi Player 2 lebih aktif (lastMoveTimestamp lebih baru)
        vm.warp(block.timestamp + 60);
        game.endRoundByTimer(roundId);
        assertEq(game.champions(roundId), player2);
    }

    /// @notice [L-6] depositSponsorBounty ditolak jika MATCHMAKING sudah timeout atau ronde ACTIVE sudah melewati durationSeconds
    function test_L_6_RevertBountyAfterMatchmakingTimeoutOrRoundExpiry() public {
        vm.prank(host);
        uint256 r1 = game.createRound(_defaultConfig(2, true, true));

        // Setelah MATCHMAKING_TIMEOUT, tidak boleh menyetor bounty ke lobi mati
        vm.warp(block.timestamp + game.MATCHMAKING_TIMEOUT());
        vm.prank(sponsor);
        vm.expectRevert("Round not open for bounty");
        vault.depositSponsorBounty{value: 0.5 ether}(r1);

        // Untuk ronde ACTIVE yang durasinya sudah berakhir, bounty juga ditolak
        vm.prank(host);
        uint256 r2 = game.createRound(_defaultConfig(2, true, true));
        vm.prank(player1);
        game.joinRound{value: 0.1 ether}(r2);
        vm.prank(player2);
        game.joinRound{value: 0.1 ether}(r2);

        vm.warp(block.timestamp + 61);
        vm.prank(sponsor);
        vm.expectRevert("Round not open for bounty");
        vault.depositSponsorBounty{value: 0.5 ether}(r2);
    }

    /// @notice [S-1] Stale Matchmaking Lobby Sniping dicegah: joinRound ditolak setelah MATCHMAKING_TIMEOUT & non-peserta dilarang startRound
    function test_S_1_RevertLateJoinAfterMatchmakingTimeout_And_NonParticipantStart() public {
        // Skenario A: Lobi 1v1 terbengkalai dengan bounty sponsor -> attacker mencoba snipe setelah 10 menit -> MUST REVERT
        vm.prank(host);
        uint256 r1 = game.createRound(_defaultConfig(2, true, true));
        vm.prank(sponsor);
        vault.depositSponsorBounty{value: 2 ether}(r1);
        vm.prank(player1);
        game.joinRound{value: 0.1 ether}(r1);

        vm.warp(block.timestamp + game.MATCHMAKING_TIMEOUT());

        vm.prank(attacker);
        vm.expectRevert("Matchmaking timed out");
        game.joinRound{value: 0.1 ether}(r1);

        // Host/sponsor masih bisa membatalkan & mengembalikan 100% dana tanpa ter-snipe
        vm.prank(sponsor);
        game.cancelRound(r1);
        assertEq(uint8(game.roundStatuses(r1)), uint8(RoundStatus.CANCELLED));

        // Skenario B: Lobi 4-pemain dengan 2 peserta terdaftar -> setelah timeout, non-peserta TIDAK boleh startRound!
        vm.prank(host);
        uint256 r2 = game.createRound(_defaultConfig(4, true, false));
        vm.prank(player1);
        game.joinRound{value: 0.1 ether}(r2);
        vm.prank(player2);
        game.joinRound{value: 0.1 ether}(r2);

        vm.warp(block.timestamp + game.MATCHMAKING_TIMEOUT());

        vm.prank(attacker);
        vm.expectRevert("Not a participant");
        game.startRound(r2);

        // Peserta terdaftar (player2) tetap berhak memulai ronde setelah timeout
        vm.prank(player2);
        game.startRound(r2);
        assertEq(uint8(game.roundStatuses(r2)), uint8(RoundStatus.ACTIVE));
    }

    /// @notice [S-2] Deferred Future-Block Seed: same-tx smart contract seed grinding diblokir & seed tersegel deterministik di blok N+2
    function test_S_2_RevertSameBlockSmartContractSeedGrinding_And_SealAfterFutureBlock() public {
        SeedGrinderAttacker grinder = new SeedGrinderAttacker();
        vm.deal(address(grinder), 1 ether);

        vm.prank(host);
        uint256 roundId = game.createRound(_defaultConfig(2, true, true));

        vm.prank(player1);
        game.joinRound{value: 0.1 ether}(roundId);

        uint256 startBlock = block.number;
        // Kontrak penyerang masuk sebagai slot terakhir (memicu _startRound) & mencoba mengintip seed di transaksi yang sama
        (bytes32 storedSeed, bytes32 effectiveSeed, bool handReverted, bool moveReverted) =
            grinder.joinAndInspectSameTx{value: 0.1 ether}(game, roundId);

        assertEq(game.roundSeedBlocks(roundId), startBlock + 1);
        assertEq(storedSeed, bytes32(0), "Stored seed must stay 0 in start block");
        assertEq(effectiveSeed, bytes32(0), "Effective seed must stay 0 in start block");
        assertTrue(handReverted, "getHandPieces must revert in start block");
        assertTrue(moveReverted, "makeMove must revert in start block");

        // Di blok startBlock + 1 (blok seed itu sendiri) -> blockhash(startBlock + 1) masih 0, tetap diblokir!
        vm.roll(startBlock + 1);
        assertEq(game.getEffectiveSeed(roundId), bytes32(0), "Seed must stay 0 during seedBlock");
        vm.expectRevert("Seed not ready");
        game.getHandPieces(roundId, player1);
        vm.prank(player1);
        vm.expectRevert("Seed not ready");
        game.makeMove(roundId, 0, 0, 0);

        // Di blok startBlock + 2 (blok masa depan telah tersegel konsensus) -> seed siap & konsisten sebelum/sesudah segel!
        vm.roll(startBlock + 2);
        bytes32 previewSeed = game.getEffectiveSeed(roundId);
        assertTrue(previewSeed != bytes32(0), "Effective seed must be ready at startBlock + 2");
        (uint8[3] memory handBeforeSeal, ) = game.getHandPieces(roundId, player1);

        // Langkah pertama menyegel roundSeeds[roundId] secara permanen dengan nilai yang 100% identik
        vm.prank(player1);
        game.makeMove(roundId, 0, 0, 0);
        assertEq(game.roundSeeds(roundId), previewSeed, "Sealed seed must match preview seed 1:1");
        (uint8[3] memory handAfterSeal, bool[3] memory usedAfterSeal) = game.getHandPieces(roundId, player1);
        assertEq(handAfterSeal[0], handBeforeSeal[0]);
        assertEq(handAfterSeal[1], handBeforeSeal[1]);
        assertEq(handAfterSeal[2], handBeforeSeal[2]);
        assertTrue(usedAfterSeal[0]);

        // Fallback >256 blok tidak pernah deadlock: ronde baru yang tidak langsung bergerak selama 300 blok tetap menghasilkan seed valid
        vm.prank(host);
        uint256 rFallback = game.createRound(_defaultConfig(2, true, true));
        vm.prank(player1);
        game.joinRound{value: 0.1 ether}(rFallback);
        vm.prank(player2);
        game.joinRound{value: 0.1 ether}(rFallback);

        vm.roll(block.number + 300);
        assertTrue(game.getEffectiveSeed(rFallback) != bytes32(0), "Fallback seed must remain non-zero past 256 blocks");
        vm.prank(player1);
        game.makeMove(rFallback, 0, 0, 0);
        assertTrue(game.roundSeeds(rFallback) != bytes32(0));
    }
}
