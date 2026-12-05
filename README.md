# ⚡ MONADIAN — The 16-Player Monad Puzzle Royale

> **Built for Monad Blitz Jogja V2 (24 October 2026 — Garuda Spark Innovation Hub)**  
> *The world's first 100% on-chain 16-player Block Blast Battle Royale powered by Monad's 400ms parallel execution.*

[![Monad Testnet](https://img.shields.io/badge/Monad-Testnet%20(10143)-836ef9?style=for-the-badge&logo=ethereum)](https://testnet.monad.xyz)
[![Solidity Tests](https://img.shields.io/badge/Foundry-57%2F57%20Passed-emerald?style=for-the-badge&logo=solidity)](contracts/)
[![Security Audit](https://img.shields.io/badge/Audit%20%26%20Live%20E2E-6%2F6%20PASS-0ea5e9?style=for-the-badge)](docs/comprehensive-audit-and-e2e-report.md)
[![FPS](https://img.shields.io/badge/Performance-120%20FPS%20Canvas-cyan?style=for-the-badge)](web/)
[![EIP-7702](https://img.shields.io/badge/Session%20Key-EIP--7702%20Ready-amber?style=for-the-badge)](web/src/engine/sessionKey.ts)

---

## 🚀 Live Deployment & Monad Testnet Contracts (Hardened v2)

| Component | Link / Address | Status |
|---|---|:---:|
| **🌐 Live Web App** | [https://monadian.vercel.app](https://monadian.vercel.app) | Live on Vercel ✅ |
| **📜 MonadianGame v2 (Core)** | [`0xB03d1552aC660B0690AcA7Ee05f39E94D7bacC1f`](https://testnet.monadvision.com/address/0xB03d1552aC660B0690AcA7Ee05f39E94D7bacC1f) | **Verified (`exact_match`)** ✅ |
| **⚔️ MonadianCombat v2** | [`0x67D35782de37130F20f626b63438277628Ce2fBd`](https://testnet.monadvision.com/address/0x67D35782de37130F20f626b63438277628Ce2fBd) | **Verified (`exact_match`)** ✅ |
| **🏦 MonadianVault v2** | [`0x0711ff1B1Ef052a8DD984512563d6d3430d7FAe7`](https://testnet.monadvision.com/address/0x0711ff1B1Ef052a8DD984512563d6d3430d7FAe7) | **Verified (`exact_match`)** ✅ |
| **⛓️ Network** | Monad Testnet (`10143`) | RPC: `https://rpc.ankr.com/monad_testnet` |
| **🛡️ Audit & Live E2E Report** | [`docs/comprehensive-audit-and-e2e-report.md`](docs/comprehensive-audit-and-e2e-report.md) • [`docs/x-ray/x-ray.md`](docs/x-ray/x-ray.md) | **7 Skills + 6/6 Live E2E PASS** ✅ |

---

## ⚡ Quickstart: Run in 60 Seconds

### 1. Smart Contracts & Foundry Tests
```bash
cd contracts
forge test -vvv
# Output: 57 tests passed, 0 failed (100% function coverage, 97.1% line coverage)
```

### 2. Run Web Frontend
```bash
cd web
npm install
npm run dev
# Opens at http://localhost:3000
```

---

## 🎯 The Problem & The Monad Solution

* **The Web2 Problem:** Casual games like *Block Blast* have **100M+ downloads worldwide**, but they are 100% offline solo games vulnerable to client-side memory tampering if real-money stakes are involved.
* **The Web3 Problem:** Web3 games are notoriously sluggish with disruptive MetaMask confirmation popups interrupting gameplay flow.
* **The Monadian Solution:** Translating the addictive Block Blast mechanic into a **16-Player 100% On-Chain Battle Royale**! Players place polyomino pieces, blast lines, accumulate Mana, and fire live sabotage missiles at opponents in fast-paced 60-second rounds.

---

## 🧠 2 Core Monad EVM Engineering Breakthroughs

### 1. `uint64` Bitwise Board Logic (< 3,500 Gas)
The entire 8x8 grid is stored inside a single `uint64` integer (64 bits):
* **Collision Check:** `(board & pieceMask) == 0` (1 bitwise AND opcode)
* **Piece Placement:** `board | pieceMask` (1 bitwise OR opcode)
* **Instant Line Clearance:** Constant bitmasks with zero loops
* **Gas Consumption:** **< 3,500 gas** per move, saving **98.5% gas** compared to traditional matrix array representations (`uint8[8][8]`).

### 2. Asynchronous Combat Inbox Pattern (Parallel Execution Safe)
In a 16-player PvP match where players attack each other simultaneously, directly modifying an opponent's storage slot (`playerB.board`) causes **state contention**, breaking Monad's parallel execution pipelining.
* **Our Solution:** Each player possesses an isolated `CombatInbox`.
* Incoming sabotages are queued into `inbox[targetId]`.
* Sabotages are executed only when the target player takes their next turn (`consumeInbox()`).
* **Result:** **Zero State Contention**, 100% optimized for the Monad Parallel Execution Engine!

---

## 🕹️ Invisible Web3 UX (EIP-7702 Ephemeral Session Key)

* **0 MetaMask Popups During Match:** Sign once at lobby entry.
* Move placements and sabotage attacks are signed in the background via ephemeral session keys with instant 400ms finality.
* Plays like a high-end Web2 game (120 FPS Three.js Canvas).

---

## 🏰 Smart Contract Architecture (`contracts/`)

```
contracts/
├── src/
│   ├── MonadianBitwise.sol   # uint64 8x8 bitwise board math & clearance
│   ├── MonadianPieces.sol    # Deterministic catalog of 19 polyomino pieces
│   ├── MonadianCombat.sol    # Asynchronous Combat Inbox anti-state conflict
│   ├── MonadianVault.sol     # Non-custodial escrow pool & prize split
│   └── MonadianGame.sol      # Main orchestrator, lifecycle & elimination
└── test/
    ├── *.t.sol                # 57 Unit, Security Regression & Fuzz Tests (100% Passed)
    └── MonadianMedusa.sol     # Medusa Stateful Invariant Suite (4/4 Properties, 119k+ Calls)
```

---

## 🎨 Frontend Architecture (`web/`)

* **Engine:** React 18 + Vite + TypeScript + Tailwind CSS
* **Board Visuals:** Three.js 3D Voxel Candy Cap Grid with tactile socket physics.
* **Procedural Audio:** 100% synthetic Web Audio API arcade chiptune loops (0 KB network assets).
* **Presenter Kit:** Built-in Stage Pitch Deck Modal, QR Code Joiner, and Host Spectator Views.

---

## 👥 Builders & Team

* **Lead Builder & Smart Contract Architect:** Faiz & Monadian Team
* **Event:** Monad Blitz Jogja Vol. 2 (24 October 2026)
* **Venue:** Garuda Spark Innovation Hub — Yogyakarta
