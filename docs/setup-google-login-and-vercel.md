# Panduan Setup 2 Menit — Aktifkan Login Google (Privy) di `https://monadian.vercel.app`

Semua kode **Login Google + Wallet Otomatis (Embedded Wallet) + Auto-Claim Faucet 1.0 MON + Auto-Isi Gas Session Key** sudah selesai dibangun dan live di repo ini.

Kamu **hanya perlu 1x setup gratis** (tanpa kartu kredit, ~2 menit) untuk menghubungkan akun Google OAuth lewat **Privy** ke deployment Vercel **`https://monadian.vercel.app`**.

---

## Ringkasan Alur Setelah Setup Aktif

1. Pemain baru buka `https://monadian.vercel.app` -> klik **`Masuk dengan Google`**.
2. Pilih akun Gmail -> **Wallet EVM Monad otomatis terbuat** di belakang layar (non-custodial, ada tombol **`Backup Key`**).
3. Karena saldo awalnya `0.0000 MON`, Monadian **OTOMATIS langsung mengklaim `1.0 MON` gratis** dari Monad Testnet Faucet (dan otomatis membuka 4 faucet resmi cadangan jika sedang rate-limit).
4. Saat pemain membuat atau bergabung ke arena PvP, Monadian **OTOMATIS mengisi `+0.25 MON` gas Session Key** agar seluruh langkah di papan 8×8 berjalan **0-popup** (dan sisa gas bisa ditarik 100% kembali ke dompet utama setelah game selesai).

---

## Langkah 1 — Buat App Gratis di Privy Dashboard (~1 Menit)

