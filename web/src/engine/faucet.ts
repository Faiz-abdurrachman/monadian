/**
 * Hybrid Monad Testnet Faucet Engine
 * - Jalur utama: 1-klik klaim otomatis via endpoint resmi agents.devnads.com/v1/faucet (CORS *).
 * - Proteksi Monad Async Execution: menunggu receipt + jeda aman 1.5 detik agar akun baru siap transaksi.
 * - Jalur cadangan terkurasi: 4 faucet Monad Testnet resmi bila endpoint otomatis sedang penuh / rate-limit.
 */

import { formatEther, isAddress, parseEther, type Address, type Hex } from 'viem';
import { monadTestnet } from '../abi/config';
import { publicClient } from './sessionKey';

export const MONAD_TESTNET_CHAIN_ID = 10143;
export const MONAD_AUTO_FAUCET_URL = 'https://agents.devnads.com/v1/faucet';
export const FAUCET_AUTO_CLAIM_THRESHOLD_MON = 0.05;
export const FAUCET_LOW_BALANCE_THRESHOLD_MON = 0.5;
export const FAUCET_MAX_ELIGIBLE_BALANCE_MON = 2.0;
export const FAUCET_COOLDOWN_MS = 60_000;
const MONAD_ASYNC_SETTLE_MS = 1_500;
const FAUCET_TIMEOUT_MS = 15_000;

export interface FallbackFaucetItem {
  id: string;
  name: string;
  url: string;
  badgeId: string;
  badgeEn: string;
  descId: string;
  descEn: string;
}

export const FALLBACK_MONAD_FAUCETS: readonly FallbackFaucetItem[] = [
  {
    id: 'monad-official',
    name: 'Monad Official Faucet',
    url: 'https://faucet.monad.xyz',
    badgeId: 'Resmi',
    badgeEn: 'Official',
    descId: 'Faucet utama dari Monad Foundation — tempel alamat wallet kamu.',
    descEn: 'Primary Monad Foundation faucet — paste your wallet address.',
  },
  {
    id: 'quicknode',
    name: 'QuickNode Monad Faucet',
    url: 'https://faucet.quicknode.com/monad/testnet',
    badgeId: 'Cepat',
    badgeEn: 'Fast',
    descId: 'Alternatif cepat tanpa setup rumit untuk Monad Testnet.',
    descEn: 'Fast alternative dispenser for Monad Testnet.',
  },
  {
    id: 'alchemy',
    name: 'Alchemy Monad Faucet',
    url: 'https://www.alchemy.com/faucets/monad-testnet',
    badgeId: 'Alternatif',
    badgeEn: 'Backup',
    descId: 'Alternatif stabil memakai akun Alchemy gratis.',
    descEn: 'Reliable backup using a free Alchemy account.',
  },
  {
    id: 'gaszip',
    name: 'Gas.zip Monad Refuel',
    url: 'https://www.gas.zip/faucet/monad',
    badgeId: 'Refuel',
    badgeEn: 'Refuel',
    descId: 'Alternatif komunitas untuk isi saldo testnet MON.',
    descEn: 'Community alternative to top up testnet MON.',
  },
] as const;

export type FaucetErrorCode =
  | 'INVALID_ADDRESS'
  | 'WRONG_CHAIN'
  | 'BALANCE_SUFFICIENT'
  | 'COOLDOWN'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'FAUCET_ERROR';

export interface FaucetClaimResult {
  ok: boolean;
  txHash?: Hex;
  amountMon?: string;
  newBalanceMon?: string;
  errorCode?: FaucetErrorCode;
  messageId: string;
  messageEn: string;
  shouldOpenFallback: boolean;
}

function getCooldownKey(address: string): string {
  return `monadian_faucet_last_claim_${address.toLowerCase()}`;
}

function getAutoAttemptKey(address: string): string {
  return `monadian_auto_faucet_attempted_${address.toLowerCase()}`;
}

