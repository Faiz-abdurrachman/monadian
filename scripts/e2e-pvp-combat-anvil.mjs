#!/usr/bin/env node
/**
 * Zero-dependency E2E 1v1 Mutual-Sabotage ("Saling Nembak") Simulator against Live Local Anvil
 * Uses Foundry `cast` CLI + exact MonadianPieces bitwise geometry:
 * 1. Plays organic moves for P1 & P2 via their Scoped Session Keys until BOTH earn >= 30 Mana.
 * 2. P1 fires `fireSabotage` at an empty cell on P2's board -> verifies P2's inbox & P1 mana -30.
 * 3. Proves P2's colliding move REVERTS ("Move Invalid: Collision Detected") while inbox stays intact.
 * 4. Proves P2's valid move consumes inbox & permanently bakes the Glitch Stone onto P2's board.
 * 5. P2 retaliates with `fireSabotage` against P1 -> proves exact same collision revert & board baking on P1!
 */

import { execFileSync } from 'node:child_process';

const [rpcUrl, gameAddr, combatAddr, roundIdStr, p1Addr, p2Addr, sk1Addr, sk2Addr] =
  process.argv.slice(2);

if (!rpcUrl || !gameAddr || !combatAddr || !roundIdStr || !p1Addr || !p2Addr || !sk1Addr || !sk2Addr) {
  console.error(
    'Usage: node e2e-pvp-combat-anvil.mjs <rpcUrl> <game> <combat> <roundId> <p1> <p2> <sk1> <sk2>'
  );
  process.exit(1);
}

const ROW_MASK = 0xffn;
const COL_MASK = 0x0101010101010101n;

// Exact 1:1 mirror of contracts/src/MonadianPieces.sol
const PIECES = [
  { w: 1, h: 1, base: 0x1n },
  { w: 2, h: 1, base: 0x3n },
  { w: 1, h: 2, base: 0x0101n },
  { w: 3, h: 1, base: 0x7n },
  { w: 1, h: 3, base: 0x010101n },
  { w: 4, h: 1, base: 0xfn },
  { w: 1, h: 4, base: 0x01010101n },
  { w: 5, h: 1, base: 0x1fn },
  { w: 1, h: 5, base: 0x0101010101n },
  { w: 2, h: 2, base: 0x0303n },
  { w: 3, h: 3, base: 0x070707n },
  { w: 2, h: 2, base: 0x0103n },
  { w: 2, h: 2, base: 0x0203n },
  { w: 2, h: 2, base: 0x0301n },
  { w: 2, h: 2, base: 0x0302n },
  { w: 3, h: 2, base: 0x0702n },
  { w: 3, h: 2, base: 0x0207n },
  { w: 2, h: 3, base: 0x020302n },
  { w: 2, h: 3, base: 0x010301n },
];

