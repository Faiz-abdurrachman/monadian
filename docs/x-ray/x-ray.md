# X-Ray Report

> Monadian | 1,038 nSLOC | Hardened v2 (`security/full-audit-remediation-and-battleground-hardening`) | Foundry + Medusa + Slither | 06/12/26

---

## 1. Protocol Overview

**What it does:** Monadian is a 100% on-chain multiplayer 8×8 bitwise block-puzzle Battle Royale (2–32 players) on Monad featuring parallel-friendly asynchronous combat inboxes, scoped ephemeral session keys, and pull-over-push native MON prize escrow.

- **Users**: Players (EOA or Privy Google Embedded Wallets) competing in 1v1 VS or up to 32-player Battleground lobbies, ephemeral session keys signing zero-popup moves/weapons, and external Bounty Sponsors funding free-entry tournaments.
- **Core flow**: Host creates a round → players join (optionally binding a scoped session key in 1 tx) → players place deterministic 64-bit pieces & fire Glitch/Toxic/Frost sabotage into rival inboxes → round settles via last-player-standing or timer into Pull-Over-Push claimable MON.
- **Key mechanism**: `uint64` single-slot bitboard with zero-contention `MonadianCombat` asynchronous target inboxes (consumed lazily on the victim's next `makeMove`), paired with EIP-1153 `ReentrancyGuardTransient` for Monad Parallel EVM throughput.
- **Token model**: Native MON only (`sponsorToken == address(0)`); settlements distribute 95% to players (Winner-Takes-All 95%, 2P Podium 75%/20%, 3+P Podium 65%/20%/10%), burn 3% to `0x...dEaD`, and route 2% (+ integer rounding dust) to `communityTreasury`.
- **Admin model**: Immutable `DEPLOYER` performs one-time `setGameContract` wiring on `MonadianCombat` & `MonadianVault` and can call `withdrawTreasury`; zero upgradeability, zero pause switches, zero gameplay or prize-pool admin overrides.

For a visual overview of the protocol's architecture, see the [architecture diagram](architecture.svg).

### Contracts in Scope

| Subsystem | Key Contracts | nSLOC | Role |
|-----------|--------------|------:|------|
| Match & Bitwise Core | `MonadianGame`, `MonadianPieces`, `Structs` | 645 | Round lifecycle, session key auth, 64-bit board collision/clears, Mana/scoring, tie-breaking, settlement dispatch |
| Async Combat Inbox | `MonadianCombat` | 145 | Isolated per-target sabotage queues (`GLITCH_STONE`, `TOXIC_HAND`, `FROST_LOCK`) for Monad parallel execution |
| Prize Escrow Vault | `MonadianVault` | 248 | Entry/bounty custody, exact wei conservation splits, 3% burn, 2% treasury, Pull-Over-Push claims & full cancel refunds |

### Backwards-Compatibility Code

- `MonadianCombat:consumeInbox(uint256,address)` — retained legacy stone-only inbox consumer; active gameplay exclusively invokes `consumeFullInbox`.
- `MonadianGame:fireSabotage(uint256,address,uint8)` — thin alias forwarding to `_executeWeapon(..., AttackType.GLITCH_STONE, ...)`.
- `Structs:AttackPayload` & `PlayerState.koBadges` — reserved struct/field kept for ABI/storage layout continuity; currently unused in active gameplay.

### How It Fits Together

The core trick: every player's `makeMove` writes only to their own `PlayerState` slot while attacks write only to the victim's isolated `MonadianCombat` inbox slot, avoiding shared storage locks so Monad validators execute concurrent player transactions in parallel.

### Join & Scoped Session Binding
```text
Player ──▶ MonadianGame.joinRoundWithSession(roundId, sessionKey, expiry) [payable]
            ├─ delete roundSessionKeys[roundId][msg.sender]        (clears stale pre-join bindings)
            ├─ initialize playerStates[roundId][msg.sender]        (strict CEI before external call)
            ├─ _bindSessionKey(roundId, msg.sender, sessionKey)    (scoped ONLY to makeMove/fireWeapon)
            ├─ [if full] _startRound(roundId)                      (sets seed & startTime)
            └─ [if fee > 0] MonadianVault.depositEntry{value}()    (updates prizePools & totalActivePools)
```

### Parallel Move & Lazy Async Inbox Consumption
```text
SessionKey ──▶ MonadianGame.makeMove(roundId, pieceSlot, x, y)
                ├─ require(ACTIVE && block.timestamp <= start + duration)
                ├─ actor = _resolveActor(roundId)                  (eliminated players never fall through)
                ├─ MonadianCombat.consumeFullInbox(roundId, actor) (drains stones, toxicCharges, frostActive)
                ├─ MonadianPieces.getMaskAt(pieceOrSqr3x3, x, y)   (enforces 8x8 bounds + collision check)
                ├─ _applyLineClears & _applyScoringAndMana         (Frost resets combo & halves earned Mana)
                └─ update playerStates[roundId][actor] & playerToxicSlotMask
```

### Multi-Weapon Sabotage Dispatch
```text
SessionKey ──▶ MonadianGame.fireWeapon(roundId, target, weapon, bitPos)
                ├─ require(ACTIVE && weaponsEnabled && <= duration && mana >= cost)
                ├─ deduct attackerState.mana (30 / 60 / 100)       (CEI before combat module write)
                └─ MonadianCombat.fireWeapon(...)                  (writes ONLY target's inbox slot; reverts if toxic inbox == 3)
```

### Round Finalization & Pull-Over-Push Claim
```text
Caller ──▶ MonadianGame.claimTimeout(roundId, target) [<= duration]  OR  endRoundByTimer(roundId) [> duration]
            └─ _finalizeWinner(roundId, champion)
                └─ MonadianVault.settleWinnerTakesAll / settleRound
                    ├─ credit claimable[podium] (95% total, exact wei conservation)
                    ├─ send 3% burnedAmount ──▶ BURN_ADDRESS (0x...dEaD)
                    └─ retain 2% + dust in communityTreasury

Winner ──▶ MonadianVault.claimPrize()                              (only main wallet; session keys hold 0 claimable)
```

---

## 2. Threat & Trust Model

### Protocol Threat Profile

> Protocol classified as: **On-Chain Multiplayer Game / Escrow** with **Pull-Over-Push Vault & Ephemeral Session Key** characteristics

Contracts custody real native MON entry fees and sponsor bounties across adversarial 2–32 player lobbies while delegating gameplay execution to short-lived browser session keys on Monad's 300ms async-execution EVM.

### Actors & Adversary Model

| Actor | Trust Level | Capabilities |
|-------|-------------|-------------|
| `DEPLOYER` | Bounded (one-time wiring + treasury only) | Instant one-time `setGameContract` on `Combat`/`Vault` and instant `withdrawTreasury`; cannot touch active prize pools, claimable balances, or gameplay state. |
| `Round Creator` | Bounded (matchmaking only) | Can start a round with ≥2 players or cancel during `MATCHMAKING` before timeout; zero power once `ACTIVE`. |
| `Player` | Untrusted | Joins with entry fee, binds/revokes session keys, claims prizes/refunds, triggers `claimTimeout` / `endRoundByTimer`. |
| `Session Key` | Bounded (per-round, ≤1h TTL) | Authorized solely for `makeMove` and `fireSabotage`/`fireWeapon` on its bound `roundId`; cannot access `MonadianVault`. |
| `Bounty Sponsor` | Untrusted | Deposits native MON into open rounds and cancels stalled lobbies after `MATCHMAKING_TIMEOUT` to claim 100% sponsor refund. |

**Adversary Ranking**:

1. **Opportunistic Rival Player** — Competes directly for the escrowed MON pot and has immediate financial incentive to abuse timeout boundaries, tie-breakers, or griefing contracts.
2. **MEV / Contract-Wrapper Joiner** — Can observe mempool joins on 300ms blocks to front-run session key registration or conditionally revert on unfavorable deterministic seeds.
3. **Compromised Client / Session Key** — An XSS or local-session leak exposes the ephemeral gameplay key, threatening active-round sabotage or gas drain (bounded to 0.25 MON session balance).
4. **Disappearing Host / Stalled Lobby** — An abandoned `MATCHMAKING` lobby threatens to strand participant buy-ins or external sponsor bounties if timeout escape hatches are incomplete.

See [entry-points.md](entry-points.md) for the full 26-function permissionless & restricted entry point map.

### Trust Boundaries

- **Game ↔ Vault / Combat Wiring** — Protected by immutable `DEPLOYER` + one-time `gameContract == address(0)` lock (`MonadianVault.sol:48-53`, `MonadianCombat.sol:40-45`); deployment script enforces post-wiring assertions (`DeployMonadian.s.sol:24-25`).
- **Player Wallet ↔ Ephemeral Session Key** — Session keys cannot invoke `MonadianVault` or `cancelRound`; worst instant compromise is throwing the bound round or draining ≤0.25 MON gas balance (`MonadianGame.sol:145-195`).
- **Frontend UI ↔ On-Chain State** — Join URLs/QR codes pass only canonical `roundId`; entry fee, sponsor pot, and creator status are fetched directly from Monad RPC (`web/src/App.tsx`, `web/src/engine/sessionKey.ts`).

### Key Attack Surfaces

- **Timeout vs. Duration Boundary** &nbsp;&#91;[G-3](invariants.md#g-3), [I-6](invariants.md#i-6)&#93; — `claimTimeout` (`MonadianGame.sol:478-489`) and `endRoundByTimer` (`MonadianGame.sol:501-553`) split strictly at `start + durationSeconds`; worth verifying edge behavior at exact equality `block.timestamp == start + duration`.

- **Stalled Matchmaking & Sponsor Refunds** &nbsp;&#91;[G-4](invariants.md#g-4), [X-1](invariants.md#x-1), [X-3](invariants.md#x-3), [E-2](invariants.md#e-2)&#93; — `cancelRound` (`MonadianGame.sol:214-243`) interacts with `Vault.creditRefund` and `Vault.claimSponsorRefund`; worth checking accounting when multiple sponsors and 0..32 players coexist.

- **Synchronous `block.prevrandao` Seed Grinding** &nbsp;&#91;[X-4](invariants.md#x-4)&#93; — `_startRound` (`MonadianGame.sol:247-249`) hashes `block.prevrandao` synchronously when the last player joins; worth assessing mainnet VRF/commit-reveal upgrade requirements for high-stakes pools.

- **Session Key Binding & Pre-Join Squatting** &nbsp;&#91;[G-6](invariants.md#g-6), [X-2](invariants.md#x-2)&#93; — `_bindSessionKey` (`MonadianGame.sol:166-184`) checks `existing.player == address(0)`; worth reviewing front-run squatting vectors and EIP-712 proof-of-possession hardening for mainnet.

- **Podium Allocation & Rounding Conservation** &nbsp;&#91;[I-1](invariants.md#i-1), [I-2](invariants.md#i-2), [E-1](invariants.md#e-1)&#93; — `settleRound` (`MonadianVault.sol:138-198`) handles 2P (`75/20`) vs 3+P (`65/20/10`) podium redistribution and sends integer dust to `communityTreasury`; worth checking edge cases where `runnerUp` or `thirdPlace` was pre-assigned via earlier `claimTimeout`.

- **Toxic Hand Effective Mask Parity** &nbsp;&#91;[G-5](invariants.md#g-5), [I-5](invariants.md#i-5)&#93; — `_computeEffectiveToxicMask` (`MonadianGame.sol:266-280`) is mirrored in TypeScript (`web/src/engine/sessionKey.ts:computeEffectiveToxicMask`); worth confirming 1:1 parity across mid-cycle clears and `handCycle` wrap transitions.

### Protocol-Type Concerns

**As an On-Chain Multiplayer Game & Escrow:**
- `uint32` timestamp fields (`roundCreatedAt`, `roundStartTimes`, `lastMoveTimestamp` in `MonadianGame.sol:36,38`, `Structs.sol:29`) truncate in year 2106; acceptable for testnet/MVP, note for multi-decade deployments.
- Force-sent native MON (`selfdestruct` / coinbase) increases `address(vault).balance` above `totalActivePools + totalClaimable + communityTreasury`; accounting remains solvent because all payouts track explicit state variables rather than `address(this).balance`.

### Temporal Risk Profile

**Deployment & Initialization:**
- `DeployMonadian.s.sol:15-25` deploys `Combat`, `Vault`, and `Game` sequentially and asserts `combat.gameContract() == address(game)` and `vault.gameContract() == address(game)` post-broadcast (hardened v2 verified `exact_match` on Sourcify).

### Composability & Dependency Risks

**Dependency Risk Map:**

> **OpenZeppelin `ReentrancyGuardTransient`** — via `MonadianGame`, `MonadianVault`
> - Assumes: EVM Prague/Cancun EIP-1153 `TLOAD`/`TSTORE` opcodes active (verified native on Monad `10143`).
> - Validates: Reentrancy tested via `ReentrantClaimer` (`MonadianSecurity.t.sol:test_NoReentrancyOnClaimPrize`).
> - Mutability: Immutable vendored library compiled into bytecode.
> - On failure: Reverts reentrant call with `ReentrancyGuardReentrantCall()`.

> **Privy Embedded Wallet SDK (`@privy-io/react-auth`) & DevNads Testnet Faucet** — via `web/src/providers/PrivyAuthBridge.tsx`, `web/src/engine/faucet.ts`
> - Assumes: Privy supplies EIP-1193 signer for Google users; Faucet returns JSON `{txHash, amount}` or HTTP 429.
> - Validates: Lazy-loaded inside `PrivyErrorBoundary`; Faucet responses strictly regex-validated (`/^0x[0-9a-fA-F]{64}$/`, `/^\d{1,4}(\.\d{1,6})?$/`) with 1.5s Monad async settle & 4 official fallback links.
> - Mutability: Third-party SaaS / external HTTPS endpoints (whitelisted strictly in Vercel CSP).
> - On failure: Graceful fallback to Classic Web3 Wallet / Solo Mode / Backup Faucets without blocking gameplay.

---

## 3. Invariants

> ### 📋 Full invariant map: **[invariants.md](invariants.md)**
>
> A dedicated reference file contains the complete invariant analysis:
>
> - **8 Enforced Guards** (`G-1` … `G-8`) — per-call preconditions with `Check` / `Location` / `Purpose`
> - **7 Single-Contract Invariants** (`I-1` … `I-7`) — Conservation, Bound, StateMachine, Temporal
> - **4 Cross-Contract Invariants** (`X-1` … `X-4`) — caller/callee pairs across contract boundaries
> - **2 Economic Invariants** (`E-1` … `E-2`) — Pull-Over-Push solvency & zero matchmaking fund lock

---

## 4. Documentation Quality

| Aspect | Status | Notes |
|--------|--------|-------|
| README | Present | `README.md` — architecture, contracts, commands, live URLs |
| NatSpec | Comprehensive (~45 annotations) | All external functions across `Game`, `Vault`, `Combat`, `Pieces` documented |
| Spec / Architecture Docs | Present | `docs/google-login-and-faucet-plan.md`, `docs/setup-google-login-and-vercel.md`, `docs/live-testnet-verification-report.md`, `docs/comprehensive-audit-and-e2e-report.md` |
| Inline Comments | Thorough | Explicit CEI markers, bitwise masks, Monad parallel & gas notes |

---

## 5. Test Analysis

| Metric | Value | Source |
|--------|-------|--------|
| Test files | 8 | `contracts/test/*.t.sol` + `MonadianMedusa.sol` |
| Test functions | 57 Foundry + 4 Medusa properties | `forge test` + `medusa fuzz` |
| Line coverage (Production `src/`) | 97.1% weighted (`Combat 98.25%`, `Game 97.87%`, `Pieces 96.67%`, `Vault 95.90%`) | `forge coverage --ir-minimum` |
| Function coverage (Production `src/`) | 100.0% (55/55 functions) | `forge coverage --ir-minimum` |

### Test Depth

| Category | Count | Contracts Covered |
|----------|-------|-------------------|
| Unit & Security Regression | 53 | `MonadianGame`, `MonadianVault`, `MonadianCombat`, `MonadianPieces` |
| Stateless Fuzz (Foundry, 512 runs) | 2 | `MonadianVault` payout conservation, `MonadianCombat` Frost 3-tile cluster bounds |
| Stateful Fuzz (Foundry Invariant, 64×32 = 2,048 calls) | 2 | `MonadianVault` solvency, `MonadianGame` zero balance |
| Stateful Fuzz (Medusa, 119,017 calls / 2,974 seqs / 1,152 branches) | 4 properties | Full lifecycle incl. `endRoundByTimer` & `sponsorCancelAfterTimeout` |
| Formal Verification (Certora / Halmos / HEVM) | 0 | Recommended for mainnet high-TVL pools |

---

## 6. Git & Audit Context

- **Commit history (`analyze_git_security.py`)**: 39 commits prior to v2 remediation over 43 days (`normal_dev`), with `b22ae1e` (score 19 — Pull-Over-Push vault & access control hardening) as the primary historical security refactor.
- **Hardened v2 Deployment (Monad Testnet `10143`, 100% Sourcify `exact_match`)**:
  - `MonadianCombat`: `0x67D35782de37130F20f626b63438277628Ce2fBd`
  - `MonadianVault`: `0x0711ff1B1Ef052a8DD984512563d6d3430d7FAe7`
  - `MonadianGame`: `0xB03d1552aC660B0690AcA7Ee05f39E94D7bacC1f`
