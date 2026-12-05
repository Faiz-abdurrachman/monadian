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

function applyClears(board) {
  let clearMask = 0n;
  let clears = 0;
  for (let r = 0; r < 8; r++) {
    const rMask = ROW_MASK << BigInt(r * 8);
    if ((board & rMask) === rMask) {
      clearMask |= rMask;
      clears++;
    }
  }
  for (let c = 0; c < 8; c++) {
    const cMask = COL_MASK << BigInt(c);
    if ((board & cMask) === cMask) {
      clearMask |= cMask;
      clears++;
    }
  }
  return { clearedBoard: board & ~clearMask, clears };
}

function evalBoardState(board, totalClears) {
  let occupied = 0;
  let transitions = 0;
  let nearFullBonus = 0;
  for (let r = 0; r < 8; r++) {
    const row = Number((board >> BigInt(r * 8)) & ROW_MASK);
    const bits = popcount8(BigInt(row));
    occupied += bits;
    if (bits >= 6) nearFullBonus += bits * 30;
    let prev = 1;
    for (let c = 0; c < 8; c++) {
      const cur = (row >> c) & 1;
      if (cur !== prev) transitions++;
      prev = cur;
    }
    if (prev === 0) transitions++;
  }
  for (let c = 0; c < 8; c++) {
    let bits = 0;
    let prev = 1;
    for (let r = 0; r < 8; r++) {
      const cur = Number((board >> BigInt(r * 8 + c)) & 1n);
      bits += cur;
      if (cur !== prev) transitions++;
      prev = cur;
    }
    if (prev === 0) transitions++;
    if (bits >= 6) nearFullBonus += bits * 30;
  }
  // Reward open 3x3 pockets so SQR_3X3 and large L/T pieces never choke the board
  let open3x3 = 0;
  const sqr3 = PIECES[10].base;
  for (let y = 0; y <= 5; y++) {
    for (let x = 0; x <= 5; x++) {
      if ((board & (sqr3 << BigInt(y * 8 + x))) === 0n) open3x3++;
    }
  }
  return totalClears * 5000 + open3x3 * 220 + nearFullBonus - occupied * 55 - transitions * 32;
}

function topMovesForPiece(board, pieceId, limit) {
  const p = PIECES[pieceId];
  const cands = [];
  for (let y = 0; y <= 8 - p.h; y++) {
    for (let x = 0; x <= 8 - p.w; x++) {
      const mask = getMaskAt(pieceId, x, y);
      if ((board & mask) !== 0n) continue;
      const { clearedBoard, clears } = applyClears(board | mask);
      cands.push({ x, y, mask, clearedBoard, clears, quick: evalBoardState(clearedBoard, clears) });
    }
  }
  cands.sort((a, b) => b.quick - a.quick);
  return cands.slice(0, limit);
}

