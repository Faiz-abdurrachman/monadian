// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";
import {IMonadianVault} from "./interfaces/IMonadianVault.sol";

interface IMonadianRoundRegistry {
    function isRoundOpenForBounty(uint256 roundId) external view returns (bool);
}

/**
 * @title MonadianVault
 * @notice Escrow tiket turnamen dengan pola Pull-Over-Push anti-DoS,
 *         refund penuh untuk ronde dibatalkan, serta pemisahan tegas antara
 *         3% token burn (0x...dEaD) dan 2% communityTreasury yang tersimpan nyata di Vault.
 */
contract MonadianVault is IMonadianVault, ReentrancyGuardTransient {
    address public constant BURN_ADDRESS = 0x000000000000000000000000000000000000dEaD;
    address public immutable DEPLOYER;
    address public gameContract;

    mapping(uint256 => uint256) public override prizePools;
    mapping(uint256 => bool) public override isSettled;
    mapping(uint256 => bool) public override isCancelled;
    mapping(uint256 => mapping(address => uint256)) public override sponsorDeposits;

    // Pull-Over-Push: saldo siap klaim per pemenang/pemain refund
    mapping(address => uint256) public override claimable;

    uint256 public totalActivePools;
    uint256 public override totalClaimable;
    uint256 public override totalBurned;
    uint256 public override communityTreasury;

    modifier onlyGame() {
        _onlyGame();
        _;
    }

    function _onlyGame() internal view {
        require(msg.sender == gameContract, "Only game contract");
    }

    constructor() {
        DEPLOYER = msg.sender;
    }

    function setGameContract(address _gameContract) external {
        require(msg.sender == DEPLOYER, "Only deployer");
        require(gameContract == address(0), "Game contract already set");
        require(_gameContract != address(0), "Invalid address");
        gameContract = _gameContract;
    }

    /**
     * @notice Menyetor biaya tiket masuk turnamen ke dalam pot hadiah ronde.
     * @dev Hanya dapat dipanggil oleh MonadianGame saat pemain bergabung ke ronde aktif matchmaking.
     */
    function depositEntry(uint256 roundId) external payable override onlyGame {
        require(roundId != 0, "Invalid roundId");
        require(!isSettled[roundId], "Round already settled");
        require(msg.value > 0, "Zero entry fee");

        prizePools[roundId] += msg.value;
        totalActivePools += msg.value;
    }

    /**
     * @notice Menyetor dana sponsor / hadiah bounty langsung ke dalam pot ronde yang valid.
     */
    function depositSponsorBounty(uint256 roundId) external payable override {
        require(roundId != 0, "Invalid roundId");
        require(gameContract != address(0), "Game contract not set");
        require(!isSettled[roundId], "Round already settled");
        require(msg.value > 0, "Zero sponsor bounty");
        require(IMonadianRoundRegistry(gameContract).isRoundOpenForBounty(roundId), "Round not open for bounty");

        prizePools[roundId] += msg.value;
        totalActivePools += msg.value;
        sponsorDeposits[roundId][msg.sender] += msg.value;

        emit SponsorBountyDeposited(roundId, msg.sender, msg.value);
    }

    /**
     * @notice Mengkreditkan pot hadiah (Mode Winner-Takes-All) secara Pull-Over-Push.
     *         Alokasi: 95% Juara 1 (claimable), 3% Burn, 2% Community Treasury.
     */
    function settleWinnerTakesAll(
        uint256 roundId,
        address champion
    ) external override onlyGame nonReentrant {
        require(roundId != 0, "Invalid roundId");
        require(!isSettled[roundId], "Already settled");
        require(champion != address(0), "Invalid champion");

        isSettled[roundId] = true;
        uint256 totalPot = prizePools[roundId];
        prizePools[roundId] = 0;
        totalActivePools -= totalPot;

        if (totalPot == 0) {
            emit PrizeDistributed(roundId, champion, 0, 0, 0, 0, 0);
            return;
        }

        uint256 championShare = (totalPot * 95) / 100;
        uint256 feePool = totalPot - championShare;
        uint256 burnedAmount = (feePool * 60) / 100; // 3% dari totalPot
        uint256 treasuryAmount = feePool - burnedAmount; // 2% + dust pembulatan

        claimable[champion] += championShare;
        totalClaimable += championShare;
        communityTreasury += treasuryAmount;
        totalBurned += burnedAmount;

        if (burnedAmount > 0) {
            (bool sBurn, ) = payable(BURN_ADDRESS).call{value: burnedAmount}("");
            require(sBurn, "Burn transfer failed");
        }

        emit PrizeDistributed(
            roundId,
            champion,
            championShare,
            0,
            0,
            burnedAmount,
            treasuryAmount
        );
    }

    /**
     * @notice Mengkreditkan pot hadiah (Mode Podium Esports) secara Pull-Over-Push.
     *         Alokasi 3+ pemain: 65% Juara 1, 20% Juara 2, 10% Juara 3, 5% fee (3% Burn + 2% Treasury).
     *         Alokasi 2 pemain (tanpa Juara 3): porsi kosong diredistribusi ke Juara 1 (75%/20%/5%), bukan dibakar.
     */
    function settleRound(
        uint256 roundId,
        address champion,
        address runnerUp,
        address thirdPlace
    ) external override onlyGame nonReentrant {
        require(roundId != 0, "Invalid roundId");
        require(!isSettled[roundId], "Already settled");
        require(champion != address(0), "Invalid champion");

        isSettled[roundId] = true;
        uint256 totalPot = prizePools[roundId];
        prizePools[roundId] = 0;
        totalActivePools -= totalPot;

        if (totalPot == 0) {
            emit PrizeDistributed(roundId, champion, 0, 0, 0, 0, 0);
            return;
        }

        uint256 runnerUpShare = (runnerUp != address(0) && runnerUp != champion)
            ? (totalPot * 20) / 100
            : 0;
        uint256 thirdShare = (thirdPlace != address(0) && thirdPlace != champion && thirdPlace != runnerUp)
            ? (totalPot * 10) / 100
            : 0;

        // Total 95% selalu diberikan ke pemain; slot podium kosong diredistribusi ke Juara 1
        uint256 playerTotalShare = (totalPot * 95) / 100;
        uint256 championShare = playerTotalShare - runnerUpShare - thirdShare;

        uint256 feePool = totalPot - playerTotalShare;
        uint256 burnedAmount = (feePool * 60) / 100; // 3% dari totalPot
        uint256 treasuryAmount = feePool - burnedAmount; // 2% + dust pembulatan

        claimable[champion] += championShare;
        if (runnerUpShare > 0) {
            claimable[runnerUp] += runnerUpShare;
        }
        if (thirdShare > 0) {
            claimable[thirdPlace] += thirdShare;
        }
        totalClaimable += playerTotalShare;
        communityTreasury += treasuryAmount;
        totalBurned += burnedAmount;

        if (burnedAmount > 0) {
            (bool sBurn, ) = payable(BURN_ADDRESS).call{value: burnedAmount}("");
            require(sBurn, "Burn transfer failed");
        }

        emit PrizeDistributed(
            roundId,
            champion,
            championShare,
            runnerUpShare,
            thirdShare,
            burnedAmount,
            treasuryAmount
        );
    }

    /**
     * @notice Menandai ronde dibatalkan agar peserta & sponsor dapat menarik refund.
     */
    function markCancelled(uint256 roundId) external override onlyGame {
        require(roundId != 0, "Invalid roundId");
        require(!isSettled[roundId], "Already settled");
        isSettled[roundId] = true;
        isCancelled[roundId] = true;
    }

    /**
     * @notice Mengkreditkan refund entry fee pemain ke saldo claimable setelah ronde dibatalkan.
     */
    function creditRefund(uint256 roundId, address player, uint256 amount) external override onlyGame {
        require(isCancelled[roundId], "Round not cancelled");
        require(player != address(0), "Invalid player");
        require(amount > 0 && prizePools[roundId] >= amount, "Invalid refund amount");

        prizePools[roundId] -= amount;
        totalActivePools -= amount;
        claimable[player] += amount;
        totalClaimable += amount;

        emit RefundCredited(roundId, player, amount);
    }

    /**
     * @notice Pemenang atau pemain refund menarik seluruh saldo claimable mereka (Pull-Over-Push).
     */
    function claimPrize() external override nonReentrant returns (uint256 amount) {
        amount = claimable[msg.sender];
        require(amount > 0, "Nothing to claim");

        claimable[msg.sender] = 0;
        totalClaimable -= amount;

        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "Prize transfer failed");

        emit PrizeClaimed(msg.sender, amount);
    }

    /**
     * @notice Sponsor menarik kembali bounty yang disetor pada ronde yang dibatalkan.
     */
    function claimSponsorRefund(uint256 roundId) external override nonReentrant returns (uint256 amount) {
        require(isCancelled[roundId], "Round not cancelled");
        amount = sponsorDeposits[roundId][msg.sender];
        require(amount > 0, "No sponsor deposit");
        require(prizePools[roundId] >= amount, "Insufficient pool");

        sponsorDeposits[roundId][msg.sender] = 0;
        prizePools[roundId] -= amount;
        totalActivePools -= amount;

        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "Sponsor refund failed");

        emit SponsorRefundClaimed(roundId, msg.sender, amount);
    }

    /**
     * @notice Deployer menarik akumulasi communityTreasury yang nyata tersimpan di Vault.
     */
    function withdrawTreasury(address payable to) external override nonReentrant returns (uint256 amount) {
        require(msg.sender == DEPLOYER, "Only deployer");
        require(to != address(0), "Invalid recipient");
        amount = communityTreasury;
        require(amount > 0, "Empty treasury");

        communityTreasury = 0;

        (bool ok, ) = to.call{value: amount}("");
        require(ok, "Treasury transfer failed");

        emit TreasuryWithdrawn(to, amount);
    }
}
