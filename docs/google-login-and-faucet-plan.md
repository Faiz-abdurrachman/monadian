# Implementation Plan — Google Login (Embedded Wallet) + Hybrid Faucet Testnet Gratis

## Tujuan Utama
Membuat pemain pemula Web3 bisa langsung bermain **Monadian** di Monad Testnet (`10143`) dalam **< 15 detik tanpa install MetaMask dan tanpa catat seed phrase**, sekaligus mempertahankan jalur **Wallet Web3 klasik (MetaMask / Rabby)** secara penuh dan tanpa mengubah smart contract yang sudah terverifikasi (`exact_match`).

```mermaid
flowchart TD
    A["Buka monadian.vercel.app"] --> B{"Pilih Cara Masuk"}
    B -->|"Pemula Web3"| C["Masuk dengan Google (Privy)"]
    B -->|"User Web3 Lama"| D["Hubungkan Wallet (MetaMask / Rabby)"]
    C --> E["Embedded Wallet EVM Otomatis Terbuat (TEE + SSS)"]
    D --> F["Koneksi EIP-1193 window.ethereum"]
    E --> G["Bind Provider ke sessionEngine + Tampilkan Saldo MON"]
    F --> G
    G --> H{"Saldo Wallet < 0.5 MON?"}
    H -->|"Ya (User Baru)"| I["Muncul Banner: Klaim 1.0 MON Gratis"]
    H -->|"Tidak (>= 0.5 MON)"| M["Langsung Klik MAIN PVP / Scan QR Arena"]
    I --> J["Klik KLAIM FAUCET -> POST agents.devnads.com/v1/faucet"]
    J -->|"Sukses"| K["Tunggu Receipt + 1.5s Monad Async Settle -> Saldo +1.0 MON!"]
    J -->|"Gagal / Rate Limit"| L["Otomatis Buka Modal Faucet Cadangan (1-Klik Salin Alamat + 4 Link Faucet Resmi)"]
    K --> M
    L -->|"User Klaim Eksternal + Klik Cek Ulang Saldo"| M
```

---

## 1. Pilihan Teknologi & Pertimbangan Kritis

### 1.1 Dual-Auth: Privy (`@privy-io/react-auth`) + Classic Wallet (`window.ethereum`)
- **Kenapa Privy:**
  - Terdaftar resmi di `docs.monad.xyz` (Testnet `10143` & Mainnet `143`) dan kompatibel penuh dengan **React `18.3.1` + `viem 2.58` + Vite `8.4`** yang sudah dipakai Monadian.
  - Mendukung **`createOnLogin: 'users-without-wallets'`**: begitu user login Gmail, alamat wallet EVM permanen langsung terbentuk di belakang layar (non-custodial via TEE + Shamir Secret Sharing) dan bisa diekspor (`exportWallet()`) kapan saja.
  - **Super hemat kuota signature:** Karena `makeMove()` dan `fireWeapon()` di Monadian berjalan lewat **Scoped Ephemeral Session Key** lokal kita, 1 pertandingan PvP penuh hanya membutuhkan **1–3 signature** di wallet Google (bukan 30+ signature).
  - **Graceful fallback tanpa breaking CI:** Jika `VITE_PRIVY_APP_ID` belum diset (misalnya di lokal/fork/CI), aplikasi tetap berjalan 100% normal lewat wrapper `AuthBridgeProvider` tanpa crash.

### 1.2 Hybrid In-App Monad Testnet Faucet + Curated Fallback Modal
- **Jalur Utama (1-Klik Otomatis, 0 Server Cost, 0 Risiko Drain):**
  - Browser user langsung memanggil `POST https://agents.devnads.com/v1/faucet` (`{ chainId: 10143, address }`) — sudah diverifikasi mendukung CORS (`access-control-allow-origin: *`).
  - Memakai IP asli masing-masing user (tidak membebani satu IP server Vercel), tanpa perlu menyimpan *private key* dispenser di server.
  - **Proteksi Monad Async Execution:** Setelah `txHash` diterima, app menunggu receipt on-chain + **jeda aman 1.5 detik** sebelum mengaktifkan tombol PVP agar transaksi pertama akun baru tidak pernah gagal karena *3-block delayed state* Monad.
  - **Anti-Spam Ringan:** Hanya tampil menonjol jika saldo `< 0.5 MON`, menolak klaim otomatis jika saldo sudah `>= 2.0 MON`, dan menerapkan cooldown UI 60 detik.
