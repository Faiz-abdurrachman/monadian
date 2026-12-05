# Monadian Invariant Map

> Hardened v2 (`MonadianGame`, `MonadianVault`, `MonadianCombat`, `MonadianPieces`) | Monad Testnet (`10143`) | Solc `0.8.28` (`prague`, EIP-1153 `ReentrancyGuardTransient`)

---

## 1. Enforced Guards (Reference)

#### G-1
`require(msg.sender == gameContract, "Only game contract")` · `MonadianCombat.sol:33`, `MonadianVault.sol:41` · Restricts inbox writes, inbox consumption, entry deposits, round settlement, and refund credits exclusively to the immutably wired `MonadianGame` coordinator.

#### G-2
`require(msg.sender == DEPLOYER && gameContract == address(0) && _gameContract != address(0))` · `MonadianCombat.sol:41-43`, `MonadianVault.sol:49-51` · Prevents deployment front-running and locks the `gameContract` reference permanently after one-time wiring.

#### G-3
`require(block.timestamp <= uint256(roundStartTimes[roundId]) + roundConfigs[roundId].durationSeconds, "Round duration expired")` · `MonadianGame.sol:398-401, 446-449, 480-483` · Closes gameplay moves, weapons, and `claimTimeout` eliminations strictly once `durationSeconds` expires so post-timer settlement can only proceed through score-based `endRoundByTimer` (remediates Audit `C-1`).

#### G-4
`require(isCreator || (isTimedOut && (isParticipant || isSponsor || roundPlayers[roundId].length < 2)), "Not authorized to cancel")` · `MonadianGame.sol:220-223` · Prevents unauthorized early lobby griefing while guaranteeing participants and external bounty sponsors can cancel stalled lobbies after `MATCHMAKING_TIMEOUT` to recover 100% of funds (remediates Audit `H-1`).

#### G-5
`require(currentCharges < MAX_PENDING_TOXIC, "Target toxic inbox full")` · `MonadianCombat.sol:74` · Prevents silent 60-Mana loss when targeting a rival whose Toxic Hand inbox already holds the maximum 3 pending charges (remediates Audit `L-3`).

#### G-6
`require(expiry > block.timestamp && expiry <= block.timestamp + MAX_SESSION_TTL, "Invalid session expiry")` · `MonadianGame.sol:174-177` · Bounds ephemeral session key authority to at most 1 hour and rejects expired/zero bindings.

#### G-7
`require((boardWithSabotage & pieceMask) == 0, "Move Invalid: Collision Detected")` · `MonadianGame.sol:366` · Enforces 64-bit collision invariance after atomically merging pending `MonadianCombat` sabotage stones into the player's board.

#### G-8
`require(roundConfigs[roundId].weaponsEnabled, "Weapons disabled in Zen mode")` · `MonadianGame.sol:445` · Enforces Zen mode rules by rejecting all `fireSabotage` / `fireWeapon` calls when weapons are disabled.

---

## 2. Inferred Invariants (Single-Contract)

---

#### I-1

`Conservation` · On-chain: **Yes**

> `address(vault).balance >= totalActivePools + totalClaimable + communityTreasury` (exact equality without force-sent ETH).

**Derivation** — Δ-pair across `MonadianVault.sol`: `depositEntry:64-65` (`+msg.value` to `prizePools` & `totalActivePools`), `depositSponsorBounty:78-79` (`+msg.value`), `settleWinnerTakesAll:98-119` (`-totalPot` active → `+championShare` claimable + `+treasuryAmount` treasury + `burnedAmount` sent to `BURN_ADDRESS`), `settleRound:149-186` (`-totalPot` active → `+playerTotalShare` claimable + `+treasuryAmount` treasury + `burnedAmount` burned), `creditRefund:218-221` (`-amount` active ↔ `+amount` claimable), `claimPrize:233-236` (`-amount` claimable ↔ ETH out), `claimSponsorRefund:251-255` (`-amount` active ↔ ETH out), `withdrawTreasury:270-272` (`-amount` treasury ↔ ETH out).

**If violated** — Vault becomes insolvent and late winners, refundees, or treasury withdrawals revert with insufficient ETH.

