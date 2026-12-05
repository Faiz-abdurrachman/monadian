// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {AttackType} from "./Structs.sol";
import {IMonadianCombat} from "./interfaces/IMonadianCombat.sol";

/**
 * @title MonadianCombat
 * @notice Pola Asynchronous Combat Inbox: Memisahkan penulisan serangan dari state target
 *         sehingga validator Monad dapat mengeksekusi semua transaksi pemain secara murni paralel.
 */
contract MonadianCombat is IMonadianCombat {
    address public immutable DEPLOYER;
    address public gameContract;

    uint8 public constant MAX_PENDING_TOXIC = 3;

    // roundId => target => pendingStonesMask (uint64)
    mapping(uint256 => mapping(address => uint64)) public targetInboxes;

    // roundId => target => jumlah kutukan Toxic Hand tertunda (memaksa slot kosong -> SQR_3X3)
    mapping(uint256 => mapping(address => uint8)) public targetToxicCharges;

    // roundId => target => status Frost Lock tertunda (mereset comboStreak & memangkas 50% mana langkah berikutnya)
    mapping(uint256 => mapping(address => bool)) public targetFrostPending;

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
     * @notice Menembakkan senjata sabotase ke inbox pemain target.
     * @dev Hanya dapat dipanggil oleh MonadianGame setelah validasi mana, status ronde,
     *      dan mode senjata (weaponsEnabled). HANYA menulis ke slot inbox milik target.
     *      - GLITCH_STONE: menanam 1 batu pada targetBitPosition.
     *      - TOXIC_HAND: menambah 1 muatan kutukan Toxic Hand (maks 3) -> memaksa slot bidak target menjadi SQR_3X3.
     *      - FROST_LOCK: menanam klaster 3 batu Frost berdekatan (terjaga dalam batas 8x8) + mengaktifkan Frost Freeze.
     */
    function fireWeapon(
        uint256 roundId,
        address attacker,
        address target,
        AttackType weapon,
        uint8 targetBitPosition
    ) external override onlyGame {
        require(attacker != address(0) && target != address(0), "Invalid address");
        require(attacker != target, "Cannot attack self");
        require(targetBitPosition < 64, "Invalid target bit");

        uint8 stoneCount = 0;

        if (weapon == AttackType.GLITCH_STONE) {
            uint64 stoneBit = uint64(1) << targetBitPosition;
            targetInboxes[roundId][target] |= stoneBit;
            stoneCount = 1;
        } else if (weapon == AttackType.TOXIC_HAND) {
            uint8 currentCharges = targetToxicCharges[roundId][target];
            require(currentCharges < MAX_PENDING_TOXIC, "Target toxic inbox full");
            targetToxicCharges[roundId][target] = currentCharges + 1;
            stoneCount = 0;
        } else if (weapon == AttackType.FROST_LOCK) {
            // Klaster 3 petak Frost L-shape berbasis bitwise (0 division, 0 row-wrapping, 100% dalam 8x8)
            uint8 x = targetBitPosition & 7;
            uint8 rowBase = targetBitPosition & 0x38;
            uint8 bit1Pos = x < 7 ? targetBitPosition + 1 : targetBitPosition - 1;
            uint8 bit2Pos = rowBase < 56 ? targetBitPosition + 8 : targetBitPosition - 8;

            uint64 bit0 = uint64(1) << targetBitPosition;
            uint64 bit1 = uint64(1) << bit1Pos;
            uint64 bit2 = uint64(1) << bit2Pos;

            targetInboxes[roundId][target] |= (bit0 | bit1 | bit2);
            targetFrostPending[roundId][target] = true;
            stoneCount = 3;
        }

        emit AttackDispatched(roundId, attacker, target, weapon, stoneCount);
    }

    /**
     * @notice Mengonsumsi bitmask batu tertunda di inbox pemain (kompatibilitas mundur).
     */
    function consumeInbox(uint256 roundId, address player)
        external
        override
        onlyGame
        returns (uint64 stones)
    {
        stones = targetInboxes[roundId][player];
        if (stones != 0) {
            targetInboxes[roundId][player] = 0;
        }
    }

    /**
     * @notice Mengonsumsi seluruh muatan serangan masuk (Glitch/Frost stones, Toxic charges, Frost freeze).
     * @dev Hanya dapat dipanggil oleh MonadianGame saat pemain target mengeksekusi gilirannya.
     */
    function consumeFullInbox(uint256 roundId, address player)
        external
        override
        onlyGame
        returns (uint64 stones, uint8 toxicCharges, bool frostActive)
    {
        stones = targetInboxes[roundId][player];
        if (stones != 0) {
            targetInboxes[roundId][player] = 0;
        }

        toxicCharges = targetToxicCharges[roundId][player];
        if (toxicCharges != 0) {
            targetToxicCharges[roundId][player] = 0;
        }

        frostActive = targetFrostPending[roundId][player];
        if (frostActive) {
            targetFrostPending[roundId][player] = false;
        }
    }

    /**
     * @notice Melihat bitmask batu tertunda di inbox target.
     */
    function getPendingInbox(uint256 roundId, address target)
        external
        view
        override
        returns (uint64)
    {
        return targetInboxes[roundId][target];
    }

    /**
     * @notice Melihat jumlah muatan kutukan Toxic Hand tertunda di inbox target.
     */
    function getPendingToxicCharges(uint256 roundId, address target)
        external
        view
        override
        returns (uint8)
    {
        return targetToxicCharges[roundId][target];
    }

    /**
     * @notice Melihat seluruh status serangan tertunda (batu, kutukan toxic, frost freeze) di inbox target.
     */
    function getInboxStatus(uint256 roundId, address target)
        external
        view
        override
        returns (uint64 stones, uint8 toxicCharges, bool frostActive)
    {
        return (
            targetInboxes[roundId][target],
            targetToxicCharges[roundId][target],
            targetFrostPending[roundId][target]
        );
    }
}