- **Jalur Cadangan Otomatis (Bila Faucet Otomatis Penuh / Rate-Limit):**
  - Otomatis membuka **`FaucetModal`** dengan:
    1. **Kotak Alamat Wallet + Tombol `Salin Alamat` 1-Klik** (penting banget bagi user Google agar tidak bingung mencari alamat wallet mereka).
    2. **4 Link Faucet Monad Testnet Terkurasi** (`target="_blank" rel="noopener noreferrer"`):
       - **Monad Official Faucet** — `https://faucet.monad.xyz` *(Utama & Resmi Monad Foundation)*
       - **QuickNode Monad Testnet Faucet** — `https://faucet.quicknode.com/monad/testnet` *(Alternatif cepat)*
       - **Alchemy Monad Testnet Faucet** — `https://www.alchemy.com/faucets/monad-testnet` *(Alternatif akun Alchemy gratis)*
       - **Gas.zip Monad Refuel** — `https://www.gas.zip/faucet/monad` *(Alternatif refuel lintas-chain)*
    3. **Tombol `Cek Ulang Saldo`** untuk langsung memperbarui saldo MON setelah user klaim dari situs eksternal.

---

## 2. Rincian Perubahan Kode per File

> [!NOTE]
> **Smart Contract (`contracts/src/`):** **0 perubahan!** Kontrak live Monad Testnet (`MonadianGame`, `MonadianVault`, `MonadianCombat`) tetap utuh dan terverifikasi `exact_match`.

### A. Dependencies & Konfigurasi Build
1. **[`web/package.json`](../web/package.json)**
   - Install `@privy-io/react-auth` + npm `overrides` untuk `ws >= 8.23.0` dan `zod >= 4.6.7`.
   - Lolos `osv-scanner --lockfile=web/package-lock.json` (**0 CVE**).
2. **[`web/vite.config.ts`](../web/vite.config.ts)**
   - Pisahkan chunk `vendor-privy` agar initial load halaman tetap cepat.
3. **[`web/.env.example`](../web/.env.example)**
   - Tambahkan dokumentasi `VITE_PRIVY_APP_ID=` (public client ID, aman untuk frontend; tidak pernah commit rahasia).

### B. Abstraksi Wallet & Faucet Engine
4. **[`web/src/engine/sessionKey.ts`](../web/src/engine/sessionKey.ts)**
   - Tambah `customProvider` & `authMethod ('wallet' | 'google' | null)`.
   - Tambah `setExternalWallet(provider, address, method)` dan `clearExternalWallet()` agar transaksi utama (`createRound`, `joinRound`, `depositSponsorBounty`, `fundSessionKey`, `claimPrize`, `claimSponsorRefund`, `cancelRound`) otomatis memakai provider aktif — baik **Google Embedded Wallet** maupun **MetaMask/Rabby**.
   - Tambah `getMainWalletBalance(addr?)` untuk membaca saldo MON utama secara real-time.
5. **[`web/src/engine/faucet.ts`](../web/src/engine/faucet.ts)**
   - `claimMonadTestnetFaucet(address)` dengan validasi `isAddress`, cek saldo `< 2.0 MON`, timeout 15 detik, parsing error ramah ID/EN, `waitForTransactionReceipt` + 1.5s settle delay.
   - Daftar terkurasi `FALLBACK_MONAD_FAUCETS` (Official Monad, QuickNode, Alchemy, Gas.zip).

### C. Provider Auth & Komponen UI Ramah Pemula
6. **[`web/src/providers/AuthBridgeProvider.tsx`](../web/src/providers/AuthBridgeProvider.tsx)**
   - Membungkus app dengan `<PrivyProvider>` saat `VITE_PRIVY_APP_ID` tersedia (`loginMethods: ['google', 'email']`, `embeddedWallets: { ethereum: { createOnLogin: 'users-without-wallets' } }`, `defaultChain: monadTestnet`, `supportedChains: [monadTestnet]`).
   - Menyediakan hook `useMonadianAuth()`: `{ isPrivyConfigured, isGoogleAuthenticating, googleEmail, loginWithGoogle, logoutGoogle, exportGoogleWallet }`.
   - Otomatis menyinkronkan embedded wallet provider dari Privy ke `sessionEngine.setExternalWallet(...)` saat login sukses.
7. **[`web/src/components/FaucetModal.tsx`](../web/src/components/FaucetModal.tsx)**
   - Modal bilingual (ID/EN) menampilkan status klaim otomatis, tx link MonadVision bila berhasil, atau daftar 4 faucet cadangan + tombol **Salin Alamat 1-Klik** + tombol **Cek Ulang Saldo** bila faucet otomatis sedang padat/limit.