function findBestMove(effectiveBoard, hand) {
  const remaining = [];
  for (let slot = 0; slot < 3; slot++) {
    if (!hand.used[slot]) remaining.push(slot);
  }
  if (remaining.length === 0) return null;

  let bestMove = null;
  let bestScore = -1e12;

  function search(board, slotsLeft, accClears, firstMove) {
    if (slotsLeft.length === 0) {
      const sc = evalBoardState(board, accClears) + 100000; // huge survival bonus for finishing full hand
      if (sc > bestScore) {
        bestScore = sc;
        bestMove = firstMove;
      }
      return;
    }
    const beamWidth = slotsLeft.length === 3 ? 6 : slotsLeft.length === 2 ? 6 : 8;
    let expandedAny = false;
    for (let i = 0; i < slotsLeft.length; i++) {
      const slot = slotsLeft[i];
      const nextSlots = slotsLeft.filter((_, idx) => idx !== i);
      const cands = topMovesForPiece(board, hand.pieces[slot], beamWidth);
      for (const c of cands) {
        expandedAny = true;
        const fm = firstMove || { slot, x: c.x, y: c.y, mask: c.mask };
        search(c.clearedBoard, nextSlots, accClears + c.clears, fm);
      }
    }
    // Partial survival fallback if remaining pieces cannot all fit
    if (!expandedAny && firstMove) {
      const sc = evalBoardState(board, accClears) - slotsLeft.length * 25000;
      if (sc > bestScore) {
        bestScore = sc;
        bestMove = firstMove;
      }
    }
  }

  search(effectiveBoard, remaining, 0, null);
  return bestMove;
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
  for (let step = 0; step < 100; step++) {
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
  throw new Error(`${label} failed to earn ${targetMana} mana within 100 moves`);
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

function getInboxStatus(player) {
  const out = castCall(
    combatAddr,
    'getInboxStatus(uint256,address)(uint64,uint8,bool)',
    roundIdStr,
    player
  );
  const lines = out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return {
    stones: BigInt(lines[0].split(' ')[0]),
    toxicCharges: Number(lines[1].split(' ')[0]),
    frostActive: lines[2].split(' ')[0] === 'true',
  };
}

function popcount64(v) {
  let c = 0;
  let b = v;
  while (b > 0n) {
    c += Number(b & 1n);
    b >>= 1n;
  }
  return c;
}

// Run full bidirectional 1v1 Multi-Weapon combat sequence!
// Farm enough mana cleanly for all 3 weapons: P1 >= 90 (Glitch 30 + Toxic 60), P2 >= 130 (Glitch 30 + Frost 100)
playUntilMana('P1', p1Addr, sk1Addr, 90);
playUntilMana('P2', p2Addr, sk2Addr, 130);

// 1. Bidirectional GLITCH_STONE (30 Mana) + Collision Revert + Permanent Baking
executeSabotageAndVerifyImpact('P1', p1Addr, sk1Addr, 'P2', p2Addr, sk2Addr);
executeSabotageAndVerifyImpact('P2', p2Addr, sk2Addr, 'P1', p1Addr, sk1Addr);

// 2. Multi-Weapon #2: P1 fires TOXIC_HAND (60 Mana) -> P2's lowest unused slot becomes SQR_3X3 (10)
const p1ManaBeforeToxic = getPlayerState(p1Addr).mana;
castSend(sk1Addr, gameAddr, 'fireWeapon(uint256,address,uint8,uint8)', roundIdStr, p2Addr, '1', '0');
assert(getPlayerState(p1Addr).mana === p1ManaBeforeToxic - 60, 'P1 mana must drop by 60 on TOXIC_HAND');
const p2StatusAfterToxic = getInboxStatus(p2Addr);
assert(p2StatusAfterToxic.toxicCharges >= 1, 'P2 must have pending Toxic Hand charge');
const p2HandAfterToxic = getHandPieces(p2Addr);
const firstUnusedP2 = p2HandAfterToxic.used.findIndex((u) => !u);
assert(
  firstUnusedP2 !== -1 && p2HandAfterToxic.pieces[firstUnusedP2] === 10,
  'P2 lowest unused slot must be cursed to SQR_3X3 (ID 10)!'
);
console.log(
  `  [OK] P1 -> P2: fireWeapon(TOXIC_HAND) | mana ${p1ManaBeforeToxic}->${p1ManaBeforeToxic - 60} | P2 slot #${firstUnusedP2} cursed to SQR_3X3!`
);

// 3. Multi-Weapon #3: P2 fires FROST_LOCK (100 Mana) -> 3 Frost Stones + frostActive!
const p2ManaBeforeFrost = getPlayerState(p2Addr).mana;
castSend(sk2Addr, gameAddr, 'fireWeapon(uint256,address,uint8,uint8)', roundIdStr, p1Addr, '2', '27');
assert(getPlayerState(p2Addr).mana === p2ManaBeforeFrost - 100, 'P2 mana must drop by 100 on FROST_LOCK');
const p1StatusAfterFrost = getInboxStatus(p1Addr);
assert(p1StatusAfterFrost.frostActive === true, 'P1 must have frostActive=true');
assert(popcount64(p1StatusAfterFrost.stones) >= 3, 'P1 inbox must contain 3-tile Frost cluster');
console.log(
  `  [OK] P2 -> P1: fireWeapon(FROST_LOCK) | mana ${p2ManaBeforeFrost}->${p2ManaBeforeFrost - 100} | P1 frostActive=true, stones=${popcount64(p1StatusAfterFrost.stones)}!`
);

console.log('  [OK] Full 1v1 Multi-Weapon crossfire (Glitch + Toxic + Frost) verified on live Anvil EVM!');
