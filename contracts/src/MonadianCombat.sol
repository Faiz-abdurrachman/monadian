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

    // roundId => target => pendingStonesMask (uint64)
    mapping(uint256 => mapping(address => uint64)) public targetInboxes;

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
     *      dan mode senjata (weaponsEnabled). HANYA menulis ke slot targetInboxes.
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

        uint64 stoneBit = uint64(1) << targetBitPosition;
        targetInboxes[roundId][target] |= stoneBit;

        emit AttackDispatched(roundId, attacker, target, weapon, 1);
    }

    /**
     * @notice Mengonsumsi seluruh serangan masuk yang terkumpul di inbox pemain.
     * @dev Hanya dapat dipanggil oleh MonadianGame saat pemain target mengeksekusi gilirannya.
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
     * @notice Melihat status serangan tertunda di inbox target.
     */
    function getPendingInbox(uint256 roundId, address target)
        external
        view
        override
        returns (uint64)
    {
        return targetInboxes[roundId][target];
    }
}
