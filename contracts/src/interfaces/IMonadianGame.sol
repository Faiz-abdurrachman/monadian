// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {AttackType, PlayerState, RoundConfig} from "../Structs.sol";

interface IMonadianGame {
    event RoundCreated(uint256 indexed roundId, address indexed creator, uint16 maxPlayers, uint256 entryFee);
    event PlayerJoined(uint256 indexed roundId, address indexed player);
    event RoundStarted(uint256 indexed roundId, bytes32 seed, uint32 startTime);
    event RoundSeedSealed(uint256 indexed roundId, bytes32 seed);
    event RoundCancelled(uint256 indexed roundId, address indexed cancelledBy);
    event SessionKeyAuthorized(uint256 indexed roundId, address indexed player, address indexed sessionKey, uint64 expiry);
    event SessionKeyRevoked(uint256 indexed roundId, address indexed player, address indexed sessionKey);
    event PiecePlaced(uint256 indexed roundId, address indexed player, uint64 newBoard, uint8 linesCleared);
    event ComboScored(uint256 indexed roundId, address indexed player, uint8 streak, uint32 manaEarned);
    event PlayerEliminated(uint256 indexed roundId, address indexed player, uint8 rank);
    event RoundEnded(uint256 indexed roundId, address champion);

    function createRound(RoundConfig calldata config) external returns (uint256 roundId);
    function joinRound(uint256 roundId) external payable;
    function joinRoundWithSession(uint256 roundId, address sessionKey, uint64 sessionExpiry) external payable;
    function authorizeSessionKey(uint256 roundId, address sessionKey, uint64 expiry) external;
    function revokeSessionKey(uint256 roundId, address sessionKey) external;
    function startRound(uint256 roundId) external;
    function cancelRound(uint256 roundId) external;

    function makeMove(uint256 roundId, uint8 pieceSlot, uint8 x, uint8 y) external;
    function fireSabotage(uint256 roundId, address target, uint8 targetBitPosition) external;
    function fireWeapon(uint256 roundId, address target, AttackType weapon, uint8 targetBitPosition) external;
    function claimTimeout(uint256 roundId, address target) external;
    function endRoundByTimer(uint256 roundId) external;

    function getEffectiveSeed(uint256 roundId) external view returns (bytes32);
    function getPlayerState(uint256 roundId, address player) external view returns (PlayerState memory);
    function getHandPieces(uint256 roundId, address player) external view returns (uint8[3] memory pieces, bool[3] memory used);
}