---

#### I-2

`Conservation` · On-chain: **Yes**

> `championShare + runnerUpShare + thirdShare + burnedAmount + treasuryAmount == totalPot` to the exact wei on every settlement.

**Derivation** — Δ-pair: `MonadianVault.sol:107-110` (`feePool = totalPot - championShare`, `treasuryAmount = feePool - burnedAmount`) and `MonadianVault.sol:158-171` (`championShare = playerTotalShare - runnerUpShare - thirdShare`, `feePool = totalPot - playerTotalShare`, `treasuryAmount = feePool - burnedAmount`).

**If violated** — Dust wei leaks permanently inside `MonadianVault` or settlement over-credits claimable balances.

---

#### I-3

`StateMachine` · On-chain: **Yes**

> Round lifecycle transitions strictly monotonically: `IDLE (0) → MATCHMAKING (1) → ACTIVE (2) → COMPLETED (3)` or `MATCHMAKING (1) → CANCELLED (4)`; terminal states (`3`, `4`) are irreversible.

**Derivation** — edge: `createRound@73` (`0 → 1`), `_startRound@246` (`1 → 2`), `_finalizeWinner@597` (`2 → 3`), `cancelRound@225` (`1 → 4`); guarded by `roundStatuses[roundId] == RoundStatus.MATCHMAKING` (`100, 201, 215`) and `RoundStatus.ACTIVE` (`397, 444, 479, 502`).

**If violated** — Rounds could be re-started, double-settled, or cancelled after funds were already distributed.

---

#### I-4

`Bound` · On-chain: **Yes**

> `MonadianGame` never retains native MON balance across transactions (`address(game).balance == 0`).

**Derivation** — write-sites accepting value: `joinRound:83` / `joinRoundWithSession:90` → `_joinRound:137-139` forwards exact `msg.value` to `VAULT_MODULE.depositEntry{value: msg.value}(roundId)`; no `receive()` or `fallback()` payable function exists.

**If violated** — Player entry fees would be permanently trapped in `MonadianGame` (no rescue/withdraw method exists).

---

#### I-5

`Bound` · On-chain: **Yes**

> `playerStates[roundId][p].comboStreak <= MAX_COMBO_STREAK (25)` and `targetToxicCharges[roundId][p] <= MAX_PENDING_TOXIC (3)` at all times.

**Derivation** — guard-lift: `MonadianGame.sol:317-319` (`if (state.comboStreak < MAX_COMBO_STREAK) state.comboStreak += 1`) is the sole increment site of `comboStreak`; `MonadianCombat.sol:74-75` (`require(currentCharges < MAX_PENDING_TOXIC)`) is the sole increment site of `targetToxicCharges`.

**If violated** — Unbounded combo multipliers or unbounded pending toxic charges could distort Mana economics or overflow.

---

#### I-6

`Temporal` · On-chain: **Yes**

> Mutual exclusion between in-round actions (`makeMove`, `fireWeapon`, `claimTimeout`) and timer settlement (`endRoundByTimer`) around `roundStartTimes[roundId] + durationSeconds`.

**Derivation** — temporal: `block.timestamp <= start + duration` (`MonadianGame.sol:399, 447, 481`) vs `block.timestamp > start + duration` (`MonadianGame.sol:504`).

**If violated** — A trailing player could eliminate the score leader via `claimTimeout` after `makeMove` is locked (the exact `C-1` exploit fixed in v2).

---

#### I-7

`Bound` · On-chain: **Yes**

> Every `FROST_LOCK` cluster plants exactly 3 unique, orthogonally adjacent bits strictly inside the 8×8 grid (`[0, 63]`) with zero row-wrapping.

**Derivation** — guard-lift: `MonadianCombat.sol:64` (`require(targetBitPosition < 64)`) + `MonadianCombat.sol:80-89` (`x = pos & 7`, `bit1 = x < 7 ? pos + 1 : pos - 1`, `bit2 = rowBase < 56 ? pos + 8 : pos - 8`). Verified exhaustively by `testFuzz_MultiWeapon_FrostClusterNeverWrapsRow`.

