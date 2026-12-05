/**
 * Monadian Combat Engine — Asynchronous Combat Inbox & Bot AI Threat System
 * Mengimplementasikan pola 1:1 dari kontrak Solidity MonadianCombat.sol
 */

import { isBitSet } from './bitwise';

export type WeaponType = 'glitch' | 'toxic' | 'frost' | 'blossom';

export interface CombatAttack {
  id: string;
  senderId: string;
  senderName: string;
  targetId: string; // 'player' atau opponent.id
  type: WeaponType;
  timestamp: number;
}

export interface OpponentState {
  id: string;
  name: string;
  walletAddress?: string;
  board?: bigint;
  pendingInbox?: bigint;
  pendingToxicCharges?: number;
  pendingFrostActive?: boolean;
  boardFillPercent: number;
  isAlive: boolean;
  sabotaged: boolean;
  mana: number;
  score?: number;
  lastMoveTimestamp?: number; // Unix seconds dari on-chain PlayerState
  lastAttackTime: number;
}

const ROW_MASK_64 = 0xffn;
const COL_MASK_64 = 0x0101010101010101n;

function getFrostClusterMask(idx: number): bigint {
  const x = idx & 7;
  const rowBase = idx & 0x38;
  const bit1Pos = x < 7 ? idx + 1 : idx - 1;
  const bit2Pos = rowBase < 56 ? idx + 8 : idx - 8;
  return (1n << BigInt(idx)) | (1n << BigInt(bit1Pos)) | (1n << BigInt(bit2Pos));
}

function completesAnyLine(boardMask: bigint, touchedBits: bigint): boolean {
  for (let r = 0; r < 8; r++) {
    const rowMask = ROW_MASK_64 << BigInt(r * 8);
    if ((touchedBits & rowMask) !== 0n && (boardMask & rowMask) === rowMask) {
      return true;
    }
  }
  for (let c = 0; c < 8; c++) {
    const colMask = COL_MASK_64 << BigInt(c);
    if ((touchedBits & colMask) !== 0n && (boardMask & colMask) === colMask) {
      return true;
    }
  }
  return false;
}

/**
 * Memilih indeks petak (0 - 63) paling efektif untuk tembakan on-chain `fireSabotage` / `fireWeapon`:
 * 1. WAJIB petak kosong pada (rivalBoard | rivalPendingInbox) agar Mana tidak terbuang sia-sia.
 * 2. Untuk Frost Lock (`isFrostCluster = true`), memvalidasi seluruh klaster 3 petak L-shape (identik MonadianCombat.sol).
 * 3. Menghindari melengkapi baris/kolom 7/8 milik lawan (jangan membantu lawan clear garis gratis!).
 * 4. Memprioritaskan area tengah papan (baris 2-5, kolom 2-5) agar memaksimalkan gangguan ruang 3x3 & 2x2.
 */
