// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {MonadianVault} from "../src/MonadianVault.sol";

contract MockGameRegistry {
    mapping(uint256 => bool) public openRounds;

    function setOpen(uint256 roundId, bool open) external {
        openRounds[roundId] = open;
    }

    function isRoundOpenForBounty(uint256 roundId) external view returns (bool) {
        return openRounds[roundId];
    }
}

contract MonadianVaultTest is Test {
    MonadianVault public vault;
    MockGameRegistry public mockGame;
    address public gameContract;
    address public champion = address(0x1111);
    address public runnerUp = address(0x2222);
    address public thirdPlace = address(0x3333);
    address public constant BURN_ADDRESS = 0x000000000000000000000000000000000000dEaD;

    function setUp() public {
        vault = new MonadianVault();
        mockGame = new MockGameRegistry();
        gameContract = address(mockGame);
        vault.setGameContract(gameContract);
        mockGame.setOpen(1, true);
        mockGame.setOpen(2, true);
        mockGame.setOpen(3, true);
    }

    function test_DepositEntry() public {
        uint256 roundId = 1;
        vm.deal(gameContract, 1 ether);

        vm.startPrank(gameContract);
        vault.depositEntry{value: 0.1 ether}(roundId);
        assertEq(vault.prizePools(roundId), 0.1 ether);

        vault.depositEntry{value: 0.1 ether}(roundId);
        assertEq(vault.prizePools(roundId), 0.2 ether);
        vm.stopPrank();
    }

    function test_SettleRound_PayoutDistribution_PullOverPush() public {
        uint256 roundId = 1;
        uint256 totalPot = 1.6 ether; // 16 players x 0.1 MON
        vm.deal(gameContract, totalPot);

        vm.startPrank(gameContract);
        vault.depositEntry{value: totalPot}(roundId);
        vault.settleRound(roundId, champion, runnerUp, thirdPlace);
        vm.stopPrank();

        assertTrue(vault.isSettled(roundId));
        assertEq(vault.prizePools(roundId), 0);

        // 65% = 1.04 ether, 20% = 0.32 ether, 10% = 0.16 ether
        assertEq(vault.claimable(champion), 1.04 ether);
        assertEq(vault.claimable(runnerUp), 0.32 ether);
        assertEq(vault.claimable(thirdPlace), 0.16 ether);

        // Fee 5% = 0.08 ether -> 3% burn (0.048 ether) + 2% treasury nyata di Vault (0.032 ether)
        assertEq(BURN_ADDRESS.balance, 0.048 ether);
        assertEq(vault.totalBurned(), 0.048 ether);
        assertEq(vault.communityTreasury(), 0.032 ether);

        // Pull claim masing-masing pemenang
        vm.prank(champion);
        vault.claimPrize();
        assertEq(champion.balance, 1.04 ether);

        vm.prank(runnerUp);
        vault.claimPrize();
        assertEq(runnerUp.balance, 0.32 ether);

        vm.prank(thirdPlace);
        vault.claimPrize();
        assertEq(thirdPlace.balance, 0.16 ether);

        // Saldo tersisa di Vault tepat sebesar communityTreasury
        assertEq(address(vault).balance, 0.032 ether);
    }

    function test_SettleRound_RevertIfNotGame() public {
        uint256 roundId = 1;
        vm.deal(gameContract, 1 ether);
        vm.prank(gameContract);
        vault.depositEntry{value: 1 ether}(roundId);

        vm.expectRevert("Only game contract");
        vault.settleRound(roundId, champion, runnerUp, thirdPlace);
    }

    function test_SettleRound_RevertIfAlreadySettled() public {
        uint256 roundId = 1;
        vm.deal(gameContract, 1 ether);

        vm.startPrank(gameContract);
        vault.depositEntry{value: 1 ether}(roundId);
        vault.settleRound(roundId, champion, runnerUp, thirdPlace);

        vm.expectRevert("Already settled");
        vault.settleRound(roundId, champion, runnerUp, thirdPlace);
        vm.stopPrank();
    }

    function test_DepositSponsorBounty() public {
        uint256 roundId = 2;
        address sponsor = address(0x7777);
        vm.deal(sponsor, 2 ether);

        vm.prank(sponsor);
        vault.depositSponsorBounty{value: 1.5 ether}(roundId);

        assertEq(vault.prizePools(roundId), 1.5 ether);
    }

    function test_SettleWinnerTakesAll_PayoutDistribution() public {
        uint256 roundId = 3;
        uint256 totalPot = 1.6 ether;
        vm.deal(gameContract, totalPot);

        address champ = address(0x8888);

        vm.startPrank(gameContract);
        vault.depositEntry{value: totalPot}(roundId);
        vault.settleWinnerTakesAll(roundId, champ);
        vm.stopPrank();

        assertTrue(vault.isSettled(roundId));
        assertEq(vault.claimable(champ), 1.52 ether);

        vm.prank(champ);
        vault.claimPrize();
        assertEq(champ.balance, 1.52 ether);

        // 3% burned = 0.048 ether, 2% communityTreasury = 0.032 ether
        assertEq(BURN_ADDRESS.balance, 0.048 ether);
        assertEq(vault.communityTreasury(), 0.032 ether);
        assertEq(address(vault).balance, 0.032 ether);
    }
}
