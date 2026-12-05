# Laporan Audit Keamanan Menyeluruh & Verifikasi Live End-to-End — Monadian (Hardened v2)

> [!IMPORTANT]
> **Verdict Akhir: 100% PASS (`ALL_PASSED: true`)** — Seluruh audit multi-disiplin (**7 Skills**: `solidity-auditor`, `security-audit`, `x-ray`, `fizz`, `concepts`, `gas`, `pr-security-review`), remediasi menyeluruh Smart Contract & Frontend (PR #14 / `8c57f64`), deployment ulang kontrak **Hardened v2** terverifikasi Sourcify **`exact_match`** di Monad Testnet (`10143`), serta **6/6 Master Live Multi-Browser End-to-End Suites** langsung terhadap produksi **`https://monadian.vercel.app`** telah lulus dengan **0 console error, 0 page error, 0 app CSP violation, 0 CVE, 0 secret leak, dan solvabilitas Vault akurat hingga 1 wei**.

---

## 1. Peta Cakupan Audit Multi-Skill (7/7 Skills Diterapkan)

| # | Skill / Metodologi | Cakupan & Artefak yang Dihasilkan | Status |
| :---: | :--- | :--- | :---: |
| 1 | **`x-ray`** | Pemetaan arsitektur, threat model, 21 invariants (`G-1..8`, `I-1..7`, `X-1..4`, `E-1..2`), peta 26 entry point, dan diagram arsitektur: [`docs/x-ray/x-ray.md`](./x-ray/x-ray.md), [`invariants.md`](./x-ray/invariants.md), [`entry-points.md`](./x-ray/entry-points.md), [`architecture.svg`](./x-ray/architecture.svg). | **PASS ✅** |
| 2 | **`solidity-auditor`** | Audit adversarial 12-spesialisasi pada `MonadianGame`, `MonadianVault`, `MonadianCombat`, `MonadianPieces`, `Structs`, dan `DeployMonadian.s.sol`. Ditemukan & diperbaiki `1 Critical (C-1)`, `1 High (H-1)`, `7 Low (L-1..L-7)`; dicatat transparan `2 Medium` roadmap mainnet (`M-1`, `M-2`) & `1 Info (I-1)`. | **PASS ✅** |
| 3 | **`security-audit`** | Audit keamanan full-stack Web3, Privy Google Embedded Wallet, Hybrid Auto-Faucet, QR/URL phishing, strict CSP (`script-src` tanpa `'unsafe-inline'`), header keamanan HTTP, dan supply chain (`OSV` + `Gitleaks`). | **PASS ✅** |
| 4 | **`fizz`** | Stateful invariant fuzzing **Medusa** (`119,017` calls, `2,974` sequences, `1,152` branches, `4/4` properties, termasuk `endRoundByTimer` & `sponsorCancelAfterTimeout`) + Foundry stateless fuzz (`512` runs) & invariant (`2,048` calls). | **PASS ✅** |
| 5 | **`concepts`** | Audit kesesuaian arsitektur Monad: **Async Execution (`D=3` blok)**, **Reserve Balance (`k=3` blok untuk `< 10 MON`)**, **Parallel Execution** (isolated per-target `CombatInbox` + EIP-1153 `ReentrancyGuardTransient` tanpa slot global). | **PASS ✅** |
| 6 | **`gas`** | Audit billing berbasis **`gas_limit`** Monad: explicit `gas: 21000n` transfer native, tight EIP-1559 fee cap (`1.15× + 2 gwei`), `+8%` gas buffer (`gasUsed == gasLimit` terukur `~0.0162 MON/tx` @ `102 gwei`), serta tombol pemulihan mid-match `⚡ Isi Gas Session (+0.25 MON)` & sweep 100%. | **PASS ✅** |
| 7 | **`pr-security-review`** | Verifikasi diff hardened PR #14 (`8c57f64`) dengan **8/8 CI Checks GREEN**, 0 regression, 0 secret exposure, dan verifikasi header keamanan produksi `https://monadian.vercel.app`. | **PASS ✅** |

---

## 2. Kontrak Live Hardened v2 — Monad Testnet (`10143`)

Seluruh kontrak dikompilasi dengan `Solc 0.8.28` (`evm_version = "prague"`, EIP-1153 `TLOAD`/`TSTORE` aktif native di Monad), diverifikasi **`exact_match`** di Sourcify, dan terhubung dua arah (`Combat <-> Game <-> Vault`) dengan post-wiring assertions di `DeployMonadian.s.sol`:

| Kontrak | Alamat Live Hardened v2 (`10143`) | Sourcify Status | Deploy Tx (MonadVision) | Wiring Tx (`setGameContract`) |
| :--- | :--- | :---: | :--- | :--- |
| **`MonadianCombat` v2** | [`0x67D35782de37130F20f626b63438277628Ce2fBd`](https://testnet.monadvision.com/address/0x67D35782de37130F20f626b63438277628Ce2fBd) | **`exact_match`** (`d768c802...`) | [`0x21c9b470...`](https://testnet.monadvision.com/tx/0x21c9b4706f48dd03201a73baabb044ea3024f92d9589dd107e8269df40c2b953) | [`0x682de93f...`](https://testnet.monadvision.com/tx/0x682de93f3701fabc56a4810c2ee9d09ee24d5824a13a61ffc2c016ff95f2268a) |
| **`MonadianVault` v2** | [`0x0711ff1B1Ef052a8DD984512563d6d3430d7FAe7`](https://testnet.monadvision.com/address/0x0711ff1B1Ef052a8DD984512563d6d3430d7FAe7) | **`exact_match`** (`efed933f...`) | [`0x4bc025dc...`](https://testnet.monadvision.com/tx/0x4bc025dc2fb8e1c40d6ced483890bdec005b2f13d222a11cb0d61934d9c5c0e2) | [`0xb5efc68d...`](https://testnet.monadvision.com/tx/0xb5efc68d384165463ed7c6f22aa01ace8ed5529ab46024ec447f521a5f45919e) |
| **`MonadianGame` v2** | [`0xB03d1552aC660B0690AcA7Ee05f39E94D7bacC1f`](https://testnet.monadvision.com/address/0xB03d1552aC660B0690AcA7Ee05f39E94D7bacC1f) | **`exact_match`** (`144bf6bb...`) | [`0x5e3d41fd...`](https://testnet.monadvision.com/tx/0x5e3d41fd5de2db2825ae2a19ad55b863ef870ad41e7afda1bd86294fac31fc3a) | — (Core Orchestrator) |

---

## 3. Buku Besar Temuan & Remediasi Audit (Smart Contract & Full-Stack)

Seluruh temuan actionable telah diperbaiki pada **PR #14** (`8c57f64`, 8/8 CI GREEN) dan diverifikasi baik melalui unit/regression test maupun uji coba live on-chain.

### 3.1 Smart Contract Findings (`contracts/`)

| ID | Severity | Lokasi | Akar Masalah & Dampak | Remediasi yang Diterapkan & Verifikasi | Status |
| :--- | :---: | :--- | :--- | :--- | :---: |
| **`C-1`** | **CRITICAL** | `MonadianGame.sol:478-489` | `claimTimeout` tidak memeriksa batas durasi ronde (`block.timestamp <= roundStartTimes + durationSeconds`). Pemain kalah bisa menunggu ronde berakhir + 8 detik lalu mengeliminasi pemimpin skor untuk membajak seluruh prize pool. | Ditambahkan guard `require(block.timestamp <= roundStartTimes[roundId] + roundConfigs[roundId].durationSeconds, "Round duration expired")`. Diverifikasi via unit test `test_CannotClaimTimeoutAfterRoundDurationExpires` & **Live Suite 6B (Round #5)**. | **FIXED ✅** |
| **`H-1`** | **HIGH** | `MonadianGame.sol:214-243`, `IMonadianVault.sol` | Sponsor eksternal yang mendanai bounty pada lobi `MATCHMAKING` yang ditinggal host tidak memiliki otorisasi untuk memanggil `cancelRound` setelah `MATCHMAKING_TIMEOUT`, berpotensi mengunci dana sponsor. | Ekspos `sponsorDeposits(uint256,address)` di `IMonadianVault`; izinkan sponsor aktif & lobi `< 2` pemain memanggil `cancelRound` setelah `MATCHMAKING_TIMEOUT`. Diverifikasi via `test_ExternalSponsorCanCancelStalledLobbyAndRefund` & **Medusa** (`action_sponsorCancelAfterTimeout`). | **FIXED ✅** |
| **`L-1`** | **LOW** | `MonadianGame.sol`, `MonadianVault.sol` | `ReentrancyGuard` berbasis storage slot global berpotensi menciptakan contention serialisasi pada Monad Parallel EVM dan menambah biaya gas warm/cold SSTORE. | Upgrade ke OpenZeppelin EIP-1153 **`ReentrancyGuardTransient`** (`TLOAD`/`TSTORE`, zero storage contention). Diverifikasi via `test_NoReentrancyOnClaimPrize` & Monad Prague EVM live. | **FIXED ✅** |
| **`L-2`** | **LOW** | `MonadianGame.sol:124-195` | Stale `roundSessionKeys` dari pra-join atau fallback `_resolveActor` untuk pemain yang belum/sudah tereliminasi. | Hapus `delete roundSessionKeys[roundId][msg.sender]` pada `_joinRound` dan ketatkan `_resolveActor` (`lastMoveTimestamp != 0`). | **FIXED ✅** |
| **`L-3`** | **LOW** | `MonadianCombat.sol:87-105` | Menembak `TOXIC_HAND` saat inbox target sudah penuh (`3` charges) diam-diam membakar `60 Mana` tanpa efek. | Menambahkan `require(inbox.toxicCharges < 3, "Target toxic inbox full")`. Diverifikasi via `MonadianPvPCombat.t.sol` & `MonadianSecurity.t.sol`. | **FIXED ✅** |
| **`L-4`** | **LOW** | `MonadianGame.sol:501-553` | Seri skor saat `endRoundByTimer` menguntungkan indeks array lebih awal (host). | Menambahkan tie-breaker berbasis skill deterministik `_outranks` (`score > mana > comboStreak > lastMoveTimestamp`). Diverifikasi via `test_EndRoundByTimerUsesSkillTieBreakers`. | **FIXED ✅** |
| **`L-5`** | **LOW** | `MonadianGame.sol:186-195` | Tidak ada fungsi eksplisit untuk mencabut session key yang terkompromi di tengah ronde. | Menambahkan `revokeSessionKey(uint256 roundId, address sessionKey)` + event `SessionKeyRevoked`. | **FIXED ✅** |
| **`L-6`** | **LOW** | `MonadianGame.sol:595-607` | `isRoundOpenForBounty` tidak memeriksa `MATCHMAKING_TIMEOUT` maupun batas `durationSeconds` ronde aktif. | Memperketat `isRoundOpenForBounty` terhadap kedua batas temporal. | **FIXED ✅** |
| **`L-7`** | **LOW** | `DeployMonadian.s.sol:24-25` | Skrip deployment tidak memverifikasi pasca-wiring `combat.gameContract()` & `vault.gameContract()`. | Menambahkan `require` post-wiring assertions di `DeployMonadian.s.sol`. | **FIXED ✅** |

#### Residual Accepted Mainnet-Roadmap Design Notes (Transparan)
| ID | Severity | Lokasi | Risiko & Rencana Mitigasi Mainnet | Status |
| :--- | :---: | :--- | :--- | :---: |
| **`M-1`** | **MEDIUM** | `MonadianGame.sol:247-249` | Seed bidak memakai `block.prevrandao` secara sinkron saat pemain terakhir masuk. Pada mainnet berhadiah tinggi, contract-wrapper joiner bisa melakukan conditional revert/grinding seed. **Mitigasi Mainnet:** Commit-reveal / Verifiable Random Function (VRF) asinkron sebelum ronde dimulai. | **DOCUMENTED (MAINNET ROADMAP)** |
| **`M-2`** | **MEDIUM** | `MonadianGame.sol:166-184` | `_bindSessionKey` memeriksa `existing.player == address(0)`; penyerang mempool dapat men-squat alamat session key calon pemain sebelum tx join masuk. **Mitigasi Mainnet:** Tambah tanda tangan EIP-712 proof-of-possession dari session key saat registrasi. | **DOCUMENTED (MAINNET ROADMAP)** |
| **`I-1`** | **INFO** | `MonadianGame.sol`, `Structs.sol`, `MonadianCombat.sol` | Field timestamp `uint32` berlaku hingga tahun 2106; `DEPLOYER` wajib dipindah ke multisig untuk mainnet; fungsi/field legacy (`consumeInbox`, `koBadges`, `AttackPayload`) dipertahankan demi kompatibilitas ABI. | **ACCEPTED / DOCUMENTED** |

---

### 3.2 Frontend, Battleground, Combat Parity, Monad Engine & CSP Findings (`web/` & Config)

| ID | Severity | Lokasi | Masalah yang Ditemukan & Perbaikan | Status |
| :--- | :---: | :--- | :--- | :---: |
| **`FE-C1`** | **CRITICAL** | `web/src/engine/sessionKey.ts` | Masa berlaku session key `+3600s` berisiko gagal guard `<= block.timestamp + 1 hours` akibat drift jam lokal vs blok Monad. Diubah ke `+3300s` (55 menit). | **FIXED ✅** |
| **`FE-C2`** | **CRITICAL** | `web/src/App.tsx`, `HandTray.tsx` | Pemain yang tereliminasi di tengah Battleground (`status === 2`) tidak punya UI spectating & masih bisa mencoba kirim move yang revert. Ditambahkan banner **`👁️ TERELIMINASI — Menonton sisa pertarungan on-chain`** + kunci total board & weapon dock. **Diverifikasi LIVE di Suite 5 (`09_battleground_p3_spectating_ko.png`).** | **FIXED ✅** |
| **`FE-C3`** | **CRITICAL** | `web/src/App.tsx` | Race condition timer animasi `clearingRows` (`clearAnimTimerRef`) dapat menimpa papan baru bila langkah berikutnya cepat. Ditambahkan pembatalan timer atomik & guard overlap. | **FIXED ✅** |
| **`FE-C4`** | **CRITICAL** | `web/src/App.tsx` | Polling snapshot on-chain lama dapat menimpa optimistic state dari mutasi lebih baru. Ditambahkan guard `mutationSeq` & monotonic `blockNumber`. | **FIXED ✅** |
| **`FE-H1`** | **HIGH** | `web/src/engine/sessionKey.ts` | Aturan Monad Reserve Balance (`< 10 MON`, `k=3` blok) & Async Execution (`D=3` blok) perlu settle delay & antrean sekuensial pada `fundSessionKey` dan `sweepSessionKeyGas` (termasuk `maxPriorityFeePerGas`). | **FIXED ✅** |
| **`FE-H2`** | **HIGH** | `web/src/engine/sessionKey.ts` | `estimateTightGas` sebelumnya menyamarkan revert deterministik menjadi fallback gas limit dan membakar gas di Monad. Sekarang me-rethrow revert deterministik (`isDeterministicContractError`) sebelum transaksi dikirim. | **FIXED ✅** |
| **`FE-H3`** | **HIGH** | `web/src/App.tsx` | Preview penempatan lokal tidak memeriksa kolisi terhadap `sabotageMask` (frozen stones inbox). Diperbaiki menjadi `board \| sabotageMask`. | **FIXED ✅** |
| **`FE-H4`** | **HIGH** | `web/src/App.tsx`, `GameOverModal.tsx` | Estimasi hadiah 2P Podium salah menampilkan split 3P & tetap menampilkan angka hadiah setelah diklaim (`claimable == 0`). Diperbaiki 2P `75/20%`, 3+P `65/20/10%`, jumlah pemain aktual, serta `canClaimPrize` ketat. **Diverifikasi LIVE di Suite 4 & 5.** | **FIXED ✅** |
| **`FE-H5`** | **HIGH** | `web/src/App.tsx` | Rival yang sudah KO di Battleground masih bisa dipilih sebagai target tembakan & skor rival tidak tampak. Ditambahkan disable chip rival KO, auto-switch target ke rival hidup, skor `⭐`, dan indikator sabotase `⚡`. **Diverifikasi LIVE di Suite 5.** | **FIXED ✅** |
| **`FE-H6`** | **HIGH** | `web/src/components/HostArenaView.tsx` | Pemain tamu (non-creator) di lobi 3+ pemain melihat tombol Start yang pasti revert `"Only creator can start"`. Sekarang tombol Start hanya untuk creator, tamu melihat **`⏳ Menunggu Host Memulai`**. **Diverifikasi LIVE di Suite 5 (`07_battleground_guest_lobby_guard.png`).** | **FIXED ✅** |
| **`FE-H7`** | **HIGH** | `web/src/App.tsx` | Tombol `Klaim AFK` masih muncul saat timer habis (bertabrakan dengan `C-1`) dan tombol finalisasi tidak ketat `>`. Sekarang tombol AFK di-gate `timeLeft > 0` dan finalisasi menggunakan batas ketat `>`. | **FIXED ✅** |
| **`FE-H8`** | **HIGH** | `web/src/App.tsx` | Host mengisi gas session key setelah `createRound` (berisiko 0 gas jika lawan langsung join 1v1). Dipindah ke **sebelum `createRound`**, ditambah mutex `fundingInFlightRef`, ambang `0.06`, headroom `+0.35`, dan mempertahankan `activeRoundId` jika gagal di tengah. **Diverifikasi LIVE di Suite 4.** | **FIXED ✅** |
| **`FE-H9`** | **HIGH** | `HandTray.tsx`, `WeaponsDock.tsx`, `translations.ts` | Tidak ada indikator visual `☠️ TOXIC` pada slot bidak terkutuk + salinan UI lama (Frost 100 Mana, Podium 65/20/10%). Diperbaiki dengan `computeEffectiveToxicMask` 1:1 on-chain + badge **`☠️ TOXIC`**. **Diverifikasi LIVE di Suite 4 (`04_vs_toxic_badge_and_weapons.png`).** | **FIXED ✅** |
| **`FE-M1..L2`** | **MED/LOW** | `vercel.json`, `web/vercel.json`, `index.html`, `startup-guard.js`, `faucet.ts`, `CameraQrScannerModal.tsx`, `LobbyQRModal.tsx`, `.gitignore`, `.gitleaks.toml` | Menghapus `'unsafe-inline'` dari CSP `script-src` (dipindah ke eksternal `/startup-guard.js`), banner recovery sweep gas di Lobi + auto-sweep saat disconnect, persistensi `authMethod` + listener `accountsChanged`, dedup/429 cooldown/sanitasi regex Faucet, pembersihan `MediaStream` kamera, canonical `window.location.origin` QR, `npm ci` di `vercel.json`, `.env.local` di `.gitignore`. | **FIXED ✅** |

---

## 4. Matriks Verifikasi Otomatis (Static, Dynamic, Fuzzing & CI)

| Tool / Gate | Perintah / Scope | Hasil Aktual | Status |
| :--- | :--- | :--- | :---: |
| **Foundry Unit, Regression & Fuzz** | `forge test` (`contracts/test/*.t.sol`) | **57/57 tests PASS** (0 fail, 0 skip; incl. 512-run stateless fuzz & 2,048-call stateful invariants) | **PASS ✅** |
| **Foundry Coverage** | `forge coverage --ir-minimum` (Production `src/`) | **100.0% Function Coverage (55/55)** • **97.1% Weighted Line Coverage** (`Combat 98.25%`, `Game 97.87%`, `Pieces 96.67%`, `Vault 95.90%`) | **PASS ✅** |
| **Medusa Stateful Fuzzer (`fizz`)** | `medusa fuzz --test-limit 100000 --timeout 25` | **119,017 calls**, **2,974 sequences**, **1,152 branches**, **4/4 properties PASSED**, 0 failures | **PASS ✅** |
| **Slither Static Analyzer** | `slither .` (`--fail-medium` gate) | **0 High / 0 Medium findings** | **PASS ✅** |
| **Gitleaks Secret Scanner** | `gitleaks detect` (git 56+ commits & working tree) | **0 leaks** | **PASS ✅** |
| **OSV-Scanner Supply Chain** | `osv-scanner --lockfile=web/package-lock.json` | **0 CVEs** across **478 packages** | **PASS ✅** |
| **Local Anvil Prague E2E** | `scripts/security-check.sh --with-e2e` | **EXIT 0 (`ALL SECURITY & QUALITY GATES PASSED`)** | **PASS ✅** |
| **GitHub Actions CI (PR #14)** | Seluruh workflow repo + Vercel Preview/Production | **8/8 Checks GREEN** | **PASS ✅** |

---

## 5. Hasil Master Live Multi-Browser End-to-End Suites (6/6 PASS)

Dijalankan langsung terhadap produksi **`https://monadian.vercel.app`** (commit `8c57f64`) dan kontrak **Hardened v2 Monad Testnet (`10143`)** menggunakan **3 dompet testnet terpisah** (`P1 0x21ad...0494`, `P2 0x3328...0882`, `P3 0xe9a2...b124`) dalam browser Chromium independen secara simultan:

| Suite | Skenario Live Uji Coba | Hasil | Bukti On-Chain & Metrik Terukur |
| :--- | :--- | :---: | :--- |
| **Suite 1** | **Strict CSP, Live Privy Google Modal, Bilingual, Modals, Desktop (`1280×800`) & Mobile (`390×844`)** | **PASS ✅** | `script-src 'self' https://challenges.cloudflare.com` (NO `'unsafe-inline'`), `X-Frame-Options: DENY`, `HSTS: max-age=31536000; includeSubDomains`, Privy Google modal terbuka mulus, 0 horizontal overflow, **0 app CSP violations** *(catatan transparan: iframe pihak ketiga `https://auth.privy.io` menjalankan konteks CSP-nya sendiri di luar origin aplikasi)*. |
| **Suite 2** | **Solo Mode Offline Gameplay** | **PASS ✅** | 5 langkah, Blossom Blast line clear (`score = 200`), Pause & Restart (`score = 0`), 0 overflow. |
| **Suite 3** | **Hybrid Zero-Click Auto-Faucet & 429 Fallback Modal** | **PASS ✅** | Rate-limit 429 menampilkan fallback modal dengan **4 link faucet resmi Monad** (1 hit, 0 spam retry); klaim live `200 OK` mengisi **`+1.0 MON`** ke dompet baru `0xC83D...58Dc`; dompet bersaldo tidak memicu spam faucet (`0` hit). |
| **Suite 4** | **Live 1v1 VS Multi-Weapon Combat (Round #2, Pot `0.10 MON`)** | **PASS ✅** | Host auto-fund sebelum `createRound` ([`0x460862a3...`](https://testnet.monadvision.com/tx/0x460862a35bd7d021cf82575b54e3adfde50ebb97dc9f362452e3fb58c838e95c), `21000` gas) • Phishing URL `?pot=9999` ditolak UI • 21+21 gerakan paralel Monad • Pemulihan gas mid-match live pada P1 ([`0x47b2f203...`](https://testnet.monadvision.com/tx/0x47b2f203399d724c2887fbe918795ee831849dc348e8b546456cde4aa68ba7e5)) & P2 ([`0xc11b4247...`](https://testnet.monadvision.com/tx/0xc11b42476ede9a61e863a035b57b885a4ae138d8e1186bca769d3aa4c6e9b758)) • **3/3 Senjata On-Chain**: Glitch ([`0xbe8f6416...`](https://testnet.monadvision.com/tx/0xbe8f6416b389b4ae42dfea1dd05cd3fd6812eaa7c0a6a44b93d92104feb91073)), Toxic + badge `☠️ TOXIC` ([`0x3ca6bb4c...`](https://testnet.monadvision.com/tx/0x3ca6bb4c923a3613ad950750e7203658d8a9b56f953989964537e575aa45e116)), Frost + 3 petak beku ([`0x00352421...`](https://testnet.monadvision.com/tx/0x003524219940579a6df4ef5ed4a84e8202a608867c705da7937d1e496ce41db1)) • Klaim Pemenang `0.095 MON` ([`0x1eb7e9ea...`](https://testnet.monadvision.com/tx/0x1eb7e9eaaa0e40ebcad509e025b1d4617defbd072b69b2c0fa895b4a300a16f6)) • Sweep gas 100% pada P1 & P2. |
| **Suite 5** | **Live 3-Player Battleground Royale (Round #3, Pot `0.15 MON`, Podium `65/20/10%`)** | **PASS ✅** | **`FE-H6` Guest Guard** (`waitingBanner=true, noStartBtn=true`) • 3 Browser aktif bersamaan • Multi-Rival Target Switching: P1→P3 ([`0xb3e9f171...`](https://testnet.monadvision.com/tx/0xb3e9f171abb988413a59b202ab5d3e5878dd1f264f76d064b28c90fef1aa7784)) & P1→P2 ([`0x8ef49bc8...`](https://testnet.monadvision.com/tx/0x8ef49bc888ea461e265acfb32159aa4ceb034afd448ab13d3e85d2f41c46e63d)) • **Mid-Match KO Spectating (`FE-C2` & `FE-H5`)**: P3 KO saat ronde masih `ACTIVE` ([`0x60063a99...`](https://testnet.monadvision.com/tx/0x60063a99911ded8702a41875ba000a46f8fd63bc39c2df7341a4b3b84641a2e2)), banner spectating + hand locked + dead chip disabled • **3-Way Podium Claims via UI**: P1 `0.0975 MON` ([`0xd134714e...`](https://testnet.monadvision.com/tx/0xd134714e64dfff33bf872390d06bb86fcd0a9416607b98e6f73258ce4c537a41)), P2 `0.0300 MON` ([`0x78493173...`](https://testnet.monadvision.com/tx/0x78493173f4ef7d1eaf92c5de7ba442ce5884a6addb09a0d596280e13171bf4da)), P3 `0.0150 MON` ([`0xd5841d52...`](https://testnet.monadvision.com/tx/0xd5841d52b98ebadb6038ac773d2f01dfeff3644864550ceac435db9a1743ea59)) • Sweep gas 100% pada 3 browser. |
| **Suite 6** | **Sponsored Bounty Refund (Round #4) + Live Adversarial Regressions (Round #5) + Solvabilitas Vault 1-Wei** | **PASS ✅** | Sponsor `0.05 MON` Free Entry ([`0xacd28a63...`](https://testnet.monadvision.com/tx/0xacd28a63999011f54cab18ebef6f264640c34dbedbebad0d6c84e7cb8964dda5)) -> Cancel ([`0x8e87fa3c...`](https://testnet.monadvision.com/tx/0x8e87fa3c2ca96cef4d2f9785b9155d0154454782146cafe019819ade7ee9508d)) -> 100% Refund via Lobby UI ([`0x89f0c23e...`](https://testnet.monadvision.com/tx/0x89f0c23e5b7faaa5fb9e6cd089266de6346ce025f5513ac1cc9319506a27ce2e)) • **4/4 Live Adversarial Regressions REVERT tepat**: `C-SC-1` (`"Only game contract"`), `M-SC-1` (`"Weapons disabled in Zen mode"`), `C-FE-3` (`"Nothing to claim"`), **`C-1` post-timer `claimTimeout` (`"Round duration expired"`)** + `endRoundByTimer` ([`0x4b87c31c...`](https://testnet.monadvision.com/tx/0x4b87c31c0118185928206a40417eff6196bf67d73cc5481c13f3ac2616ed2377)) menobatkan P1 • **Vault Solvency EXACT 1-WEI**. |

---

## 6. Bukti Visual Live Browser (`https://monadian.vercel.app`)

### 6.1 Strict CSP, Live Privy Google Modal, Solo Mode & Hybrid Auto-Faucet (Suites 1–3)

![Live Privy Google Modal di monadian.vercel.app di bawah Strict CSP tanpa unsafe-inline](./assets/audit-e2e/01_privy_google_strict_csp.png)

![Solo Mode offline gameplay — Blossom Blast line clear dan skor 275 tanpa overflow](./assets/audit-e2e/02_solo_mode_gameplay.png)

![Hybrid Auto-Faucet Modal saat rate-limit 429 menampilkan 4 tautan faucet resmi Monad](./assets/audit-e2e/03_faucet_modal_fallback.png)

### 6.2 Live 1v1 VS Multi-Weapon Combat — Glitch, Toxic Badge, Frost Lock & Victory Claim (Suite 4)

![Browser P2 live menerima Glitch Stone beku dan Toxic Hand dengan badge ☠️ TOXIC pada Slot 2 Square 3x3](./assets/audit-e2e/04_vs_toxic_badge_and_weapons.png)

![Browser P1 live menerima Frost Lock: 3 petak beku L-cluster dan badge FROST LOCK AKTIF](./assets/audit-e2e/05_vs_frost_lock_impact.png)

![GameOverModal Victory Royale setelah klaim 0.095 MON (tanpa estimasi palsu pasca-klaim) + tombol Sweep Sisa Gas Session](./assets/audit-e2e/06_vs_victory_claim_and_sweep.png)

### 6.3 Live 3-Player Battleground Royale — Guest Guard, Multi-Target, Mid-Match KO Spectating & 3-Way Podium (Suite 5)

![HostArenaView pada browser tamu P2 (2/3 Pemain): tombol Start disembunyikan dan menampilkan Menunggu Host Memulai](./assets/audit-e2e/07_battleground_guest_lobby_guard.png)

![Live 3-Player Battleground pada browser P1: 2 chip rival (P2 & P3) dengan skor langsung, pemilihan target P3, tombol Klaim AFK, dan tembakan Glitch Stone](./assets/audit-e2e/08_battleground_3p_active_combat.png)

![Browser P3 setelah KO di tengah ronde saat Battleground masih ACTIVE: banner TERELIMINASI Menonton sisa pertarungan on-chain, chip P1 KO, dan seluruh slot bidak terkunci](./assets/audit-e2e/09_battleground_p3_spectating_ko.png)

![GameOverModal Victory Royale 3-Player Battleground setelah seluruh 3 pemain mengklaim Podium 65%/20%/10% dan tombol Sweep Gas Session](./assets/audit-e2e/10_battleground_podium_3way_claim.png)

### 6.4 Sponsored Bounty Free-Entry 100% Refund (Suite 6A)

![Lobby live menampilkan banner Refund Bounty Sponsor #4 (+0.0500 MON) dengan tombol TARIK BOUNTY](./assets/audit-e2e/11_sponsored_bounty_refund.png)

---

## 7. Verifikasi Solvabilitas Akhir Vault & Header Keamanan Live

### 7.1 Solvabilitas On-Chain Akurat Hingga 1 Wei (`MonadianVault` v2 & `MonadianGame` v2)

Total pot buy-in yang terselesaikan across seluruh ronde uji live (Round #1 `0.10 MON` + Round #2 `0.10 MON` + Round #3 `0.15 MON`) = **`0.3500 MON`** (+ Round #4 Sponsored `0.05 MON` 100% refunded tanpa potongan):

| Metrik On-Chain | Nilai Terukur | Rumus Eksak | Status |
| :--- | :---: | :---: | :---: |
| `address(MonadianVault).balance` | **`0.0070 MON`** | `totalActivePools + totalClaimable + communityTreasury` | **EXACT (0 wei drift) ✅** |
| `MonadianVault.totalActivePools()` | **`0 MON`** | Tidak ada pool menggantung | **EXACT ✅** |
| `MonadianVault.totalClaimable()` | **`0 MON`** | 100% hadiah & refund telah diklaim | **EXACT ✅** |
| `MonadianVault.communityTreasury()` | **`0.0070 MON`** | `2% × 0.35 MON` = `0.0070 MON` | **EXACT ✅** |
| `MonadianVault.totalBurned()` (`0x...dEaD`) | **`0.0105 MON`** | `3% × 0.35 MON` = `0.0105 MON` | **EXACT ✅** |
| `address(MonadianGame).balance` | **`0 MON`** | Game tidak pernah menyimpan MON | **EXACT ✅** |

### 7.2 HTTP Security Headers Produksi (`https://monadian.vercel.app`)
- `Content-Security-Policy`: `script-src 'self' https://challenges.cloudflare.com;` (tanpa `'unsafe-inline'`), `frame-ancestors 'none'`, `object-src 'none'`, `worker-src 'self' blob:`
- `Strict-Transport-Security`: `max-age=31536000; includeSubDomains`
- `X-Frame-Options`: `DENY`
- `X-Content-Type-Options`: `nosniff`
- `Referrer-Policy`: `strict-origin-when-cross-origin`
- `Permissions-Policy`: `camera=(self), microphone=(), geolocation=()`

---

## 8. Rekomendasi Pra-Mainnet

Sebelum meluncurkan ke Monad Mainnet dengan nilai pot MON riil yang tinggi:
1. **Commit-Reveal / VRF Seed (`M-1`):** Ganti seed sinkron `block.prevrandao` di `_startRound` dengan mekanisme acak tidak bias (VRF / commit-reveal).
2. **EIP-712 Session Key Binding (`M-2`):** Tambahkan tanda tangan bukti kepemilikan (proof-of-possession) dari session key saat registrasi untuk mencegah mempool squatting.
3. **Multisig `DEPLOYER` (`I-1`):** Gunakan Safe / multisig untuk alamat `DEPLOYER` yang mengontrol `withdrawTreasury`.
4. **Formal Verification:** Pertimbangkan verifikasi formal (Halmos / Certora) untuk persamaan konservasi `MonadianVault` bila TVL turnamen mencapai skala besar.