8. **[`web/src/components/LobbyLandingView.tsx`](../web/src/components/LobbyLandingView.tsx)**
   - **Saat Belum Terhubung (State B):** Tampilkan 2 tombol yang sangat jelas:
     - Utama: **`Masuk dengan Google`** *(badge "Otomatis Buat Wallet • Pemula")*
     - Sekunder: **`Hubungkan Wallet (MetaMask / Rabby)`**
   - **Saat Sudah Terhubung (State A):**
     - Tampilkan label metode login (`Google • user@gmail.com` atau `Wallet Web3`), alamat pendek + tombol Salin, **Saldo MON live** (`0.0000 MON` / `1.0000 MON`), tombol **`Backup Key`** (khusus user Google via `exportWallet()`), dan tombol **`Faucet`** (khusus Testnet `10143`).
     - Jika `mainBalanceMon < 0.5` di Testnet `10143`: tampilkan banner penyambutan **`Baru di Monad? Klaim 1.0 MON Gratis!`** dengan tombol **`KLAIM FAUCET`**.
9. **[`web/src/App.tsx`](../web/src/App.tsx) & [`web/src/main.tsx`](../web/src/main.tsx)**
   - Pasang `<AuthBridgeProvider>` di `main.tsx`.
   - Hubungkan state `mainBalanceMon`, `isClaimingFaucet`, `isFaucetModalOpen`, dan `handleClaimFaucet` di `App.tsx` (ikut refresh saldo setelah create/join/fund/claim/faucet).

### D. Keamanan & CSP Production
10. **[`vercel.json`](../vercel.json)**
    - Perbarui `Content-Security-Policy` secara ketat hanya untuk domain resmi Privy + Google Auth + Faucet:
      - `script-src`: tambah `https://challenges.cloudflare.com`
      - `child-src` & `frame-src`: `'self' https://auth.privy.io https://verify.walletconnect.com https://verify.walletconnect.org https://challenges.cloudflare.com`
      - `connect-src`: tambah `https://auth.privy.io https://*.rpc.privy.systems https://agents.devnads.com`
      - `img-src`: tambah `https://lh3.googleusercontent.com`
    - Pertahankan `frame-ancestors 'none'`, `object-src 'none'`, `HSTS`, `X-Frame-Options: DENY`, `nosniff`.

---

## 3. Prasyarat 2 Menit (Untuk Mengaktifkan Tombol Google di Live Vercel)

> [!TIP]
> **Panduan lengkap langkah-demi-langkah (termasuk checklist verifikasi & troubleshooting):** baca [**`docs/setup-google-login-and-vercel.md`**](./setup-google-login-and-vercel.md).

> [!IMPORTANT]
> Karena Google OAuth butuh App ID yang terikat ke domain `https://monadian.vercel.app`, siapkan 1 **Privy App ID gratis** (0 biaya, tidak perlu kartu kredit):
> 1. Buka **[dashboard.privy.io](https://dashboard.privy.io/)** -> login -> **Create New App** (nama: `Monadian`).
> 2. Di menu **Login Methods**: aktifkan **Google** (dan opsional **Email**).
> 3. Di menu **Embedded Wallets**: aktifkan **Ethereum -> Create automatically on login for users without wallets**.
> 4. Di menu **Domains / Allowed Origins**: tambahkan `https://monadian.vercel.app` dan `http://localhost:5173`.
> 5. Copy **App ID** (format `cm...` / `cl...`), lalu tambahkan ke **Vercel Dashboard -> Monadian -> Settings -> Environment Variables**:
>    - Key: `VITE_PRIVY_APP_ID`
>    - Value: `<app_id_kamu>` (untuk Production & Preview), lalu trigger Redeploy.

---

## 4. Verifikasi & Pengujian

1. **Security & Quality Gate (`bash scripts/security-check.sh --with-e2e`):**
   - Forge 51/51 PASS, Medusa 4/4 PASS, Slither 0 findings, Gitleaks 0 leaks, **OSV-Scanner 0 CVEs**, Vite production build PASS, Anvil Multi-Weapon E2E PASS.
2. **Automated Playwright Verification (Desktop `1280×800` & Mobile `390×844`):**
   - Dual-Login UI (`Masuk dengan Google` + `Hubungkan Wallet`), 0 horizontal overflow, bilingual ID/EN, 0 console error, **0 CSP violation**.
   - Regresi jalur Classic Wallet (MetaMask flow tetap 100% jalan).
   - **Hybrid Faucet — Skenario Sukses** (saldo `0 -> 1.0 MON` + link MonadVision + jeda settle 1.5s) **DAN Skenario Gagal/Rate-Limit** (otomatis menampilkan `FaucetModal` lengkap dengan 1-klik Copy Address + 4 link faucet cadangan + tombol Cek Ulang Saldo).
3. **PR + 8/8 CI Green + Live Vercel Rollout Check (`https://monadian.vercel.app`)**.
