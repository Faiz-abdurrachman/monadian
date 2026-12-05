# Laporan Audit & Verifikasi Live End-to-End — Monadian (Monad Testnet `10143` + Live Vercel)

> [!IMPORTANT]
> **Status Akhir: 100% PASS (`ALL_PASSED: true`)** — Seluruh 5 Live Test Suites, Multi-Weapon PvP on-chain (`Glitch Stone`, `Toxic Hand`, `Frost Lock`), Sponsor Bounty (`Free Entry` + `claimSponsorRefund`), 3-Player Podium (`65% / 20% / 10%`), Adversarial Security, Responsive UX, dan Vault Solvency diverifikasi langsung terhadap produksi **`https://monadian.vercel.app`** dan **Monad Testnet (`10143`)** dengan **0 console error, 0 page error, 0 CSP violation, dan 0 wei dana terjebak**.

---

## 1. Kontrak Live Monad Testnet (`10143`) — Verified `exact_match`

Seluruh kontrak di-compile dengan `Solc 0.8.28` (`evm_version = "prague"`), terverifikasi **`exact_match`** di Sourcify / MonadVision, dan terhubung 2-arah (`Combat <-> Game <-> Vault`):

| Kontrak | Alamat Live Monad Testnet (`10143`) | Sourcify Status | Deploy Tx |
| :--- | :--- | :--- | :--- |
| **`MonadianCombat`** | [`0x06aceb73c56aaB436096ca6e8c6860fA9A1edE4b`](https://testnet.monadvision.com/address/0x06aceb73c56aaB436096ca6e8c6860fA9A1edE4b) | `exact_match` (`#74077`) | [`0xc7c29897...`](https://testnet.monadvision.com/tx/0xc7c2989717b452125ed5347888c5118f08544b3fe02111ce6d04cdb094815778) |
| **`MonadianVault`** | [`0x2CA2fEf328627f57dc7210D0A969A91FeF899416`](https://testnet.monadvision.com/address/0x2CA2fEf328627f57dc7210D0A969A91FeF899416) | `exact_match` (`#74078`) | [`0x412270d4...`](https://testnet.monadvision.com/tx/0x412270d45525b39691be7d14072d3b7f8f6713fd8c0f5820f7012f21d2196b9f) |
| **`MonadianGame`** | [`0xf79106F798C69d22b2AE0C1cb445593a48363c83`](https://testnet.monadvision.com/address/0xf79106F798C69d22b2AE0C1cb445593a48363c83) | `exact_match` (`#74079`) | [`0xce1256a0...`](https://testnet.monadvision.com/tx/0xce1256a0410066d9de632280c6453b11a4048b7fb89d0b088fd24de0516ba7db) |

**Wiring Tx On-Chain:**
- `MonadianCombat.setGameContract`: [`0xd3bdc337...`](https://testnet.monadvision.com/tx/0xd3bdc337f78459f0c8510fa3c4f34250e6ebb093770e8dae2310e61321986004)
- `MonadianVault.setGameContract`: [`0x5d15c869...`](https://testnet.monadvision.com/tx/0x5d15c86938f7b2b57edff55d270245210b997dd74698ab24845783f27858c644)

---

## 2. Audit, Upgrade & Bug Dunia Nyata yang Ditemukan lalu Diperbaiki (PR #5 – PR #10)

Setiap temuan dari static/dynamic audit dan uji coba langsung di jaringan live diperbaiki melalui branch + PR + **8/8 CI hijau** (Foundry 51/51 + Fuzz 512 + Invariants 2×2048 + Medusa 4/4 + Slither 0 findings + Gitleaks 0 leaks + OSV 0 CVEs + Anvil Multi-Weapon E2E + Vercel Deploy):

| PR | Commit | Kategori | Masalah Nyata yang Ditemukan & Solusi |
| :--- | :--- | :--- | :--- |
| **#5** | `3d2acc4` | Feature + UI Audit | Upgrade on-chain Multi-Weapon (`Glitch 30` / `Toxic 60` / `Frost 100`) & Sponsor Bounty UI + perbaikan 5 bug audit pra-merge: menjaga rank kanonis Podium #2/#3 & tombol klaim di `GameOverModal`, format presisi MON 4 desimal (bukan `0.095 -> 0.10`), exact top-left tap-to-place, rekonsiliasi penuh `getInboxStatus()`, dan pembersihan `activeRoundId`/`activeArenaConfig` saat kembali ke Lobi / masuk Solo. |
| **#6** | `da617c6` | Perf + CI Solver | Menyetel `pollingInterval` dari default viem `4000ms` menjadi sub-detik + guard mask sabotase selama animasi clear 420ms + upgrade solver Anvil E2E ke full-hand beam search (10/10 win rate, nol seed flake). |
| **#7** | `c742ea0` | Monad RPC | Mengaktifkan **Multicall3 Monad Testnet** (`0xcA11bde05977b3631167028862bE2a173976CA11`) untuk menggabungkan banyak `eth_call` per snapshot. |
| **#8** | `3c39b5d` | Live 429 Fix | Live testing multi-browser membongkar batas `5 batches/s` pada JSON-RPC batch array di `testnet-rpc.monad.xyz` + tumpang-tindih `setInterval`. Diperbaiki dengan **pool fallback 3 RPC resmi Monad** (`Ankr 30 rps` + `Foundation 20 rps` + `MonadInfra 20 rps`), Multicall3 non-batch, update CSP `connect-src`, dan polling terserialisasi (`recursive setTimeout`). |
| **#9** | `953d479` | Monad Gas + CSP + UX | Live testing membongkar **3 bug produksi khusus Monad**: (1) min base fee `100+ gwei` + default viem `2× baseFee` membuat top-up lama `0.03 MON` habis dalam 1 langkah -> ditambahkan `estimateTightFees()` (`1.15× + 2 gwei`), buffer gas `+8%`, top-up `+0.25 MON` (sisa disweep 100%), ambang tombol in-game `< 0.025 MON`; (2) `canvas-confetti` Web Worker melanggar CSP -> ditambahkan `worker-src 'self' blob:` di `vercel.json`; (3) balok L/T/Corner tidak bisa tap-to-place bila sudut kiri-atas bounding-box terisi -> ditambahkan pass-through `onClick` di `Board3D.tsx`. |
| **#10** | `448596c` | RPC Primary | Memprioritaskan `https://rpc.ankr.com/monad_testnet` (`30 rps`) sebagai RPC primer di pool fallback -> menghilangkan seluruh noise 429 di browser console (**0 console error**). |

---

## 3. Ringkasan Hasil Live Verification Suites 1–5 (`https://monadian.vercel.app`)

| Suite | Skenario Live Uji Coba | Hasil | Bukti On-Chain (MonadVision) |
| :--- | :--- | :---: | :--- |
| **Suite 1** | **Live 1v1 Multi-Weapon Saling Nembak** (2 Browser Chromium simultan: P1 & P2 di Round #6 + UI Claim/Sweep Round #5) | **PASS** | Glitch [`0xb2a203a5...`](https://testnet.monadvision.com/tx/0xb2a203a58bd1bac778088f8cae4609a7cdf04320ab1a6b967ac1d5d198633662) • Toxic [`0xe94a479a...`](https://testnet.monadvision.com/tx/0xe94a479a7b92b513c2b4b4732fc25f29d5387e38d0b5ba627a6dd10e49911bb3) • Frost [`0x630e9c55...`](https://testnet.monadvision.com/tx/0x630e9c551124b5c000ebe83274f50af2a2337aedb1cb7c444dd041186e426f28) • Claim [`0xc2c10bc5...`](https://testnet.monadvision.com/tx/0xc2c10bc58683bee21bab96528db6874c946350505ba2a6fdecaa8feaaf4fa3de) |
| **Suite 2A** | **Cancel & Refund 100% P2P Buy-In** (`0.05 MON`, Round #7, `0%` fee dipotong) | **PASS** | Cancel [`0xe2887b5c...`](https://testnet.monadvision.com/tx/0xe2887b5c59814fbe01c7d4cbc6630b0c33d4704d2043d22b883d8627dd442b02) • Refund `0.05 MON` [`0xcdafdcf7...`](https://testnet.monadvision.com/tx/0xcdafdcf79217c37bf1a11012e1dc8fb69901918c4262dea70e3245469a9ba738) |
| **Suite 2B** | **Cancel & Refund 100% Sponsored Bounty Gratis** (`entryFee = 0`, Pot `0.05 MON`, Round #8, `claimSponsorRefund`) | **PASS** | Deposit [`0x76dfb078...`](https://testnet.monadvision.com/tx/0x76dfb0784760c1198986f0260bffeea4b78c836c7df1c266bd0d583d6a925a1b) • Cancel [`0x1cf9468f...`](https://testnet.monadvision.com/tx/0x1cf9468fb0feac771aa74a80bf294809544a9ee8e20d1aa091ee66c62d3b71ec) • Sponsor Refund [`0xa526348b...`](https://testnet.monadvision.com/tx/0xa526348b471165317212c49bac4e83f139046f43e3614652dfc9b938f711c522) |
| **Suite 3** | **3-Player Podium Split (`65% / 20% / 10%`)** di 3 Browser Live (Round #9, Pot `0.15 MON`) | **PASS** | P1 `0.0975` [`0xfa8ffbde...`](https://testnet.monadvision.com/tx/0xfa8ffbde1123669f6b07bb1cedd17bc9882fc385b21ed5d5c68297ffbe8057c6) • P2 `0.03` [`0xd652bdd0...`](https://testnet.monadvision.com/tx/0xd652bdd09c172b60bb148c56b4d46dd6a22ae642017d86a45c67147f6abca1e7) • P3 `0.015` [`0xf51abc11...`](https://testnet.monadvision.com/tx/0xf51abc111652c164f928bb55e7eda1b7fe633ed7ba661b296b56df1190c8ae67) |
| **Suite 4** | **Adversarial Security** (Phishing URL `pot=9999`, direct `Combat.fireWeapon`, Session Key `claimPrize`, double-join, Zen Mode Round #10 semua 3 senjata, OOB `(8,8)`) | **PASS** | Zen Round #10 [`0xfb736b25...`](https://testnet.monadvision.com/tx/0xfb736b252781f03dbc31c3c0df4445e9cecfd5262ed08284a7ee17d2223428aa) • Semua 8 vektor serangan diblokir / revert tepat sesuai pesan guard |
| **Suite 5** | **Solo Mode, Modals, Bilingual ID/EN, Desktop (`1280×800`) & Mobile (`390×844`)** | **PASS** | 0 horizontal overflow • Solo 3 langkah (`score = 150`) • **0 console error, 0 page error, 0 CSP violation** |

---

## 4. Bukti Visual Live Browser (`https://monadian.vercel.app`)

### 4.1 Live 1v1 Multi-Weapon Crossfire & Claim Hadiah (Suite 1)

**Browser P2 menerima Glitch Stone & Toxic Hand (Slot 0 dikutuk menjadi Square 3x3):**
![Browser P2 live menerima Glitch Stone beku & Toxic Hand yang mengutuk Slot 0 menjadi Square 3x3](./assets/verification/suite1_p2_under_glitch_and_toxic.png)

**Browser P1 menerima Frost Lock (3 petak Frost L-cluster + badge FROST LOCK AKTIF):**
![Browser P1 live menerima Frost Lock: 3 petak Frost L-cluster + badge FROST LOCK AKTIF + tombol isi gas otomatis](./assets/verification/suite1_p1_under_frost_lock.png)

**GameOverModal Pemenang (confetti 0-CSP, hadiah +0.095 MON berhasil diklaim + sweep gas session):**
![GameOverModal Pemenang live di monadian.vercel.app: confetti 0-CSP, hadiah +0.095 MON berhasil diklaim + link MonadVision + sweep gas session](./assets/verification/suite1_winner_gameover_claimed.png)

### 4.2 Sponsor Bounty Refund, 3P Podium Rank #2 Claim & Responsive UI (Suites 2, 3, 5)

**Banner Refund Bounty Sponsor #8 (+0.0500 MON):**
![Lobby live menampilkan banner Refund Bounty Sponsor #8 (+0.0500 MON) dengan tombol TARIK BOUNTY](./assets/verification/suite2_sponsor_bounty_refund.png)

**3-Player Podium Rank #2 Claim (+0.03 MON) di GameOverModal:**
![Browser P2 pada Podium 3 Pemain (Round #9) menampilkan Peringkat #2 / 3 & tombol KLAIM HADIAH (+0.03 MON) langsung di GameOverModal](./assets/verification/suite3_podium_rank2_claim.png)

**Responsive Desktop (`1280×800`) & Mobile (`390×844`):**
![Live Desktop 1280x800 monadian.vercel.app — 0 overflow, bilingual toggle ID/EN, 0 console error](./assets/verification/suite5_desktop_1280x800.png)

![Live Mobile 390x844 monadian.vercel.app — Solo Mode 8x8 board & HandTray proporsional tanpa overflow](./assets/verification/suite5_mobile_390x844.png)

---

## 5. Verifikasi Solvabilitas Akhir Vault & Header Keamanan Live

### 5.1 Solvabilitas On-Chain (`MonadianVault` & `MonadianGame`)
- `address(MonadianVault).balance` = **`0.0130 MON`** == `MonadianVault.communityTreasury()` (**`0.0130 MON`**) — **0 wei dana pemain atau sponsor yang tertinggal/terjebak!**
- `MonadianVault.totalBurned()` = **`0.0195 MON`** (tepat `3%` dari total pot buy-in selesai `0.65 MON`, sedangkan `2%` treasury = `0.0130 MON` — presisi hingga 1 wei!).
- `address(MonadianGame).balance` = **`0 MON`**.

### 5.2 HTTP Security Headers Live (`https://monadian.vercel.app`)
- `HTTP/2 200`
- `Content-Security-Policy` aktif ketat (`frame-ancestors 'none'`, `object-src 'none'`, `worker-src 'self' blob:`)
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(self), microphone=(), geolocation=()`