**If violated** — Bit-shift overflow or cross-row stone wrapping would corrupt opponent boards.

---

## 3. Inferred Invariants (Cross-Contract)

---

#### X-1

On-chain: **Yes**

> `MonadianVault.depositSponsorBounty` only accepts funds for live, non-expired `MATCHMAKING` or `ACTIVE` rounds.

**Caller side** — `MonadianVault.sol:76` — calls `IMonadianRoundRegistry(gameContract).isRoundOpenForBounty(roundId)`.

**Callee side** — `MonadianGame.sol:614-623` — enforces `MATCHMAKING` with `block.timestamp < createdAt + MATCHMAKING_TIMEOUT` or `ACTIVE` with `block.timestamp <= startTime + durationSeconds` (remediates Audit `L-6`).

**If violated** — Sponsors could deposit MON into dead/expired rounds that can no longer be played cleanly.

---

#### X-2

On-chain: **Yes**

> Scoped Session Keys can execute ONLY `makeMove` and `fireSabotage`/`fireWeapon` on `MonadianGame` and can NEVER claim prizes, withdraw refunds, cancel rounds, or impersonate an eliminated player.

**Caller side** — `MonadianGame.sol:186-195` (`_resolveActor` returns `msg.sender` whenever `lastMoveTimestamp != 0`, and `_joinRound:109` deletes stale `roundSessionKeys[roundId][msg.sender]`).

**Callee side** — `MonadianVault.sol:229-240` (`claimPrize` keys solely on `claimable[msg.sender]`), `MonadianVault.sol:245-259` (`claimSponsorRefund` keys solely on `sponsorDeposits[roundId][msg.sender]`).

**If violated** — Compromising an ephemeral browser session key would enable fund theft from `MonadianVault`.

---

#### X-3

On-chain: **Yes**

> `MonadianGame.cancelRound` credits exact entry-fee refunds without exceeding `prizePools[roundId]`, leaving sponsor deposits 100% intact for `claimSponsorRefund`.

**Caller side** — `MonadianGame.sol:228-241` — iterates `roundPlayers[roundId]` (each deposited exact `entryFee` in `_joinRound:102,138`) and credits `entryFee` per player.

**Callee side** — `MonadianVault.sol:213-224` (`creditRefund` decrements `prizePools[roundId]` by `entryFee`) and `MonadianVault.sol:245-259` (`claimSponsorRefund` returns `sponsorDeposits[roundId][msg.sender]`).

**If violated** — Refund underflow or partial loss of player entry fees / sponsor bounties upon round cancellation.

---

#### X-4

On-chain: **No** *(Known Residual Design Tradeoff — Documented)*

> `roundSeeds[roundId]` is unbiased and unpredictable before the final player joins or `startRound` executes.

**Caller side** — `MonadianGame.sol:247-249` — derives `seed = keccak256(abi.encodePacked(block.prevrandao, block.timestamp, roundId, players.length))` synchronously inside `_startRound`.

**Callee side** — `MonadianPieces.sol:getDeterministicPiece` — derives every piece slot deterministically from `seed`.

**If violated** — A smart-contract final joiner can simulate their initial hand and revert if unfavorable (`M-1`; mitigated for mainnet via commit-reveal / VRF).

---

## 4. Economic Invariants

---

#### E-1

On-chain: **Yes**

> Zero-DoS Pull-Over-Push Solvency: no malicious reverting receiver contract can block settlement, podium payouts, refunds, or other players' withdrawals.

**Follows from** — `I-1` + `I-2` + `X-3`

**If violated** — A griefing smart-contract runner-up could permanently lock the entire round's prize pool.

---

#### E-2

On-chain: **Yes**

> Zero Permanent Fund Lock in Matchmaking: every deposited entry fee and sponsor bounty in a stalled `MATCHMAKING` lobby is unconditionally recoverable after `MATCHMAKING_TIMEOUT` (10 minutes).

**Follows from** — `G-4` + `I-3` + `X-1` + `X-3`

**If violated** — Disappearing hosts would permanently trap external sponsor bounties or player buy-ins inside `MonadianVault`.
