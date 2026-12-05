// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {AttackType} from "../Structs.sol";

interface IMonadianCombat {
    event AttackDispatched(
        uint256 indexed roundId,
        address indexed attacker,
        address indexed target,
        AttackType weapon,
        uint8 stoneCount
    );

    function fireWeapon(
        uint256 roundId,
        address attacker,
        address target,
        AttackType weapon,
        uint8 targetBitPosition
    ) external;

    function consumeInbox(uint256 roundId, address player) external returns (uint64 stones);

    function consumeFullInbox(uint256 roundId, address player)
        external
        returns (uint64 stones, uint8 toxicCharges, bool frostActive);

    function getPendingInbox(uint256 roundId, address target) external view returns (uint64);

    function getPendingToxicCharges(uint256 roundId, address target) external view returns (uint8);

    function getInboxStatus(uint256 roundId, address target)
        external
        view
        returns (uint64 stones, uint8 toxicCharges, bool frostActive);
}
