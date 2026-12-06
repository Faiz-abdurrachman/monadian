// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";
import {PlayerState, RoundConfig, RoundStatus, AttackType, SessionAuth} from "./Structs.sol";
import {MonadianPieces} from "./MonadianPieces.sol";
import {IMonadianCombat} from "./interfaces/IMonadianCombat.sol";
import {IMonadianVault} from "./interfaces/IMonadianVault.sol";
import {IMonadianGame} from "./interfaces/IMonadianGame.sol";

/**
 * @title MonadianGame
 * @notice Game Core Engine untuk Monadian di Monad.
 *         Menerapkan penyimpanan papan uint64, logika bitwise collision & line clears,
 *         Mempool Mana engine, scoped ephemeral session keys, serta matchmaking & refund aman.
 */
contract MonadianGame is IMonadianGame, ReentrancyGuardTransient {
    uint64 private constant ROW_MASK = 0xFF;
    uint64 private constant COL_MASK = 0x0101010101010101;
    uint32 public constant AFK_TIMEOUT = 8 seconds;
    uint32 public constant MATCHMAKING_TIMEOUT = 10 minutes;
    uint32 public constant GLITCH_STONE_COST = 30;
    uint32 public constant TOXIC_HAND_COST = 60;
    uint32 public constant FROST_LOCK_COST = 100;
    uint8 public constant MAX_COMBO_STREAK = 25;
    uint64 public constant MAX_SESSION_TTL = 1 hours;

    IMonadianCombat public immutable COMBAT_MODULE;
    IMonadianVault public immutable VAULT_MODULE;

    uint256 public nextRoundId = 1;

    mapping(uint256 => RoundConfig) public roundConfigs;
    mapping(uint256 => RoundStatus) public roundStatuses;
    mapping(uint256 => address) public roundCreators;
    mapping(uint256 => uint32) public roundCreatedAt;
    mapping(uint256 => bytes32) public roundSeeds;
    mapping(uint256 => uint256) public roundSeedBlocks;
    mapping(uint256 => bytes32) private roundSeedSalts;
    mapping(uint256 => uint32) public roundStartTimes;
    mapping(uint256 => address[]) public roundPlayers;
    mapping(uint256 => uint256) public activePlayersCount;

    // roundId => player => PlayerState (Storage Terisolasi 100% Monad Parallel)
    mapping(uint256 => mapping(address => PlayerState)) public playerStates;

    // roundId => player => bitmask 3-bit slot tangan yang dikutuk Toxic Hand (SQR_3X3)
    mapping(uint256 => mapping(address => uint8)) public playerToxicSlotMask;

    // roundId => sessionKey => SessionAuth (izin terbatas HANYA untuk makeMove & fireSabotage/fireWeapon)
    mapping(uint256 => mapping(address => SessionAuth)) public roundSessionKeys;

    // Podium ranks per round
    mapping(uint256 => address) public champions;
    mapping(uint256 => address) public runnersUp;
    mapping(uint256 => address) public thirdPlaces;

    constructor(address _combatModule, address _vaultModule) {
        require(_combatModule != address(0), "Invalid combat");
        require(_vaultModule != address(0), "Invalid vault");
        COMBAT_MODULE = IMonadianCombat(_combatModule);
        VAULT_MODULE = IMonadianVault(_vaultModule);
    }

    /**
     * @notice Membuat arena ronde baru.
     */
    function createRound(RoundConfig calldata config) external override returns (uint256 roundId) {
        require(config.maxPlayers >= 2 && config.maxPlayers <= 32, "Invalid maxPlayers");
        require(config.durationSeconds >= 30 && config.durationSeconds <= 3600, "Invalid duration");
        require(config.sponsorToken == address(0), "Only native MON supported");

        roundId = nextRoundId++;
        roundConfigs[roundId] = config;
        roundStatuses[roundId] = RoundStatus.MATCHMAKING;
        roundCreators[roundId] = msg.sender;
        roundCreatedAt[roundId] = uint32(block.timestamp);

        emit RoundCreated(roundId, msg.sender, config.maxPlayers, config.entryFee);
    }

    /**
     * @notice Pemain bergabung ke ronde pertandingan.
     */
    function joinRound(uint256 roundId) external payable override nonReentrant {
        _joinRound(roundId, address(0), 0);
    }

    /**
     * @notice Pemain bergabung sekaligus mendaftarkan ephemeral session key dalam 1 transaksi.
     */
    function joinRoundWithSession(
        uint256 roundId,
        address sessionKey,
        uint64 sessionExpiry
    ) external payable override nonReentrant {
        require(sessionKey != address(0), "Invalid session key");
        _joinRound(roundId, sessionKey, sessionExpiry);
    }

    function _joinRound(uint256 roundId, address sessionKey, uint64 sessionExpiry) internal {
        require(roundStatuses[roundId] == RoundStatus.MATCHMAKING, "Not in matchmaking");
        require(
            block.timestamp < uint256(roundCreatedAt[roundId]) + MATCHMAKING_TIMEOUT,
            "Matchmaking timed out"
        );
        RoundConfig memory config = roundConfigs[roundId];
        require(msg.value == config.entryFee, "Incorrect entry fee");
        require(roundPlayers[roundId].length < config.maxPlayers, "Lobby is full");

        PlayerState storage state = playerStates[roundId][msg.sender];
        require(!state.isAlive && state.lastMoveTimestamp == 0, "Already joined");

        // Pastikan msg.sender tidak mewarisi binding SessionAuth lama sebelum bergabung
        delete roundSessionKeys[roundId][msg.sender];

        // Strict CEI: selesaikan seluruh mutasi state internal sebelum external call ke Vault
        state.isAlive = true;
        state.board = 0;
        state.mana = 0;
        state.score = 0;
        state.handCycle = 0;
        state.comboStreak = 0;
        state.usedPiecesMask = 0;
        state.koBadges = 0;
        state.lastMoveTimestamp = uint32(block.timestamp);
        state.finishRank = 0;

        roundPlayers[roundId].push(msg.sender);
        activePlayersCount[roundId] += 1;

        if (sessionKey != address(0)) {
            _bindSessionKey(roundId, msg.sender, sessionKey, sessionExpiry);
        }

        emit PlayerJoined(roundId, msg.sender);

        // Jika lobi penuh, otomatis mulai ronde sebelum interaksi eksternal
        if (roundPlayers[roundId].length == config.maxPlayers) {
            _startRound(roundId);
        }

        if (msg.value > 0) {
            VAULT_MODULE.depositEntry{value: msg.value}(roundId);
        }
    }

    /**
     * @notice Mendaftarkan ephemeral session key untuk ronde spesifik (HANYA makeMove & fireSabotage).
     */
    function authorizeSessionKey(
        uint256 roundId,
        address sessionKey,
        uint64 expiry
    ) external override {
        RoundStatus status = roundStatuses[roundId];
        require(status == RoundStatus.MATCHMAKING || status == RoundStatus.ACTIVE, "Round not open");
        require(playerStates[roundId][msg.sender].isAlive, "Not an active player");
        _bindSessionKey(roundId, msg.sender, sessionKey, expiry);
    }

    /**
     * @notice Mencabut ephemeral session key yang sebelumnya diotorisasi oleh pemain.
     */
    function revokeSessionKey(uint256 roundId, address sessionKey) external override {
        SessionAuth memory existing = roundSessionKeys[roundId][sessionKey];
        require(existing.player == msg.sender, "Not session key owner");
        delete roundSessionKeys[roundId][sessionKey];
        emit SessionKeyRevoked(roundId, msg.sender, sessionKey);
    }

    function _bindSessionKey(
        uint256 roundId,
        address player,
        address sessionKey,
        uint64 expiry
    ) internal {
        require(sessionKey != address(0) && sessionKey != player, "Invalid session key");
        require(playerStates[roundId][sessionKey].lastMoveTimestamp == 0, "Cannot bind player as session key");
        require(
            expiry > block.timestamp && expiry <= block.timestamp + MAX_SESSION_TTL,
            "Invalid session expiry"
        );

        SessionAuth memory existing = roundSessionKeys[roundId][sessionKey];
        require(existing.player == address(0) || existing.player == player, "Session key already bound");

        roundSessionKeys[roundId][sessionKey] = SessionAuth({player: player, expiry: expiry});
        emit SessionKeyAuthorized(roundId, player, sessionKey, expiry);
    }

    function _resolveActor(uint256 roundId) internal view returns (address) {
        if (playerStates[roundId][msg.sender].lastMoveTimestamp != 0) {
            return msg.sender;
        }
        SessionAuth memory auth = roundSessionKeys[roundId][msg.sender];
        if (auth.player != address(0) && block.timestamp <= auth.expiry) {
            return auth.player;
        }
        return msg.sender;
    }

    /**
     * @notice Memulai ronde pertandingan secara manual oleh host, atau oleh peserta terdaftar setelah MATCHMAKING_TIMEOUT.
     */
    function startRound(uint256 roundId) external override {
        require(roundStatuses[roundId] == RoundStatus.MATCHMAKING, "Not in matchmaking");
        require(roundPlayers[roundId].length >= 2, "Need at least 2 players");
        if (msg.sender != roundCreators[roundId]) {
            require(
                block.timestamp >= uint256(roundCreatedAt[roundId]) + MATCHMAKING_TIMEOUT,
                "Only creator before timeout"
            );
            require(playerStates[roundId][msg.sender].lastMoveTimestamp != 0, "Not a participant");
        }
        _startRound(roundId);
    }

    /**
     * @notice Membatalkan ronde yang masih di MATCHMAKING dan mengkreditkan refund penuh ke seluruh pemain.
     */
    function cancelRound(uint256 roundId) external override nonReentrant {
        require(roundStatuses[roundId] == RoundStatus.MATCHMAKING, "Not in matchmaking");
        bool isCreator = msg.sender == roundCreators[roundId];
        bool isTimedOut = block.timestamp >= uint256(roundCreatedAt[roundId]) + MATCHMAKING_TIMEOUT;
        bool isParticipant = playerStates[roundId][msg.sender].lastMoveTimestamp != 0;
        bool isSponsor = VAULT_MODULE.sponsorDeposits(roundId, msg.sender) > 0;
        require(
            isCreator || (isTimedOut && (isParticipant || isSponsor || roundPlayers[roundId].length < 2)),
            "Not authorized to cancel"
        );

        roundStatuses[roundId] = RoundStatus.CANCELLED;
        activePlayersCount[roundId] = 0;

        uint256 entryFee = roundConfigs[roundId].entryFee;
        address[] memory players = roundPlayers[roundId];

        for (uint256 i = 0; i < players.length; i++) {
            playerStates[roundId][players[i]].isAlive = false;
        }

        VAULT_MODULE.markCancelled(roundId);
        if (entryFee > 0) {
            for (uint256 i = 0; i < players.length; i++) {
                VAULT_MODULE.creditRefund(roundId, players[i], entryFee);
            }
        }

        emit RoundCancelled(roundId, msg.sender);
    }

    function _startRound(uint256 roundId) internal {
        roundStatuses[roundId] = RoundStatus.ACTIVE;
        // [S-2] Tunda finalisasi seed hingga blok masa depan (block.number + 1) tersegel oleh konsensus,
        // menutup vektor same-tx smart-contract seed grinding & same-block proposer reordering.
        roundSeedBlocks[roundId] = block.number + 1;
        roundSeedSalts[roundId] = keccak256(
            abi.encodePacked(block.prevrandao, block.timestamp, roundId, roundPlayers[roundId].length, msg.sender)
        );
        roundStartTimes[roundId] = uint32(block.timestamp);

        // Update lastMoveTimestamp untuk seluruh pemain terdaftar
        address[] memory players = roundPlayers[roundId];
        for (uint256 i = 0; i < players.length; i++) {
            playerStates[roundId][players[i]].lastMoveTimestamp = uint32(block.timestamp);
        }

        emit RoundStarted(roundId, bytes32(0), uint32(block.timestamp));
    }

    /**
     * @dev Menurunkan seed ronde dari blockhash masa depan (seedBlock) + salt terikat ronde.
     *      Mengembalikan bytes32(0) jika block.number <= roundSeedBlocks[roundId] sehingga
     *      kontrak penyerang tidak dapat membaca atau melakukan revert berdasarkan seed di blok yang sama.
     */
    function _deriveRoundSeed(uint256 roundId) internal view returns (bytes32) {
        bytes32 sealedSeed = roundSeeds[roundId];
        if (sealedSeed != bytes32(0)) {
            return sealedSeed;
        }
        uint256 seedBlock = roundSeedBlocks[roundId];
        if (seedBlock == 0 || block.number <= seedBlock) {
            return bytes32(0);
        }
        bytes32 bhash = blockhash(seedBlock);
        if (bhash == bytes32(0)) {
            // Fallback bila >256 blok berlalu sebelum langkah pertama agar ronde tidak pernah deadlock
            bhash = blockhash(block.number - 1);
            if (bhash == bytes32(0)) {
                bhash = bytes32(block.prevrandao);
            }
        }
        bytes32 derived = keccak256(abi.encodePacked(bhash, roundSeedSalts[roundId]));
        return derived == bytes32(0) ? bytes32(uint256(1)) : derived;
    }

    function _sealRoundSeed(uint256 roundId) internal returns (bytes32 seed) {
        seed = roundSeeds[roundId];
        if (seed != bytes32(0)) {
            return seed;
        }
        seed = _deriveRoundSeed(roundId);
        require(seed != bytes32(0), "Seed not ready");
        roundSeeds[roundId] = seed;
        emit RoundSeedSealed(roundId, seed);
    }

    /**
     * @dev Menghitung bitmask 3-bit slot tangan yang terkena kutukan Toxic Hand (SQR_3X3) secara deterministik.
     *      Dipakai identik oleh makeMove() dan getHandPieces() agar tampilan UI & eksekusi on-chain 1:1.
     */
    function _computeEffectiveToxicMask(
        uint8 usedMask,
        uint8 storedToxicMask,
        uint8 pendingToxicCharges
    ) internal pure returns (uint8 mask) {
        mask = storedToxicMask & (~usedMask & 0x07);
        uint8 remaining = pendingToxicCharges;
        for (uint8 i = 0; i < 3 && remaining > 0; i++) {
            uint8 slotBit = uint8(uint256(1) << i);
            if ((usedMask & slotBit) == 0 && (mask & slotBit) == 0) {
                mask |= slotBit;
                remaining--;
            }
        }
    }

    /**
     * @dev Menghitung dan menghapus baris & kolom 8x8 yang penuh secara simultan.
     */
    function _applyLineClears(uint64 boardVal) internal pure returns (uint64 clearedBoard, uint8 linesCleared) {
        uint64 clearMask = 0;
        for (uint8 r = 0; r < 8; r++) {
            uint64 rMask = ROW_MASK << (r * 8);
            if ((boardVal & rMask) == rMask) {
                clearMask |= rMask;
                linesCleared++;
            }
        }
        for (uint8 c = 0; c < 8; c++) {
            uint64 cMask = COL_MASK << c;
            if ((boardVal & cMask) == cMask) {
                clearMask |= cMask;
                linesCleared++;
            }
        }
        clearedBoard = boardVal & ~clearMask;
    }

    function _applyScoringAndMana(
        uint256 roundId,
        address actor,
        PlayerState storage state,
        uint8 linesCleared,
        bool incomingFrost
    ) internal {
        // Frost Lock membekukan comboStreak sebelum perhitungan kombo & memangkas 50% mana langkah ini
        if (incomingFrost) {
            state.comboStreak = 0;
        }

        if (linesCleared > 0) {
            if (state.comboStreak < MAX_COMBO_STREAK) {
                state.comboStreak += 1;
            }
            uint32 baseMana = linesCleared == 1 ? 10 : (linesCleared == 2 ? 25 : (linesCleared == 3 ? 50 : 80));
            uint32 earnedMana = (baseMana * (10 + (uint32(state.comboStreak) * 5))) / 10;
            if (incomingFrost) {
                earnedMana = earnedMana / 2;
            }
            state.mana += earnedMana;
            state.score += uint32(linesCleared) * 10 * uint32(state.comboStreak);
            emit ComboScored(roundId, actor, state.comboStreak, earnedMana);
        } else {
            state.comboStreak = 0;
            state.score += 5;
        }
    }

    function _executeMoveBody(
        uint256 roundId,
        address actor,
        uint8 pieceSlot,
        uint8 x,
        uint8 y
    ) internal {
        _sealRoundSeed(roundId);
        PlayerState storage state = playerStates[roundId][actor];
        uint64 boardWithSabotage;
        uint8 effectiveToxicMask;
        bool incomingFrost;
        {
            (uint64 incomingSabotage, uint8 incomingToxic, bool frostActive) = COMBAT_MODULE.consumeFullInbox(
                roundId,
                actor
            );
            boardWithSabotage = state.board | incomingSabotage;
            effectiveToxicMask = _computeEffectiveToxicMask(
                state.usedPiecesMask,
                playerToxicSlotMask[roundId][actor],
                incomingToxic
            );
            incomingFrost = frostActive;
        }

        uint64 pieceMask = MonadianPieces.getMaskAt(
            ((effectiveToxicMask >> pieceSlot) & 1) != 0
                ? MonadianPieces.SQR_3X3
                : MonadianPieces.getDeterministicPiece(roundSeeds[roundId], actor, state.handCycle, pieceSlot),
            x,
            y
        );
        require((boardWithSabotage & pieceMask) == 0, "Move Invalid: Collision Detected");
        (uint64 currentBoard, uint8 linesCleared) = _applyLineClears(boardWithSabotage | pieceMask);

        _applyScoringAndMana(roundId, actor, state, linesCleared, incomingFrost);

        uint8 slotBit = uint8(uint256(1) << pieceSlot);
        state.usedPiecesMask |= slotBit;
        if (state.usedPiecesMask == 7) {
            state.usedPiecesMask = 0;
            state.handCycle += 1;
            playerToxicSlotMask[roundId][actor] = 0;
        } else {
            playerToxicSlotMask[roundId][actor] = effectiveToxicMask & ~slotBit;
        }

        state.board = currentBoard;
        state.lastMoveTimestamp = uint32(block.timestamp);

        emit PiecePlaced(roundId, actor, currentBoard, linesCleared);
    }

    /**
     * @notice Mengeksekusi penempatan balok secara bitwise di atas grid 8x8.
     * @dev Dapat dipanggil oleh pemain langsung atau session key terotorisasi untuk ronde ini.
     */
    function makeMove(
        uint256 roundId,
        uint8 pieceSlot,
        uint8 x,
        uint8 y
    ) external override nonReentrant {
        require(roundStatuses[roundId] == RoundStatus.ACTIVE, "Round not active");
        require(
            block.timestamp <= uint256(roundStartTimes[roundId]) + roundConfigs[roundId].durationSeconds,
            "Round duration expired"
        );

        address actor = _resolveActor(roundId);
        PlayerState storage state = playerStates[roundId][actor];
        require(state.isAlive, "Player eliminated");
        require(pieceSlot < 3, "Invalid pieceSlot");
        require(((state.usedPiecesMask >> pieceSlot) & 1) == 0, "Piece slot already used");

        _executeMoveBody(roundId, actor, pieceSlot, x, y);
    }

    /**
     * @notice Menembakkan Glitch Stone (30 Mana) ke pemain lawan (kompatibilitas mundur).
     */
    function fireSabotage(
        uint256 roundId,
        address target,
        uint8 targetBitPosition
    ) external override nonReentrant {
        _executeWeapon(roundId, target, AttackType.GLITCH_STONE, targetBitPosition);
    }

    /**
     * @notice Menembakkan senjata Multi-Weapon ke pemain lawan:
     *         - GLITCH_STONE (30 Mana): 1 batu pada targetBitPosition.
     *         - TOXIC_HAND   (60 Mana): mengutuk 1 slot tangan kosong lawan menjadi Square 3x3 (SQR_3X3).
     *         - FROST_LOCK  (100 Mana): menanam klaster 3 batu Frost + reset combo & pangkas 50% mana giliran berikutnya.
     */
    function fireWeapon(
        uint256 roundId,
        address target,
        AttackType weapon,
        uint8 targetBitPosition
    ) external override nonReentrant {
        _executeWeapon(roundId, target, weapon, targetBitPosition);
    }

    function _executeWeapon(
        uint256 roundId,
        address target,
        AttackType weapon,
        uint8 targetBitPosition
    ) internal {
        require(roundStatuses[roundId] == RoundStatus.ACTIVE, "Round not active");
        require(roundConfigs[roundId].weaponsEnabled, "Weapons disabled in Zen mode");
        require(
            block.timestamp <= uint256(roundStartTimes[roundId]) + roundConfigs[roundId].durationSeconds,
            "Round duration expired"
        );

        uint32 manaCost = weapon == AttackType.GLITCH_STONE
            ? GLITCH_STONE_COST
            : (weapon == AttackType.TOXIC_HAND ? TOXIC_HAND_COST : FROST_LOCK_COST);

        address actor = _resolveActor(roundId);
        PlayerState storage attackerState = playerStates[roundId][actor];
        require(attackerState.isAlive, "Attacker eliminated");
        require(attackerState.mana >= manaCost, "Insufficient mana");
        require(target != actor, "Cannot attack self");

        PlayerState storage targetState = playerStates[roundId][target];
        require(targetState.isAlive, "Target already eliminated");

        attackerState.mana -= manaCost;

        COMBAT_MODULE.fireWeapon(
            roundId,
            actor,
            target,
            weapon,
            targetBitPosition
        );
    }

    /**
     * @notice Mengeliminasi pemain yang AFK melebihi batas waktu giliran (AFK_TIMEOUT = 8 detik).
     */
    function claimTimeout(uint256 roundId, address target) external override nonReentrant {
        require(roundStatuses[roundId] == RoundStatus.ACTIVE, "Round not active");
        require(
            block.timestamp <= uint256(roundStartTimes[roundId]) + roundConfigs[roundId].durationSeconds,
            "Round duration expired"
        );
        PlayerState storage targetState = playerStates[roundId][target];
        require(targetState.isAlive, "Target already eliminated");
        require(block.timestamp > uint256(targetState.lastMoveTimestamp) + AFK_TIMEOUT, "Target not timed out");

        _eliminatePlayer(roundId, target);
    }

    function _outranks(PlayerState storage cand, PlayerState storage inc) internal view returns (bool) {
        if (cand.score != inc.score) return cand.score > inc.score;
        if (cand.mana != inc.mana) return cand.mana > inc.mana;
        if (cand.comboStreak != inc.comboStreak) return cand.comboStreak > inc.comboStreak;
        return cand.lastMoveTimestamp > inc.lastMoveTimestamp;
    }

    /**
     * @notice Menyelesaikan ronde berdasarkan skor tertinggi ketika durationSeconds berakhir.
     */
    function endRoundByTimer(uint256 roundId) external override nonReentrant {
        require(roundStatuses[roundId] == RoundStatus.ACTIVE, "Round not active");
        require(
            block.timestamp > uint256(roundStartTimes[roundId]) + roundConfigs[roundId].durationSeconds,
            "Round still in progress"
        );

        address[] memory players = roundPlayers[roundId];
        address top1 = address(0);
        address top2 = address(0);
        address top3 = address(0);

        for (uint256 i = 0; i < players.length; i++) {
            address p = players[i];
            PlayerState storage st = playerStates[roundId][p];
            if (!st.isAlive) continue;

            if (top1 == address(0) || _outranks(st, playerStates[roundId][top1])) {
                top3 = top2;
                top2 = top1;
                top1 = p;
            } else if (top2 == address(0) || _outranks(st, playerStates[roundId][top2])) {
                top3 = top2;
                top2 = p;
            } else if (top3 == address(0) || _outranks(st, playerStates[roundId][top3])) {
                top3 = p;
            }
        }

        require(top1 != address(0), "No alive players");

        if (runnersUp[roundId] == address(0) && top2 != address(0)) {
            runnersUp[roundId] = top2;
            playerStates[roundId][top2].finishRank = 2;
        }
        if (thirdPlaces[roundId] == address(0) && top3 != address(0)) {
            thirdPlaces[roundId] = top3;
            playerStates[roundId][top3].finishRank = 3;
        }

        for (uint256 i = 0; i < players.length; i++) {
            address p = players[i];
            if (p != top1 && playerStates[roundId][p].isAlive) {
                playerStates[roundId][p].isAlive = false;
                if (playerStates[roundId][p].finishRank == 0) {
                    playerStates[roundId][p].finishRank = 4;
                }
            }
        }

        activePlayersCount[roundId] = 1;
        _finalizeWinner(roundId, top1);
    }

    /**
     * @notice Logika internal eliminasi pemain dan pemutusan pemenang.
     */
    function _eliminatePlayer(uint256 roundId, address player) internal {
        PlayerState storage state = playerStates[roundId][player];
        state.isAlive = false;

        uint256 rank = activePlayersCount[roundId];
        // casting to 'uint8' is safe because maxPlayers <= 32
        // forge-lint: disable-next-line(unsafe-typecast)
        state.finishRank = uint8(rank);
        activePlayersCount[roundId] = rank - 1;

        if (rank == 3) {
            thirdPlaces[roundId] = player;
        } else if (rank == 2) {
            runnersUp[roundId] = player;
        }

        // forge-lint: disable-next-line(unsafe-typecast)
        emit PlayerEliminated(roundId, player, uint8(rank));

        // Jika tersisa 1 pemain hidup -> JUARA DITEMUKAN!
        if (activePlayersCount[roundId] == 1) {
            address champion = address(0);
            address[] memory players = roundPlayers[roundId];
            for (uint256 i = 0; i < players.length; i++) {
                if (playerStates[roundId][players[i]].isAlive) {
                    champion = players[i];
                    break;
                }
            }
            _finalizeWinner(roundId, champion);
        }
    }

    function _finalizeWinner(uint256 roundId, address champion) internal {
        require(champion != address(0), "Champion not found");
        roundStatuses[roundId] = RoundStatus.COMPLETED;
        playerStates[roundId][champion].finishRank = 1;
        champions[roundId] = champion;

        emit RoundEnded(roundId, champion);

        // Settle pot hadiah secara Pull-Over-Push via MonadianVault
        if (roundConfigs[roundId].winnerTakesAll) {
            VAULT_MODULE.settleWinnerTakesAll(roundId, champion);
        } else {
            VAULT_MODULE.settleRound(
                roundId,
                champion,
                runnersUp[roundId],
                thirdPlaces[roundId]
            );
        }
    }

    // --- VIEW FUNCTIONS ---

    function isRoundOpenForBounty(uint256 roundId) external view returns (bool) {
        RoundStatus s = roundStatuses[roundId];
        if (s == RoundStatus.MATCHMAKING) {
            return block.timestamp < uint256(roundCreatedAt[roundId]) + MATCHMAKING_TIMEOUT;
        }
        if (s == RoundStatus.ACTIVE) {
            return block.timestamp <= uint256(roundStartTimes[roundId]) + roundConfigs[roundId].durationSeconds;
        }
        return false;
    }

    function getEffectiveSeed(uint256 roundId) external view override returns (bytes32) {
        return _deriveRoundSeed(roundId);
    }

    function getPlayerState(uint256 roundId, address player)
        external
        view
        override
        returns (PlayerState memory)
    {
        return playerStates[roundId][player];
    }

    function getHandPieces(uint256 roundId, address player)
        external
        view
        override
        returns (uint8[3] memory pieces, bool[3] memory used)
    {
        bytes32 seed = _deriveRoundSeed(roundId);
        require(seed != bytes32(0), "Seed not ready");
        PlayerState memory state = playerStates[roundId][player];
        uint8 pendingToxic = COMBAT_MODULE.getPendingToxicCharges(roundId, player);
        uint8 effectiveToxicMask = _computeEffectiveToxicMask(
            state.usedPiecesMask,
            playerToxicSlotMask[roundId][player],
            pendingToxic
        );

        for (uint8 i = 0; i < 3; i++) {
            pieces[i] = ((effectiveToxicMask >> i) & 1) != 0
                ? MonadianPieces.SQR_3X3
                : MonadianPieces.getDeterministicPiece(seed, player, state.handCycle, i);
            used[i] = ((state.usedPiecesMask >> i) & 1) != 0;
        }
    }

    function getRoundPlayers(uint256 roundId) external view returns (address[] memory) {
        return roundPlayers[roundId];
    }
}