export function hasAttemptedAutoFaucet(address: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return false;
    return window.sessionStorage.getItem(getAutoAttemptKey(address)) === '1';
  } catch {
    return false;
  }
}

export function markAutoFaucetAttempted(address: string): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(getAutoAttemptKey(address), '1');
    }
  } catch {}
}

export function getFaucetCooldownRemainingSec(address: string): number {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return 0;
    const raw = window.sessionStorage.getItem(getCooldownKey(address));
    if (!raw) return 0;
    const elapsed = Date.now() - Number(raw);
    if (!Number.isFinite(elapsed) || elapsed >= FAUCET_COOLDOWN_MS) return 0;
    return Math.ceil((FAUCET_COOLDOWN_MS - elapsed) / 1000);
  } catch {
    return 0;
  }
}

function recordFaucetClaimTimestamp(address: string): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(getCooldownKey(address), String(Date.now()));
    }
  } catch {}
}

export function isMonadTestnetActive(): boolean {
  return monadTestnet.id === MONAD_TESTNET_CHAIN_ID;
}

const inFlightClaims = new Map<string, Promise<FaucetClaimResult>>();

export async function claimMonadTestnetFaucet(address: string): Promise<FaucetClaimResult> {
  if (!address || !isAddress(address)) {
    return {
      ok: false,
      errorCode: 'INVALID_ADDRESS',
      messageId: 'Alamat wallet belum valid. Hubungkan Google atau Wallet Web3 terlebih dahulu.',
      messageEn: 'Invalid wallet address. Connect via Google or Web3 Wallet first.',
      shouldOpenFallback: false,
    };
  }

  const key = address.toLowerCase();
  const existing = inFlightClaims.get(key);
  if (existing) {
    return existing;
  }

  const task = executeClaimMonadTestnetFaucet(address as Address).finally(() => {
    inFlightClaims.delete(key);
  });
  inFlightClaims.set(key, task);
  return task;
}