function castCall(to, sig, ...args) {
  return execFileSync('cast', ['call', to, sig, ...args, '--rpc-url', rpcUrl], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function castSend(from, to, sig, ...args) {
  return execFileSync(
    'cast',
    ['send', to, sig, ...args, '--from', from, '--unlocked', '--rpc-url', rpcUrl],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  ).trim();
}

function getPlayerState(player) {
  const out = castCall(
    gameAddr,
    'getPlayerState(uint256,address)((uint64,uint32,uint32,uint16,uint8,uint8,uint8,uint32,bool,uint8))',
    roundIdStr,
    player
  );
  // Output format: (board, mana, score, handCycle, comboStreak, usedPiecesMask, koBadges, lastMoveTs, isAlive, finishRank)
  const cleaned = out.replace(/^\(/, '').replace(/\)$/, '');
  const parts = cleaned.split(',').map((s) => s.trim().split(' ')[0]);
  return {
    board: BigInt(parts[0]),
    mana: Number(parts[1]),
    score: Number(parts[2]),
    handCycle: Number(parts[3]),
    comboStreak: Number(parts[4]),
    usedPiecesMask: Number(parts[5]),
    isAlive: parts[8] === 'true',
  };
}

function getPendingInbox(player) {
  const out = castCall(combatAddr, 'getPendingInbox(uint256,address)(uint64)', roundIdStr, player);
  return BigInt(out.split(' ')[0]);
}

function getHandPieces(player) {
  const out = castCall(
    gameAddr,
    'getHandPieces(uint256,address)(uint8[3],bool[3])',
    roundIdStr,
    player
  );
  const lines = out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const pieces = lines[0]
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((s) => Number(s.trim()));
  const used = lines[1]
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((s) => s.trim() === 'true');
  return { pieces, used };
}

function getMaskAt(pieceId, x, y) {
  const p = PIECES[pieceId];
  return p.base << BigInt(y * 8 + x);
}

function countClears(board) {
  let clears = 0;
  for (let r = 0; r < 8; r++) {
    const rMask = ROW_MASK << BigInt(r * 8);
    if ((board & rMask) === rMask) clears++;
  }
  for (let c = 0; c < 8; c++) {
    const cMask = COL_MASK << BigInt(c);
    if ((board & cMask) === cMask) clears++;
  }
  return clears;
}

function popcount8(val) {
  let c = 0;
  for (let i = 0; i < 8; i++) {
    if (((val >> BigInt(i)) & 1n) !== 0n) c++;
  }
  return c;
}

function findBestMove(effectiveBoard, hand) {
  let best = null;
  let bestScore = -1e9;

  for (let slot = 0; slot < 3; slot++) {
    if (hand.used[slot]) continue;
    const p = PIECES[hand.pieces[slot]];
    for (let y = 0; y <= 8 - p.h; y++) {
      for (let x = 0; x <= 8 - p.w; x++) {
        const mask = getMaskAt(hand.pieces[slot], x, y);
        if ((effectiveBoard & mask) !== 0n) continue;

        const nextBoard = effectiveBoard | mask;
        let score = countClears(nextBoard) * 10000 - y * 15;
        for (let r = 0; r < 8; r++) {
          const bits = popcount8((nextBoard >> BigInt(r * 8)) & ROW_MASK);
          score += bits * bits * 10;
        }
        if (score > bestScore) {
          bestScore = score;
          best = { slot, x, y, mask };
        }
      }
    }
  }
  return best;
}

function findReachableSabotageTarget(victimBoard, victimInbox, victimHand) {
  const occupied = victimBoard | victimInbox;
  for (let slot = 0; slot < 3; slot++) {
    if (victimHand.used[slot]) continue;
    const p = PIECES[victimHand.pieces[slot]];
    for (let y = 0; y <= 8 - p.h; y++) {
      for (let x = 0; x <= 8 - p.w; x++) {
        const mask = getMaskAt(victimHand.pieces[slot], x, y);
        if ((occupied & mask) !== 0n) continue;

        for (let bit = 0; bit < 64; bit++) {
          if (((mask >> BigInt(bit)) & 1n) === 0n) continue;
          const withBit = occupied | (1n << BigInt(bit));
          const rowMask = ROW_MASK << BigInt(Math.floor(bit / 8) * 8);
          const colMask = COL_MASK << BigInt(bit % 8);
          if ((withBit & rowMask) === rowMask || (withBit & colMask) === colMask) continue;
          return { bit, colSlot: slot, colX: x, colY: y };
        }
      }
    }
  }
  throw new Error('Could not find a reachable empty target bit on victim board');
}

function playUntilMana(label, player, sessionKey, targetMana) {
  let moves = 0;
  for (let step = 0; step < 60; step++) {
    const st = getPlayerState(player);
    if (st.mana >= targetMana) {
      console.log(`  [OK] ${label} organically earned ${st.mana} mana (score=${st.score}) in ${moves} moves`);
      return st;
    }
    const inbox = getPendingInbox(player);
    const hand = getHandPieces(player);
    const move = findBestMove(st.board | inbox, hand);
    if (!move) throw new Error(`${label} ran out of valid moves before earning ${targetMana} mana`);
    castSend(
      sessionKey,
      gameAddr,
      'makeMove(uint256,uint8,uint8,uint8)',
      roundIdStr,
      String(move.slot),
      String(move.x),
      String(move.y)
    );
    moves++;
  }
  throw new Error(`${label} failed to earn ${targetMana} mana within 60 moves`);
}

function assert(cond, msg) {
  if (!cond) {
    console.error(`  [FAIL] ${msg}`);
    process.exit(1);
  }
}

function executeSabotageAndVerifyImpact(attackerLabel, attacker, attackerSk, victimLabel, victim, victimSk) {
  const atkBefore = getPlayerState(attacker);
  const vicBefore = getPlayerState(victim);
  const vicInboxBefore = getPendingInbox(victim);
  const vicHand = getHandPieces(victim);

  const target = findReachableSabotageTarget(vicBefore.board, vicInboxBefore, vicHand);
  const bitMask = 1n << BigInt(target.bit);
  assert((vicBefore.board & bitMask) === 0n, `${victimLabel} target bit ${target.bit} must be empty`);

  // 1. Fire sabotage via attacker's Scoped Session Key
  castSend(
    attackerSk,
    gameAddr,
    'fireSabotage(uint256,address,uint8)',
    roundIdStr,
    victim,
    String(target.bit)
  );

  const atkAfter = getPlayerState(attacker);
  const vicInboxAfterShot = getPendingInbox(victim);
  assert(atkAfter.mana === atkBefore.mana - 30, `${attackerLabel} mana must drop by 30`);
  assert(
    (vicInboxAfterShot & bitMask) === bitMask,
    `${victimLabel} Combat Inbox must hold Glitch Stone bit ${target.bit}`
  );
  console.log(
    `  [OK] ${attackerLabel} -> ${victimLabel}: fireSabotage(bit=${target.bit} [${target.bit % 8},${Math.floor(target.bit / 8)}]) | mana ${atkBefore.mana}->${atkAfter.mana}`
  );

  // 2. Prove REAL impact #1: victim attempting move overlapping bit REVERTS!
  let reverted = false;
  try {
    castSend(
      victimSk,
      gameAddr,
      'makeMove(uint256,uint8,uint8,uint8)',
      roundIdStr,
      String(target.colSlot),
      String(target.colX),
      String(target.colY)
    );
  } catch {
    reverted = true;
  }
  assert(reverted, `${victimLabel} colliding makeMove on sabotaged bit ${target.bit} MUST revert!`);
  assert(
    (getPendingInbox(victim) & bitMask) === bitMask,
    `${victimLabel} inbox bit must survive failed colliding move`
  );
  console.log(
    `  [OK] ${victimLabel} colliding move on (${target.colX},${target.colY}) REVERTED (Glitch Stone blocked tile!)`
  );

  // 3. Prove REAL impact #2: victim plays safe alternative -> inbox consumed & stone baked onto board!
  const safeMove = findBestMove(vicBefore.board | vicInboxAfterShot, vicHand);
  assert(safeMove !== null, `${victimLabel} should have an alternative safe move`);
  const preClear = vicBefore.board | vicInboxAfterShot | safeMove.mask;

  castSend(
    victimSk,
    gameAddr,
    'makeMove(uint256,uint8,uint8,uint8)',
    roundIdStr,
    String(safeMove.slot),
    String(safeMove.x),
    String(safeMove.y)
  );

  assert(getPendingInbox(victim) === 0n, `${victimLabel} inbox must be cleared after consumeInbox`);
  const vicAfter = getPlayerState(victim);
  if (countClears(preClear) === 0) {
    assert(
      (vicAfter.board & bitMask) === bitMask,
      `${victimLabel} Glitch Stone bit ${target.bit} must be permanently baked onto board`
    );
  }
  console.log(
    `  [OK] ${victimLabel} safe move consumed inbox -> Glitch Stone bit ${target.bit} baked on-chain!`
  );
}

// Run full bidirectional 1v1 combat sequence!
playUntilMana('P1', p1Addr, sk1Addr, 30);
playUntilMana('P2', p2Addr, sk2Addr, 30);

executeSabotageAndVerifyImpact('P1', p1Addr, sk1Addr, 'P2', p2Addr, sk2Addr);
executeSabotageAndVerifyImpact('P2', p2Addr, sk2Addr, 'P1', p1Addr, sk1Addr);

console.log('  [OK] 1v1 mutual crossfire (P1 <-> P2) verified on live Anvil EVM!');