export function pickSmartSabotageBit(
  rivalBoard: bigint,
  rivalPendingInbox: bigint = 0n,
  isFrostCluster: boolean = false
): number | null {
  const occupied = rivalBoard | rivalPendingInbox;
  const centerSafe: number[] = [];
  const outerSafe: number[] = [];
  const partialSafe: number[] = [];
  const fallbackEmpty: number[] = [];

  for (let idx = 0; idx < 64; idx++) {
    if (isBitSet(occupied, idx)) continue;
    fallbackEmpty.push(idx);

    const row = Math.floor(idx / 8);
    const col = idx % 8;
    const attackMask = isFrostCluster ? getFrostClusterMask(idx) : 1n << BigInt(idx);
    const newlyAdded = attackMask & ~occupied;
    const withStone = occupied | attackMask;

    // Hindari memberi lawan clear garis gratis (7/8 -> 8/8)
    if (completesAnyLine(withStone, newlyAdded)) {
      continue;
    }

    const isFullyEmptyCluster = (occupied & attackMask) === 0n;
    if (isFrostCluster && !isFullyEmptyCluster) {
      partialSafe.push(idx);
      continue;
    }

    if (row >= 2 && row <= 5 && col >= 2 && col <= 5) {
      centerSafe.push(idx);
    } else {
      outerSafe.push(idx);
    }
  }

  const pool =
    centerSafe.length > 0
      ? centerSafe
      : outerSafe.length > 0
      ? outerSafe
      : partialSafe.length > 0
      ? partialSafe
      : fallbackEmpty;
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Mencari indeks petak kosong (0 - 63) yang belum terisi balok maupun batu sabotase.
 * Memprioritaskan petak di paruh bawah papan (baris 4-7) agar lebih menantang bagi pemain.
 */
export function findRandomEmptyCell(board: bigint, sabotageMask: bigint): number | null {
  const combined = board | sabotageMask;
  const bottomEmpty: number[] = [];
  const topEmpty: number[] = [];

  for (let idx = 0; idx < 64; idx++) {
    if (!isBitSet(combined, idx)) {
      if (idx >= 32) {
        bottomEmpty.push(idx);
      } else {
        topEmpty.push(idx);
      }
    }
  }

  if (bottomEmpty.length > 0) {
    const choice = Math.floor(Math.random() * bottomEmpty.length);
    return bottomEmpty[choice];
  }

  if (topEmpty.length > 0) {
    const choice = Math.floor(Math.random() * topEmpty.length);
    return topEmpty[choice];
  }

  return null;
}

/**
 * Mengonsumsi antrean serangan masuk (Asynchronous Combat Inbox) milik pemain saat giliran berikutnya.
 * Memproses 1:1 sesuai MonadianCombat.sol:
 * 1. Glitch Stone: Menanam 1 batu pada petak kosong.
 * 2. Toxic Hand: Mengaktifkan status kutukan tangan (balok 3x3 raksasa).
 * 3. Frost Lock: Menanam klaster 3 batu Frost L-shape + membekukan comboStreak & memangkas 50% mana langkah berikutnya.
 */
export function consumePlayerInbox(
  pendingAttacks: CombatAttack[],
  currentBoard: bigint,
  currentSabotage: bigint
): {
  newBoard: bigint;
  newSabotageMask: bigint;
  hasToxicCurse: boolean;
  frostComboFreeze: boolean;
  timePenaltySeconds: number;
  consumed: CombatAttack[];
  addedStonesCount: number;
} {
  let newBoard = currentBoard;
  let newSabotageMask = currentSabotage;
  let hasToxicCurse = false;
  let frostComboFreeze = false;
  const timePenaltySeconds = 0;
  let addedStonesCount = 0;

  for (const attack of pendingAttacks) {
    if (attack.type === 'blossom' || attack.type === 'glitch') {
      const emptySlot = findRandomEmptyCell(newBoard, newSabotageMask);
      if (emptySlot !== null) {
        const bit = 1n << BigInt(emptySlot);
        newSabotageMask |= bit;
        newBoard |= bit;
        addedStonesCount++;
      }
    } else if (attack.type === 'toxic') {
      hasToxicCurse = true;
    } else if (attack.type === 'frost') {
      frostComboFreeze = true;
      const anchor = pickSmartSabotageBit(newBoard, newSabotageMask, true);
      if (anchor !== null) {
        const cluster = getFrostClusterMask(anchor);
        newSabotageMask |= cluster;
        newBoard |= cluster;
        addedStonesCount += 3;
      }
    }
  }

  return {
    newBoard,
    newSabotageMask,
    hasToxicCurse,
    frostComboFreeze,
    timePenaltySeconds,
    consumed: [...pendingAttacks],
    addedStonesCount,
  };
}

/**
 * Loop Evaluasi AI Bot Opponents
 * Dijalankan tiap detik dalam game loop untuk menentukan apakah bot mengumpulkan mana
 * dan melancarkan serangan ke pemain atau ke bot lainnya.
 */
export function evaluateBotCombat(
  opponents: OpponentState[],
  roundTimeLeft: number,
  onBotAttackPlayer: (attack: CombatAttack) => void,
  onBotAttackBot: (attack: CombatAttack) => void
): OpponentState[] {
  const now = Date.now();
  const aliveBots = opponents.filter((o) => o.isAlive);

  return opponents.map((bot) => {
    if (!bot.isAlive) return bot;

    // Tambah mana bot secara organik (2-6 mana per tick)
    const manaGain = Math.floor(Math.random() * 5) + 2;
    const currentMana = Math.min(100, (bot.mana || 0) + manaGain);

    // Minimal jeda 6 detik antar serangan per bot
    const timeSinceLastAttack = now - (bot.lastAttackTime || 0);
    if (timeSinceLastAttack < 6000) {
      return { ...bot, mana: currentMana };
    }

    // Tentukan apakah bot ingin menyerang saat mana cukup (30+)
    // Jika waktu tersisa < 20 detik (Endgame), intensitas serangan bot melonjak!
    const endgameMultiplier = roundTimeLeft < 20 ? 1.8 : 1.0;
    const shouldAttack = currentMana >= 30 && Math.random() < 0.16 * endgameMultiplier;

    if (shouldAttack) {
      // Pilih jenis senjata berdasarkan mana bot
      let weaponType: WeaponType = 'glitch';
      let manaCost = 30;

      if (currentMana >= 100 && Math.random() < 0.3) {
        weaponType = 'frost';
        manaCost = 100;
      } else if (currentMana >= 60 && Math.random() < 0.4) {
        weaponType = 'toxic';
        manaCost = 60;
      }

      // Tentukan target: 30% peluang menargetkan Player Utama, 70% menargetkan bot lain
      const targetsPlayer = Math.random() < 0.30;

      const attack: CombatAttack = {
        id: `atk-${now}-${Math.random().toString(36).substring(2, 6)}`,
        senderId: bot.id,
        senderName: bot.name,
        targetId: targetsPlayer ? 'player' : '',
        type: weaponType,
        timestamp: now,
      };

      if (targetsPlayer) {
        onBotAttackPlayer(attack);
      } else {
        // Pilih bot acak selain dirinya sendiri
        const otherBots = aliveBots.filter((b) => b.id !== bot.id);
        if (otherBots.length > 0) {
          const victim = otherBots[Math.floor(Math.random() * otherBots.length)];
          attack.targetId = victim.id;
          onBotAttackBot(attack);
        }
      }

      return {
        ...bot,
        mana: currentMana - manaCost,
        lastAttackTime: now,
      };
    }

    return { ...bot, mana: currentMana };
  });
}