async function executeClaimMonadTestnetFaucet(typedAddress: Address): Promise<FaucetClaimResult> {
  if (!isMonadTestnetActive()) {
    return {
      ok: false,
      errorCode: 'WRONG_CHAIN',
      messageId: 'Faucet otomatis hanya tersedia di Monad Testnet (Chain 10143).',
      messageEn: 'Auto-faucet is only available on Monad Testnet (Chain 10143).',
      shouldOpenFallback: false,
    };
  }

  // Guard 1: Cegah spam klaim bila saldo sudah cukup banyak (>= 2.0 MON)
  try {
    const currentWei = await publicClient.getBalance({ address: typedAddress });
    if (currentWei >= parseEther(String(FAUCET_MAX_ELIGIBLE_BALANCE_MON))) {
      const currentMon = Number(formatEther(currentWei)).toFixed(4);
      return {
        ok: false,
        errorCode: 'BALANCE_SUFFICIENT',
        newBalanceMon: formatEther(currentWei),
        messageId: `Saldo kamu sudah ${currentMon} MON — cukup banget untuk langsung main PvP!`,
        messageEn: `You already have ${currentMon} MON — plenty to jump straight into PvP!`,
        shouldOpenFallback: false,
      };
    }
  } catch {
    // Tetap lanjutkan ke request faucet bila cek saldo awal sementara lambat
  }

  // Guard 2: Cooldown 60 detik di sisi UI agar tidak langsung kena ban rate-limit IP
  const cooldownSec = getFaucetCooldownRemainingSec(typedAddress);
  if (cooldownSec > 0) {
    return {
      ok: false,
      errorCode: 'COOLDOWN',
      messageId: `Tunggu ${cooldownSec} detik lagi untuk klaim otomatis, atau pakai faucet cadangan di bawah.`,
      messageEn: `Please wait ${cooldownSec}s before auto-claiming again, or use a backup faucet below.`,
      shouldOpenFallback: true,
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FAUCET_TIMEOUT_MS);

  try {
    const response = await fetch(MONAD_AUTO_FAUCET_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        chainId: MONAD_TESTNET_CHAIN_ID,
        address: typedAddress,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    let payload: any = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (!response.ok) {
      const rawErrUnsanitized =
        typeof payload?.message === 'string'
          ? payload.message
          : typeof payload?.error === 'string'
          ? payload.error
          : `HTTP ${response.status}`;
      // Sanitasi pesan error pihak ketiga: hanya karakter ASCII aman cetak & maksimal 64 karakter
      const safeErr =
        rawErrUnsanitized.replace(/[^\x20-\x7E]/g, '').trim().slice(0, 64) || `HTTP ${response.status}`;

      const isRateLimited =
        response.status === 429 ||
        safeErr.toLowerCase().includes('rate') ||
        safeErr.toLowerCase().includes('limit') ||
        safeErr.toLowerCase().includes('already') ||
        safeErr.toLowerCase().includes('cooldown');

      if (isRateLimited) {
        recordFaucetClaimTimestamp(typedAddress);
      }

      return {
        ok: false,
        errorCode: isRateLimited ? 'RATE_LIMITED' : 'FAUCET_ERROR',
        messageId: isRateLimited
          ? 'Faucet otomatis sedang mencapai batas klaim sementara. Salin alamatmu & klaim lewat faucet resmi cadangan di bawah!'
          : `Faucet otomatis sedang sibuk (${safeErr}). Gunakan faucet cadangan di bawah ya!`,
        messageEn: isRateLimited
          ? 'Auto-faucet hit a temporary rate limit. Copy your address & claim via one of the official backup faucets below!'
          : `Auto-faucet is temporarily busy (${safeErr}). Please use a backup faucet below!`,
        shouldOpenFallback: true,
      };
    }

    const candidateHash = payload?.txHash || payload?.hash || payload?.transactionHash;
    const txHash =
      typeof candidateHash === 'string' && /^0x[0-9a-fA-F]{64}$/.test(candidateHash)
        ? (candidateHash as Hex)
        : undefined;

    recordFaucetClaimTimestamp(typedAddress);

    if (txHash) {
      await publicClient
        .waitForTransactionReceipt({ hash: txHash, timeout: 25_000 })
        .catch(() => null);
    }
    // Monad Async Execution rule (D=3 blocks): selalu beri jeda aman 1.5s meski txHash tidak dikirim payload
    await new Promise((resolve) => setTimeout(resolve, MONAD_ASYNC_SETTLE_MS));

    const updatedWei = await publicClient.getBalance({ address: typedAddress }).catch(() => 0n);
    const updatedMon = formatEther(updatedWei);
    const rawAmount =
      typeof payload?.amount === 'string' || typeof payload?.amount === 'number'
        ? String(payload.amount).trim()
        : '';
    const amountStr = /^\d{1,4}(\.\d{1,6})?$/.test(rawAmount) ? rawAmount : '1.0';

    return {
      ok: true,
      txHash,
      amountMon: amountStr,
      newBalanceMon: updatedMon,
      messageId: `🎉 Berhasil! +${amountStr} MON Testnet mendarat di wallet kamu! Siap main PvP!`,
      messageEn: `🎉 Success! +${amountStr} Testnet MON landed in your wallet! Ready for PvP!`,
      shouldOpenFallback: false,
    };
  } catch (err: any) {
    clearTimeout(timeoutId);
    const isAbort = err?.name === 'AbortError';
    return {
      ok: false,
      errorCode: 'NETWORK_ERROR',
      messageId: isAbort
        ? 'Koneksi ke faucet otomatis timeout. Salin alamat wallet kamu dan pakai faucet resmi di bawah!'
        : 'Gagal menghubungi faucet otomatis. Kamu tetap bisa klaim cepat lewat faucet resmi di bawah!',
      messageEn: isAbort
        ? 'Auto-faucet request timed out. Copy your wallet address and use an official backup faucet below!'
        : 'Could not reach the auto-faucet right now. You can still claim via the official backup faucets below!',
      shouldOpenFallback: true,
    };
  }
}