1. Buka **[https://dashboard.privy.io](https://dashboard.privy.io/)** dan masuk pakai akun Google / email kamu.
2. Klik **`Create New App`** -> isi nama: **`Monadian`** -> klik **Create**.
3. **Aktifkan Login Google:**
   - Buka menu sidebar **`User management -> Authentication -> Socials`** (atau **`Login methods`**).
   - Aktifkan toggle **`Google`** -> **Save**.
   - *(Opsional tapi disarankan)* Aktifkan juga **`Email`** sebagai metode cadangan.
4. **Aktifkan Embedded Wallet Otomatis:**
   - Buka menu sidebar **`Embedded wallets`** (atau **`Wallet infrastructure -> Embedded wallets`**).
   - Pada bagian **Ethereum (EVM)**, aktifkan:
     - **`Automatically create embedded wallets on login`** -> pilih **`Users without wallets`**.
   - Klik **Save**.
5. **Daftarkan Domain Resmi Monadian (WAJIB agar OAuth tidak diblokir):**
   - Buka menu **`App settings -> Domains / Allowed Origins`** (atau **`Configuration -> App settings`**).
   - Tambahkan origin berikut:
     - `https://monadian.vercel.app`
     - `http://localhost:3000`
     - `http://localhost:5173`
   - Klik **Save**.
6. **Salin App ID:**
   - Buka menu **`App settings -> Basics`** (atau **`API keys`**).
   - Copy nilai **`App ID`** (formatnya mirip `cm...` atau `cl...`).
   - > **Catatan Keamanan:** Yang kita pakai di frontend **HANYA `App ID`** (public client ID). **JANGAN PERNAH** salin atau taruh `App Secret` di frontend atau commit ke Git!

---

## Langkah 2 — Pasang `VITE_PRIVY_APP_ID` di Vercel (~1 Menit)

> [!IMPORTANT]
> Pastikan kamu login ke **akun Vercel yang meng-host project `monadian` (`https://monadian.vercel.app`)** — terhubung ke repo GitHub `Faiz-abdurrachman/monadian`.
> *(Catatan: Vercel CLI lokal di laptop sebelumnya tercatat login ke akun lain yang berisi project `hima` & `jelajah-stellar`, jadi pastikan di browser kamu pilih akun Vercel yang memiliki project `monadian`.)*

1. Buka **[https://vercel.com/dashboard](https://vercel.com/dashboard)** -> pilih project **`monadian`**.
2. Masuk ke tab **`Settings`** -> menu kiri **`Environment Variables`**.
3. Tambahkan 1 variabel baru:
   - **Key:** `VITE_PRIVY_APP_ID`
   - **Value:** `<tempel Privy App ID kamu, mis. cmxxxxxxxxxxxxxxx>`
   - **Environments:** centang **`Production`** dan **`Preview`** (opsional **`Development`** juga).
4. Klik **`Save`**.
5. **Trigger Redeploy (WAJIB karena `VITE_*` dibake saat build Vite):**
   - Masuk ke tab **`Deployments`**.
   - Klik menu titik tiga (`•••`) pada deployment paling atas -> pilih **`Redeploy`** -> klik **`Redeploy`** (tanpa centang *Use existing Build Cache* agar env baru pasti terbaca).
   - Tunggu ~30 detik sampai status berubah menjadi **`Ready`**.

### Opsional: Jika Ingin Tes di Lokal (`http://localhost:3000`)
Buat file `web/.env.local` (file ini otomatis di-ignore oleh `.gitignore`, tidak akan ter-commit):
```env
VITE_PRIVY_APP_ID=<tempel_privy_app_id_kamu>
```
Lalu jalankan:
```bash
npm --prefix web run dev
```

---

## Langkah 3 — Checklist Verifikasi 30 Detik (Setelah Live Redeploy)

Buka **`https://monadian.vercel.app`** di browser (bisa coba di Incognito / HP tanpa MetaMask):

- [ ] Klik **`Masuk dengan Google`** -> pop-up Privy muncul -> pilih akun Gmail.
- [ ] Kembali ke Lobby -> kartu atas berubah menjadi **`Google • nama@gmail.com`** dengan alamat EVM `0x...` yang baru terbentuk otomatis.
- [ ] **Zero-Click Auto-Faucet:** Karena saldo awal `0.0000 MON`, dalam beberapa detik muncul notifikasi otomatis mengklaim `1.0 MON` gratis -> saldo berubah menjadi **`1.0000 MON`** (atau otomatis membuka modal 4 faucet cadangan bila endpoint sedang penuh).
- [ ] Tombol **`🔑 Backup Key`** muncul di bawah alamat (klik untuk memastikan modal ekspor private key Privy terbuka normal).
- [ ] Klik **`MAIN PVP`** -> buat arena `0.05 MON` -> gas Session Key **`+0.25 MON`** terisi otomatis -> siap main tanpa pop-up!

---

## Troubleshooting Cepat

| Gejala | Penyebab | Solusi |
| :--- | :--- | :--- |
| Klik `Masuk dengan Google` masih muncul toast *"Login Google siap aktif setelah VITE_PRIVY_APP_ID dipasang..."* | Env belum ter-bake ke bundle build Vercel | Pastikan nama Key persis **`VITE_PRIVY_APP_ID`**, centang **Production**, lalu **Redeploy** tanpa build cache. |
| Pop-up Google muncul error `Origin not allowed` / `Invalid redirect` | Domain belum didaftarkan di Privy | Tambahkan `https://monadian.vercel.app` di **Privy Dashboard -> App settings -> Allowed Origins** lalu simpan. |
| Auto-claim faucet memunculkan modal 4 link faucet | Endpoint faucet otomatis sedang mencapai batas rate-limit sementara | Normal! Klik **`Salin`** alamat wallet di modal -> klaim di `faucet.monad.xyz` / QuickNode / Alchemy -> klik **`Cek Ulang Saldo`**. |
| User ingin memindahkan wallet Google ke MetaMask | Butuh private key akun embedded | Klik tombol **`🔑 Backup Key`** di kartu Lobby -> ikuti verifikasi Privy untuk ekspor key secara aman. |
