// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

enum RoundStatus {
    IDLE,
    MATCHMAKING,
    ACTIVE,
    COMPLETED,
    CANCELLED
}

enum AttackType {
    GLITCH_STONE,
    TOXIC_HAND,
    FROST_LOCK
}

struct PlayerState {
    uint64 board;             // 64 bit mewakili grid 8x8 (0 = kosong, 1 = terisi/batu)
    uint32 mana;              // Akumulasi Mempool Mana yang siap dibelanjakan
    uint32 score;             // Skor poin eliminasi (uint32 mencegah overflow di ronde panjang)
    uint16 handCycle;         // Siklus paket 3 balok ke berapa (uint16 mencegah overflow > 255)
    uint8 comboStreak;        // Pengali kombo beruntun saat ini (dibatasi MAX_COMBO_STREAK)
    uint8 usedPiecesMask;     // Bitmask 3 bit (bit 0, 1, 2) untuk balok yang sudah terpasang di siklus ini
    uint8 koBadges;           // Jumlah pemain yang berhasil dieliminasi
    uint32 lastMoveTimestamp; // Penanda waktu langkah terakhir (untuk blitz timer)
    bool isAlive;             // Status hidup/mati pemain dalam ronde
    uint8 finishRank;         // Peringkat akhir eliminasi (1 = Juara 1)
}

struct SessionAuth {
    address player;           // Pemilik akun utama yang memberi otorisasi
    uint64 expiry;            // Batas waktu kadaluarsa session key (Unix timestamp)
}

struct AttackPayload {
    address attacker;
    address target;
    AttackType weapon;
    uint8 intensity;          // Jumlah batu atau durasi beku
    uint32 blockNumber;
}

struct RoundConfig {
    uint256 entryFee;         // Biaya tiket dalam wei (misal 0.1 MON)
    uint16 maxPlayers;        // Jumlah pemain (2 s.d. 32)
    uint16 durationSeconds;   // Durasi ronde (minimal 30 detik)
    bool weaponsEnabled;      // True jika mode tempur, False jika mode Zen
    bool winnerTakesAll;      // True jika 1 juara (95%), False jika Podium 3 juara
    address sponsorToken;     // Alamat token hadiah (address(0) untuk native MON)
}
