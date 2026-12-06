/**
 * Monadian Scoped Ephemeral Session Key & Viem Client Engine (Monad-hardened)
 * - Ephemeral private key disimpan di sessionStorage / memory saja (tidak permanen di localStorage)
 *   dan langsung dihapus saat disconnect().
 * - Membaca konfigurasi, tangan deterministik (getHandPieces), state lawan, & Combat Inbox langsung dari Monad RPC.
 * - Estimasi gas ketat (+12% buffer) untuk kontrak dan explicit gas: 21000n untuk transfer native MON (billing gas_limit Monad).
 * - Antrean transaksi berurutan (sequential nonce queue) untuk keamanan aturan reserve balance (< 10 MON) Monad.
 * - Menggunakan Pull-Over-Push MonadianVault.claimPrize() nyata dan memverifikasi tx receipt.
 */

import {
  createPublicClient,
  createWalletClient,
  custom,
  encodePacked,
  fallback,
  formatEther,
  http,
  isAddress,
  keccak256,
  parseEther,
  parseEventLogs,
  zeroAddress,
  zeroHash,
  Address,
  Hex,
} from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { monadTestnet, CONTRACT_ADDRESSES, MONAD_RPC_URLS } from '../abi/config';
import MonadianGameArtifact from '../abi/MonadianGame.json';
import MonadianVaultArtifact from '../abi/MonadianVault.json';
import MonadianCombatArtifact from '../abi/MonadianCombat.json';

const SESSION_KEY_STORAGE = 'monadian_ephemeral_session_key';
const USER_ADDRESS_STORAGE = 'monadian_user_address';
const AUTH_METHOD_STORAGE = 'monadian_auth_method';
const NATIVE_TRANSFER_GAS = 21000n;
const MONAD_RESERVE_SETTLE_MS = 1_500;
const MONAD_RESERVE_THRESHOLD_WEI = 10_000_000_000_000_000_000n; // 10 MON
const TOTAL_PIECES = 19n;

// Gunakan pool RPC resmi Monad (Foundation + Ankr + MonadInfra) tanpa JSON-RPC batch array
// agar tidak terkena cap ketat 5 batches/s, sementara Multicall3 tetap menggabungkan readContract ke 1 eth_call.
const resilientTransport =
  MONAD_RPC_URLS.length > 1
    ? fallback(
        MONAD_RPC_URLS.map((url) =>
          http(url, {
            retryCount: 1,
            retryDelay: 250,
            timeout: 12_000,
          })
        ),
        { rank: false, retryCount: 2, retryDelay: 350 }
      )
    : http(MONAD_RPC_URLS[0], {
        retryCount: 3,
        retryDelay: 350,
        timeout: 12_000,
      });

const sessionRpcTransport = resilientTransport;

export const publicClient = createPublicClient({
  chain: monadTestnet,
  ...(monadTestnet.id === 10143 ? { batch: { multicall: { wait: 25 } } } : {}),
  transport: resilientTransport,
  pollingInterval: 350,
});

export interface SessionKeyState {
  address: Address;
  isRegistered: boolean;
}

export interface OnChainRoundInfo {
  roundId: bigint;
  creator: Address;
  entryFeeWei: bigint;
  entryFeeMon: string;
  maxPlayers: number;
  durationSeconds: number;
  weaponsEnabled: boolean;
  winnerTakesAll: boolean;
  status: number; // 0=IDLE, 1=MATCHMAKING, 2=ACTIVE, 3=COMPLETED, 4=CANCELLED
  players: Address[];
  prizePoolWei: bigint;
  prizePoolMon: string;
}

export interface OnChainPlayerState {
  board: bigint;
  mana: number;
  score: number;
  handCycle: number;
  comboStreak: number;
  usedPiecesMask: number;
  koBadges: number;
  lastMoveTimestamp: number;
  isAlive: boolean;
  finishRank: number;
}

export const AttackTypeCode = {
  GLITCH_STONE: 0,
  TOXIC_HAND: 1,
  FROST_LOCK: 2,
} as const;

export type AttackTypeValue = (typeof AttackTypeCode)[keyof typeof AttackTypeCode];

export interface OnChainInboxStatus {
  stones: bigint;
  toxicCharges: number;
  frostActive: boolean;
}

export interface OnChainRoundSnapshot {
  status: number;
  champion: Address;
  startTime: number;
  durationSeconds: number;
  weaponsEnabled: boolean;
  winnerTakesAll: boolean;
  blockNumber: number;
  blockTimestamp: number;
  roundSeed: Hex | null;
  players: Address[];
  selfState: OnChainPlayerState;
  selfHand: { pieces: number[]; used: boolean[]; roundSeed: Hex | null };
  effectiveToxicMask: number;
  pendingInbox: bigint;
  pendingToxicCharges: number;
  pendingFrostActive: boolean;
  rivalStates: Record<string, OnChainPlayerState>;
  rivalInboxes: Record<string, bigint>;
  rivalInboxStatuses: Record<string, OnChainInboxStatus>;
}

/**
 * Menurunkan ID bidak (0..18) 1:1 identik dengan MonadianPieces.getDeterministicPiece on-chain
 * sehingga 3 bidak cycle berikutnya bisa langsung muncul dalam 0ms tanpa menunggu antrean RPC.
 */
export function deriveDeterministicPiece(
  roundSeed: Hex,
  player: Address,
  handCycle: number,
  slotIndex: number
): number {
  const packed = encodePacked(
    ['bytes32', 'address', 'uint16', 'uint8'],
    [roundSeed, player, handCycle & 0xffff, slotIndex & 0xff]
  );
  return Number(BigInt(keccak256(packed)) % TOTAL_PIECES);
}

export function deriveDeterministicHand(
  roundSeed: Hex,
  player: Address,
  handCycle: number
): number[] {
  return [
    deriveDeterministicPiece(roundSeed, player, handCycle, 0),
    deriveDeterministicPiece(roundSeed, player, handCycle, 1),
    deriveDeterministicPiece(roundSeed, player, handCycle, 2),
  ];
}

// In-memory fallback untuk ephemeral key (hilang otomatis saat tab ditutup)
let memorySessionKey: Hex | null = null;
let memoryUserAddress: Address | null = null;
let memoryAuthMethod: WalletAuthMethod | null = null;

function safeSessionGet(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage.getItem(key);
    }
  } catch (e) {
    console.warn('sessionStorage not accessible, using memory fallback:', e);
  }
  if (key === SESSION_KEY_STORAGE) return memorySessionKey;
  if (key === AUTH_METHOD_STORAGE) return memoryAuthMethod;
  return memoryUserAddress;
}

function safeSessionSet(key: string, value: string): void {
  if (key === SESSION_KEY_STORAGE) {
    memorySessionKey = value as Hex;
  } else if (key === USER_ADDRESS_STORAGE) {
    memoryUserAddress = value as Address;
  } else if (key === AUTH_METHOD_STORAGE) {
    memoryAuthMethod = value as WalletAuthMethod;
  }
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(key, value);
    }
  } catch (e) {
    console.warn('sessionStorage setItem blocked, keeping in memory:', e);
  }
}

function safeSessionRemove(key: string): void {
  if (key === SESSION_KEY_STORAGE) memorySessionKey = null;
  if (key === USER_ADDRESS_STORAGE) memoryUserAddress = null;
  if (key === AUTH_METHOD_STORAGE) memoryAuthMethod = null;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(key);
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {}
}

function normalizePlayerState(raw: any): OnChainPlayerState {
  return {
    board: BigInt(raw?.board ?? raw?.[0] ?? 0n),
    mana: Number(raw?.mana ?? raw?.[1] ?? 0),
    score: Number(raw?.score ?? raw?.[2] ?? 0),
    handCycle: Number(raw?.handCycle ?? raw?.[3] ?? 0),
    comboStreak: Number(raw?.comboStreak ?? raw?.[4] ?? 0),
    usedPiecesMask: Number(raw?.usedPiecesMask ?? raw?.[5] ?? 0),
    koBadges: Number(raw?.koBadges ?? raw?.[6] ?? 0),
    lastMoveTimestamp: Number(raw?.lastMoveTimestamp ?? raw?.[7] ?? 0),
    isAlive: Boolean(raw?.isAlive ?? raw?.[8] ?? false),
    finishRank: Number(raw?.finishRank ?? raw?.[9] ?? 0),
  };
}

/**
 * Hitung bitmask 3-bit slot tangan yang dikutuk Toxic Hand (1:1 dengan MonadianGame._computeEffectiveToxicMask).
 */
export function computeEffectiveToxicMask(
  usedMask: number,
  storedToxicMask: number,
  pendingToxicCharges: number
): number {
  let mask = storedToxicMask & (~usedMask & 0x07);
  let remaining = pendingToxicCharges;
  for (let i = 0; i < 3 && remaining > 0; i++) {
    const slotBit = 1 << i;
    if ((usedMask & slotBit) === 0 && (mask & slotBit) === 0) {
      mask |= slotBit;
      remaining--;
    }
  }
  return mask;
}

/**
 * Hitung jumlah bit aktif (popcount) pada uint64 board untuk metrik beban papan lawan yang akurat.
 */
export function countBoardBits(board: bigint): number {
  let b = board;
  let count = 0;
  while (b > 0n) {
    count += Number(b & 1n);
    b >>= 1n;
  }
  return count;
}

function isDeterministicContractError(err: any): boolean {
  const msg = String(err?.shortMessage || err?.message || err?.cause?.reason || '').toLowerCase();
  if (msg.includes('seed not ready')) {
    return false;
  }

  const walked =
    typeof err?.walk === 'function'
      ? err.walk((e: any) => {
          const n = String(e?.name || '');
          return (
            n.includes('ContractFunctionRevertedError') ||
            n.includes('ExecutionRevertedError') ||
            n.includes('InsufficientFundsError')
          );
        })
      : null;
  if (walked) return true;

  const name = String(err?.name || err?.cause?.name || '');
  if (
    name.includes('ContractFunctionRevertedError') ||
    name.includes('ExecutionRevertedError') ||
    name.includes('InsufficientFundsError')
  ) {
    return true;
  }
  return (
    msg.includes('reverted') ||
    msg.includes('insufficient funds') ||
    msg.includes('collision detected') ||
    msg.includes('round duration expired') ||
    msg.includes('round still in progress') ||
    msg.includes('round not open') ||
    msg.includes('target not timed out') ||
    msg.includes('target toxic inbox full') ||
    msg.includes('weapons disabled') ||
    msg.includes('insufficient mana') ||
    msg.includes('not in matchmaking') ||
    msg.includes('matchmaking timed out') ||
    msg.includes('not a participant') ||
    msg.includes('already joined') ||
    msg.includes('lobby is full') ||
    msg.includes('only creator') ||
    msg.includes('not authorized') ||
    msg.includes('nothing to claim') ||
    msg.includes('no sponsor deposit') ||
    msg.includes('player eliminated') ||
    msg.includes('piece slot already used') ||
    msg.includes('piece out of') ||
    msg.includes('invalid session') ||
    msg.includes('cannot attack self')
  );
}

const SESSION_RECEIPT_TIMEOUT_MS = 12_000;
const MAIN_RECEIPT_TIMEOUT_MS = 25_000;
const FEE_CACHE_TTL_MS = 4_000;

let cachedTightFees: {
  maxFeePerGas: bigint;
  maxPriorityFeePerGas: bigint;
  fetchedAt: number;
} | null = null;

/**
 * Monad mengenakan biaya gas berdasarkan gas_limit (bukan gas_used) dengan min base fee 100 gwei.
 * Estimasi gas ketat (+8% buffer + cushion terukur bila diperlukan) mencegah overpaying maupun
 * fallback gas MetaMask/Privy yang membengkak. Tidak pernah mengembalikan undefined agar tidak ada
 * transaksi tanpa batas gas eksplisit yang dikirim ke jaringan Monad.
 */
async function estimateTightGas(params: {
  address: Address;
  abi: readonly unknown[];
  functionName: string;
  args?: readonly unknown[];
  account: Address;
  value?: bigint;
  extraCushion?: bigint;
  retryOnSlotLag?: boolean;
}): Promise<bigint> {
  const { extraCushion = 0n, retryOnSlotLag = false, ...contractParams } = params;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const est = await publicClient.estimateContractGas(contractParams as any);
      return est + (est * 8n) / 100n + extraCushion;
    } catch (err: any) {
      const msg = String(err?.shortMessage || err?.message || err?.cause?.reason || '').toLowerCase();
      const isTransientSlotLag =
        retryOnSlotLag &&
        attempt === 0 &&
        (msg.includes('piece slot already used') || msg.includes('collision detected'));
      if (!isTransientSlotLag && (isDeterministicContractError(err) || attempt === 1)) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, isTransientSlotLag ? 400 : 300));
    }
  }
  throw new Error('Gagal mengestimasi gas on-chain secara aman');
}

/**
 * Menghitung EIP-1559 fee cap ketat khusus Monad (max base fee step = 1/28 = 3.57%/blok).
 * Menggunakan 1.15x gasPrice + 2 gwei dengan cache 4 detik sehingga mengurangi 1 RPC round-trip
 * per langkah tanpa risiko underpriced (1.15x mencakup >4 blok lonjakan maksimum berturut-turut).
 */
async function estimateTightFees(forceRefresh = false): Promise<{
  maxFeePerGas?: bigint;
  maxPriorityFeePerGas?: bigint;
}> {
  if (!forceRefresh && cachedTightFees && Date.now() - cachedTightFees.fetchedAt < FEE_CACHE_TTL_MS) {
    return {
      maxFeePerGas: cachedTightFees.maxFeePerGas,
      maxPriorityFeePerGas: cachedTightFees.maxPriorityFeePerGas,
    };
  }
  try {
    const gasPrice = await publicClient.getGasPrice();
    const maxPriorityFeePerGas = 2_000_000_000n; // 2 gwei
    const maxFeePerGas = (gasPrice * 115n) / 100n + maxPriorityFeePerGas;
    cachedTightFees = { maxFeePerGas, maxPriorityFeePerGas, fetchedAt: Date.now() };
    return { maxFeePerGas, maxPriorityFeePerGas };
  } catch {
    return {};
  }
}

export type WalletAuthMethod = 'wallet' | 'google';

export class SessionKeyManager {
  private sessionAccount: ReturnType<typeof privateKeyToAccount> | null = null;
  private userAddress: Address | null = null;
  private customProvider: any | null = null;
  private authMethod: WalletAuthMethod | null = null;
  private registeredRounds: Set<string> = new Set();
  // Antrean sekuensial untuk mencegah bentrok nonce & throttle reserve balance (< 10 MON) Monad
  private sessionTxQueue: Promise<unknown> = Promise.resolve();
  private inFlightSessionTxCount = 0;
  private mutationSeq = 0;
  private lastMainTxAt = 0;
  private lastSessionTxAt = 0;
  private lastConfirmedBlock = 0;
  private nextSessionNonce: number | null = null;
  private cachedSessionBalance: {
    address: Address;
    wei: bigint;
    fetchedAt: number;
    movesSinceFetch: number;
  } | null = null;

  constructor() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(SESSION_KEY_STORAGE);
      }
    } catch {}

    try {
      const savedMethod = safeSessionGet(AUTH_METHOD_STORAGE);
      if (savedMethod === 'google' || savedMethod === 'wallet') {
        this.authMethod = savedMethod;
      }
      this.loadOrCreateSessionKey();
    } catch (e) {
      console.warn('SessionKeyManager startup fallback:', e);
    }
  }

  public hasPendingSessionTx(): boolean {
    return this.inFlightSessionTxCount > 0;
  }

  public getMutationSeq(): number {
    return this.mutationSeq;
  }

  public getLastConfirmedBlock(): number {
    return this.lastConfirmedBlock;
  }

  private async getFastSessionBalance(sessionAddr: Address, minSafeFloorWei: bigint): Promise<bigint> {
    const cache = this.cachedSessionBalance;
    if (
      cache &&
      cache.address.toLowerCase() === sessionAddr.toLowerCase() &&
      Date.now() - cache.fetchedAt < 8_000 &&
      cache.movesSinceFetch < 4 &&
      cache.wei >= minSafeFloorWei
    ) {
      return cache.wei;
    }
    const wei = await publicClient.getBalance({ address: sessionAddr });
    this.cachedSessionBalance = {
      address: sessionAddr,
      wei,
      fetchedAt: Date.now(),
      movesSinceFetch: 0,
    };
    return wei;
  }

  private deductCachedSessionBalance(sessionAddr: Address, spentWei: bigint): void {
    if (
      this.cachedSessionBalance &&
      this.cachedSessionBalance.address.toLowerCase() === sessionAddr.toLowerCase()
    ) {
      this.cachedSessionBalance.wei =
        this.cachedSessionBalance.wei > spentWei ? this.cachedSessionBalance.wei - spentWei : 0n;
      this.cachedSessionBalance.movesSinceFetch += 1;
    }
  }

  private async getMonotonicSessionNonce(sessionAddr: Address): Promise<number> {
    const rpcNonce = await publicClient.getTransactionCount({
      address: sessionAddr,
      blockTag: 'pending',
    });
    const chosen =
      this.nextSessionNonce !== null ? Math.max(rpcNonce, this.nextSessionNonce) : rpcNonce;
    return chosen;
  }

  private async waitReserveBalanceSettle(
    lastTxAt: number,
    senderAddress?: Address | null,
    outgoingValueWei: bigint = 0n
  ): Promise<void> {
    if (lastTxAt <= 0) return;
    const elapsed = Date.now() - lastTxAt;
    if (elapsed >= MONAD_RESERVE_SETTLE_MS) return;
    // Hanya lewati jeda k=3 blok bila saldo pasca-transaksi tetap aman di atas batas reserve 10 MON
    if (senderAddress) {
      const bal = await publicClient.getBalance({ address: senderAddress }).catch(() => 0n);
      const safeFloor = MONAD_RESERVE_THRESHOLD_WEI + outgoingValueWei + 100_000_000_000_000_000n;
      if (bal >= safeFloor) return;
    }
    await new Promise((resolve) => setTimeout(resolve, MONAD_RESERVE_SETTLE_MS - elapsed));
  }

  public loadOrCreateSessionKey(): SessionKeyState {
    let storedKey = safeSessionGet(SESSION_KEY_STORAGE) as Hex | null;
    if (!storedKey || !/^0x[0-9a-fA-F]{64}$/.test(storedKey)) {
      storedKey = generatePrivateKey();
      safeSessionSet(SESSION_KEY_STORAGE, storedKey);
    }

    this.sessionAccount = privateKeyToAccount(storedKey);
    return {
      address: this.sessionAccount.address,
      isRegistered: this.registeredRounds.size > 0,
    };
  }

  public getSessionAddress(): Address | null {
    return this.sessionAccount ? this.sessionAccount.address : null;
  }

  public getUserAddress(): Address | null {
    if (!this.userAddress) {
      const stored = safeSessionGet(USER_ADDRESS_STORAGE);
      if (stored && isAddress(stored)) {
        this.userAddress = stored as Address;
      }
    }
    return this.userAddress;
  }

  public getAuthMethod(): WalletAuthMethod | null {
    if (this.authMethod) return this.authMethod;
    const saved = safeSessionGet(AUTH_METHOD_STORAGE);
    if (saved === 'google' || saved === 'wallet') {
      this.authMethod = saved;
      return saved;
    }
    return this.getUserAddress() ? 'wallet' : null;
  }

  /**
   * Mengikat EIP-1193 provider eksternal (mis. Embedded Wallet dari Login Google via Privy)
   * agar seluruh transaksi utama (createRound, joinRound, fundSessionKey, claimPrize) berjalan mulus.
   */
  public setExternalWallet(provider: any, address: Address, method: WalletAuthMethod = 'google'): void {
    this.customProvider = provider;
    this.userAddress = address;
    this.authMethod = method;
    safeSessionSet(USER_ADDRESS_STORAGE, address);
    safeSessionSet(AUTH_METHOD_STORAGE, method);
    if (!this.sessionAccount) {
      this.loadOrCreateSessionKey();
    }
  }

  public clearExternalWallet(): void {
    this.customProvider = null;
    if (this.authMethod === 'google') {
      this.authMethod = null;
      this.userAddress = null;
      safeSessionRemove(USER_ADDRESS_STORAGE);
      safeSessionRemove(AUTH_METHOD_STORAGE);
    }
  }

  /**
   * Sinkronisasi pergantian akun pada injected wallet (accountsChanged) tanpa mengganggu sesi Google.
   */
  public syncInjectedAccount(nextAddress: Address | null): void {
    if (this.authMethod === 'google') return;
    if (!nextAddress) {
      this.userAddress = null;
      this.authMethod = null;
      this.registeredRounds.clear();
      safeSessionRemove(USER_ADDRESS_STORAGE);
      safeSessionRemove(AUTH_METHOD_STORAGE);
      return;
    }
    this.userAddress = nextAddress;
    this.authMethod = 'wallet';
    safeSessionSet(USER_ADDRESS_STORAGE, nextAddress);
    safeSessionSet(AUTH_METHOD_STORAGE, 'wallet');
  }

  private getActiveEthereumProvider(): any | null {
    if (this.customProvider) return this.customProvider;
    // Jangan fallback diam-diam ke window.ethereum jika user memilih login Google (tunggu Privy hydrate)
    if (this.getAuthMethod() === 'google') return null;
    if (typeof window !== 'undefined' && (window as unknown as { ethereum?: any }).ethereum) {
      return (window as unknown as { ethereum: any }).ethereum;
    }
    return null;
  }

  public disconnect(): void {
    this.customProvider = null;
    this.authMethod = null;
    this.userAddress = null;
    this.sessionAccount = null;
    this.registeredRounds.clear();
    this.lastMainTxAt = 0;
    this.lastSessionTxAt = 0;
    this.lastConfirmedBlock = 0;
    this.nextSessionNonce = null;
    this.cachedSessionBalance = null;
    safeSessionRemove(USER_ADDRESS_STORAGE);
    safeSessionRemove(AUTH_METHOD_STORAGE);
    safeSessionRemove(SESSION_KEY_STORAGE);
  }

  public async connectWallet(): Promise<Address> {
    if (typeof window === 'undefined' || !(window as unknown as { ethereum?: unknown }).ethereum) {
      throw new Error('Web3 Wallet tidak terdeteksi. Silakan buka di browser MetaMask Mobile.');
    }

    const ethereum = (window as unknown as { ethereum: any }).ethereum;

    let accounts: string[] = [];
    try {
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Waktu koneksi habis. Buka pop-up MetaMask untuk menyetujui.')), 8000)
      );

      const reqPromise = ethereum.request({ method: 'eth_requestAccounts' });
      accounts = (await Promise.race([reqPromise, timeoutPromise])) as string[];
    } catch (err: any) {
      const existing = (await ethereum.request({ method: 'eth_accounts' }).catch(() => [])) as string[];
      if (existing && existing.length > 0) {
        accounts = existing;
      } else {
        throw err;
      }
    }

    if (!accounts || accounts.length === 0 || !isAddress(accounts[0])) {
      throw new Error('Tidak ada akun MetaMask yang dipilih.');
    }

    const account = accounts[0] as Address;
    this.customProvider = null;
    this.authMethod = 'wallet';
    this.userAddress = account;
    safeSessionSet(USER_ADDRESS_STORAGE, account);
    safeSessionSet(AUTH_METHOD_STORAGE, 'wallet');

    if (!this.sessionAccount) {
      this.loadOrCreateSessionKey();
    }

    await this.switchOrAddMonadChain().catch((e) => {
      console.info('Switch Monad chain info:', e?.message || e);
    });

    return account;
  }

  public async switchOrAddMonadChain(): Promise<boolean> {
    const ethereum = this.getActiveEthereumProvider();
    if (!ethereum) {
      return false;
    }

    const currentChainHex = await ethereum.request?.({ method: 'eth_chainId' }).catch(() => null);
    if (currentChainHex && parseInt(currentChainHex, 16) === monadTestnet.id) {
      return true;
    }

    try {
      await ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: `0x${monadTestnet.id.toString(16)}` }],
      });
      return true;
    } catch (switchError: any) {
      const isUnrecognized =
        switchError?.code === 4902 ||
        switchError?.data?.originalError?.code === 4902 ||
        switchError?.cause?.code === 4902 ||
        switchError?.message?.includes('4902') ||
        switchError?.message?.toLowerCase().includes('unrecognized');

      if (isUnrecognized) {
        await ethereum.request({
          method: 'wallet_addEthereumChain',
          params: [
            {
              chainId: `0x${monadTestnet.id.toString(16)}`,
              chainName: 'Monad Testnet',
              nativeCurrency: {
                name: 'Monad',
                symbol: 'MON',
                decimals: 18,
              },
              rpcUrls: ['https://testnet-rpc.monad.xyz'],
              blockExplorerUrls: ['https://testnet.monadvision.com'],
            },
          ],
        });
        return true;
      }
      throw switchError;
    }
  }

  private async getConnectedWalletClient() {
    if (!this.userAddress) {
      await this.connectWallet();
    }
    const provider = this.getActiveEthereumProvider();
    if (!provider) {
      throw new Error('Provider wallet tidak aktif. Silakan hubungkan kembali lewat Google atau Wallet Web3.');
    }
    await this.switchOrAddMonadChain().catch(() => false);
    return createWalletClient({
      account: this.userAddress!,
      chain: monadTestnet,
      transport: custom(provider),
    });
  }

  // --- MAIN WALLET & SESSION KEY GAS TOP-UP / SWEEP (Monad explicit gas: 21000n) ---

  public async getMainWalletBalance(addr?: Address): Promise<{ wei: bigint; mon: string }> {
    const target = addr ?? this.getUserAddress();
    if (!target) {
      return { wei: 0n, mon: '0' };
    }
    const wei = await publicClient.getBalance({ address: target });
    return { wei, mon: formatEther(wei) };
  }

  public async getSessionBalance(): Promise<{ wei: bigint; mon: string }> {
    if (!this.sessionAccount) {
      this.loadOrCreateSessionKey();
    }
    const addr = this.sessionAccount!.address;
    const wei = await publicClient.getBalance({ address: addr });
    this.cachedSessionBalance = {
      address: addr,
      wei,
      fetchedAt: Date.now(),
      movesSinceFetch: 0,
    };
    return { wei, mon: formatEther(wei) };
  }

  /**
   * Mengisi saldo gas kecil ke ephemeral session key (explicit gas: 21000n sesuai aturan gas_limit Monad).
   * Menjaga aturan Reserve Balance (< 10 MON, k=3 blok) dan Async Execution (D=3 blok untuk saldo rendah).
   */
  public async fundSessionKey(amountMon: string = '0.25'): Promise<Hex> {
    if (!this.sessionAccount) {
      this.loadOrCreateSessionKey();
    }
    const walletClient = await this.getConnectedWalletClient();
    const sessionAddr = this.sessionAccount!.address;
    const value = parseEther(amountMon);
    const [preSessionBal] = await Promise.all([
      publicClient.getBalance({ address: sessionAddr }).catch(() => 0n),
      this.waitReserveBalanceSettle(this.lastMainTxAt, this.userAddress, value),
    ]);

    const hash = await walletClient.sendTransaction({
      to: sessionAddr,
      value,
      gas: NATIVE_TRANSFER_GAS,
    });

    const receipt = await publicClient.waitForTransactionReceipt({
      hash,
      timeout: MAIN_RECEIPT_TIMEOUT_MS,
    });
    this.lastMainTxAt = Date.now();
    this.cachedSessionBalance = null;
    if (receipt.status !== 'success') {
      throw new Error('Top-up gas session key gagal di on-chain');
    }

    // Jika session key sebelumnya kosong/debu (< 0.06 MON), tunggu settle Async Execution Monad (D=3 blok)
    if (preSessionBal < parseEther('0.06')) {
      await new Promise((resolve) => setTimeout(resolve, MONAD_RESERVE_SETTLE_MS));
    }
    return hash;
  }

  /**
   * Menarik sisa gas dari ephemeral session key kembali ke dompet utama (explicit gas: 21000n).
   * Masuk antrean sequential sessionTxQueue + jeda reserve balance agar tidak bentrok dengan makeMove terakhir.
   */
  public async sweepSessionKeyGas(): Promise<Hex> {
    if (!this.sessionAccount) {
      throw new Error('Session key tidak aktif');
    }
    const target = this.getUserAddress();
    if (!target) {
      throw new Error('Hubungkan dompet utama terlebih dahulu untuk menerima sisa gas.');
    }

    return this.enqueueSessionTx(async () => {
      if (!this.sessionAccount) {
        throw new Error('Session key tidak aktif');
      }
      const sessionAddr = this.sessionAccount.address;
      // Sweep selalu mengosongkan akun di bawah 10 MON -> wajib tunggu k=3 blok (emptying tx)
      await this.waitReserveBalanceSettle(this.lastSessionTxAt, sessionAddr, MONAD_RESERVE_THRESHOLD_WEI);

      const [balance, gasPrice, nonce] = await Promise.all([
        publicClient.getBalance({ address: sessionAddr }),
        publicClient.getGasPrice(),
        this.getMonotonicSessionNonce(sessionAddr),
      ]);

      const maxPriorityFeePerGas = 2_000_000_000n; // 2 gwei
      const maxFeePerGas = gasPrice + (gasPrice * 20n) / 100n + maxPriorityFeePerGas;
      const feeReserve = NATIVE_TRANSFER_GAS * maxFeePerGas;

      if (balance <= feeReserve) {
        throw new Error('Saldo sisa gas terlalu kecil untuk menutup biaya transfer 21.000 gas.');
      }

      const sendValue = balance - feeReserve;
      const sessionWalletClient = createWalletClient({
        account: this.sessionAccount,
        chain: monadTestnet,
        transport: sessionRpcTransport,
      });

      try {
        const hash = await sessionWalletClient.sendTransaction({
          to: target,
          value: sendValue,
          gas: NATIVE_TRANSFER_GAS,
          nonce,
          maxFeePerGas,
          maxPriorityFeePerGas,
        });
        this.nextSessionNonce = nonce + 1;

        const receipt = await publicClient.waitForTransactionReceipt({
          hash,
          timeout: SESSION_RECEIPT_TIMEOUT_MS,
        });
        this.lastSessionTxAt = Date.now();
        this.cachedSessionBalance = null;
        if (receipt.status !== 'success') {
          this.nextSessionNonce = null;
          throw new Error('Penarikan sisa gas session key gagal');
        }
        return hash;
      } catch (err) {
        this.nextSessionNonce = null;
        this.cachedSessionBalance = null;
        throw err;
      }
    });
  }

  // --- CANONICAL ON-CHAIN READERS ---

  public async getRoundOnChainInfo(roundId: bigint): Promise<OnChainRoundInfo> {
    if (roundId <= 0n) {
      throw new Error('ID ronde tidak valid');
    }

    const [cfgRaw, statusRaw, creatorRaw, playersRaw, prizePoolRaw] = await Promise.all([
      publicClient.readContract({
        address: CONTRACT_ADDRESSES.game as Address,
        abi: MonadianGameArtifact.abi,
        functionName: 'roundConfigs',
        args: [roundId],
      }) as Promise<readonly [bigint, number, number, boolean, boolean, Address]>,
      publicClient.readContract({
        address: CONTRACT_ADDRESSES.game as Address,
        abi: MonadianGameArtifact.abi,
        functionName: 'roundStatuses',
        args: [roundId],
      }) as Promise<number>,
      publicClient.readContract({
        address: CONTRACT_ADDRESSES.game as Address,
        abi: MonadianGameArtifact.abi,
        functionName: 'roundCreators',
        args: [roundId],
      }) as Promise<Address>,
      publicClient.readContract({
        address: CONTRACT_ADDRESSES.game as Address,
        abi: MonadianGameArtifact.abi,
        functionName: 'getRoundPlayers',
        args: [roundId],
      }) as Promise<Address[]>,
      publicClient.readContract({
        address: CONTRACT_ADDRESSES.vault as Address,
        abi: MonadianVaultArtifact.abi,
        functionName: 'prizePools',
        args: [roundId],
      }) as Promise<bigint>,
    ]);

    const entryFeeWei = BigInt(cfgRaw[0]);
    const prizePoolWei = BigInt(prizePoolRaw);

    return {
      roundId,
      creator: creatorRaw,
      entryFeeWei,
      entryFeeMon: formatEther(entryFeeWei),
      maxPlayers: Number(cfgRaw[1]),
      durationSeconds: Number(cfgRaw[2]),
      weaponsEnabled: Boolean(cfgRaw[3]),
      winnerTakesAll: Boolean(cfgRaw[4]),
      status: Number(statusRaw),
      players: playersRaw,
      prizePoolWei,
      prizePoolMon: formatEther(prizePoolWei),
    };
  }

  public async getHandPieces(
    roundId: bigint,
    player: Address
  ): Promise<{ pieces: number[]; used: boolean[]; roundSeed: Hex | null }> {
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        const [res, effectiveSeedRaw] = await Promise.all([
          publicClient.readContract({
            address: CONTRACT_ADDRESSES.game as Address,
            abi: MonadianGameArtifact.abi,
            functionName: 'getHandPieces',
            args: [roundId, player],
          }) as Promise<readonly [readonly (number | bigint)[], readonly boolean[]]>,
          publicClient
            .readContract({
              address: CONTRACT_ADDRESSES.game as Address,
              abi: MonadianGameArtifact.abi,
              functionName: 'getEffectiveSeed',
              args: [roundId],
            })
            .catch(() => zeroHash) as Promise<Hex>,
        ]);

        return {
          pieces: Array.from(res[0]).map((n) => Number(n)),
          used: Array.from(res[1]).map((b) => Boolean(b)),
          roundSeed: effectiveSeedRaw && effectiveSeedRaw !== zeroHash ? effectiveSeedRaw : null,
        };
      } catch (err: any) {
        lastErr = err;
        const msg = String(err?.shortMessage || err?.message || err?.cause?.reason || '').toLowerCase();
        if (!msg.includes('seed not ready')) {
          throw err;
        }
        if (attempt >= 1) {
          // Jangan menunggu jika ronde bukan ACTIVE (mis. CANCELLED / MATCHMAKING)
          const st = Number(
            await publicClient
              .readContract({
                address: CONTRACT_ADDRESSES.game as Address,
                abi: MonadianGameArtifact.abi,
                functionName: 'roundStatuses',
                args: [roundId],
              })
              .catch(() => 2)
          );
          if (st !== 2) {
            throw err;
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    }
    throw lastErr ?? new Error('Seed not ready');
  }

  public async getPlayerStateTyped(roundId: bigint, player: Address): Promise<OnChainPlayerState> {
    const raw = await publicClient.readContract({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'getPlayerState',
      args: [roundId, player],
    });
    return normalizePlayerState(raw);
  }

  public async getPendingInbox(roundId: bigint, target: Address): Promise<bigint> {
    const raw = await publicClient.readContract({
      address: CONTRACT_ADDRESSES.combat as Address,
      abi: MonadianCombatArtifact.abi,
      functionName: 'getPendingInbox',
      args: [roundId, target],
    });
    return BigInt(raw as bigint);
  }

  public async getInboxStatus(roundId: bigint, target: Address): Promise<OnChainInboxStatus> {
    const raw = (await publicClient.readContract({
      address: CONTRACT_ADDRESSES.combat as Address,
      abi: MonadianCombatArtifact.abi,
      functionName: 'getInboxStatus',
      args: [roundId, target],
    })) as readonly [bigint, number | bigint, boolean];
    return {
      stones: BigInt(raw[0] ?? 0n),
      toxicCharges: Number(raw[1] ?? 0),
      frostActive: Boolean(raw[2] ?? false),
    };
  }

  /**
   * Membaca snapshot lengkap pertandingan PvP aktif langsung dari kontrak Monad dalam 1 batch RPC
   */
  public async getRoundLiveSnapshot(
    roundId: bigint,
    selfAddress: Address
  ): Promise<OnChainRoundSnapshot> {
    const [
      cfgRaw,
      statusRaw,
      championRaw,
      startTimeRaw,
      playersRaw,
      selfStateRaw,
      selfHand,
      storedToxicMaskRaw,
      inboxStatus,
      latestBlock,
    ] = await Promise.all([
      publicClient.readContract({
        address: CONTRACT_ADDRESSES.game as Address,
        abi: MonadianGameArtifact.abi,
        functionName: 'roundConfigs',
        args: [roundId],
      }) as Promise<readonly [bigint, number, number, boolean, boolean, Address]>,
      publicClient.readContract({
        address: CONTRACT_ADDRESSES.game as Address,
        abi: MonadianGameArtifact.abi,
        functionName: 'roundStatuses',
        args: [roundId],
      }) as Promise<number>,
      publicClient.readContract({
        address: CONTRACT_ADDRESSES.game as Address,
        abi: MonadianGameArtifact.abi,
        functionName: 'champions',
        args: [roundId],
      }) as Promise<Address>,
      publicClient.readContract({
        address: CONTRACT_ADDRESSES.game as Address,
        abi: MonadianGameArtifact.abi,
        functionName: 'roundStartTimes',
        args: [roundId],
      }) as Promise<number | bigint>,
      publicClient.readContract({
        address: CONTRACT_ADDRESSES.game as Address,
        abi: MonadianGameArtifact.abi,
        functionName: 'getRoundPlayers',
        args: [roundId],
      }) as Promise<Address[]>,
      this.getPlayerStateTyped(roundId, selfAddress),
      this.getHandPieces(roundId, selfAddress),
      publicClient.readContract({
        address: CONTRACT_ADDRESSES.game as Address,
        abi: MonadianGameArtifact.abi,
        functionName: 'playerToxicSlotMask',
        args: [roundId, selfAddress],
      }) as Promise<number | bigint>,
      this.getInboxStatus(roundId, selfAddress),
      publicClient.getBlock({ blockTag: 'latest' }),
    ]);

    const rivalAddresses = playersRaw.filter((a) => a.toLowerCase() !== selfAddress.toLowerCase());
    const rivalEntries = await Promise.all(
      rivalAddresses.map(async (addr) => {
        const [st, rInbox] = await Promise.all([
          this.getPlayerStateTyped(roundId, addr),
          this.getInboxStatus(roundId, addr),
        ]);
        return [addr, st, rInbox] as const;
      })
    );

    const rivalStates: Record<string, OnChainPlayerState> = {};
    const rivalInboxes: Record<string, bigint> = {};
    const rivalInboxStatuses: Record<string, OnChainInboxStatus> = {};
    for (const [addr, st, rInbox] of rivalEntries) {
      const key = addr.toLowerCase();
      rivalStates[key] = st;
      rivalInboxes[key] = rInbox.stones;
      rivalInboxStatuses[key] = rInbox;
    }

    const effectiveToxicMask = computeEffectiveToxicMask(
      selfStateRaw.usedPiecesMask,
      Number(storedToxicMaskRaw ?? 0),
      inboxStatus.toxicCharges
    );

    return {
      status: Number(statusRaw),
      champion: championRaw,
      startTime: Number(startTimeRaw),
      durationSeconds: Number(cfgRaw[2]),
      weaponsEnabled: Boolean(cfgRaw[3]),
      winnerTakesAll: Boolean(cfgRaw[4]),
      blockNumber: Number(latestBlock.number ?? 0n),
      blockTimestamp: Number(latestBlock.timestamp),
      roundSeed: selfHand.roundSeed,
      players: playersRaw,
      selfState: selfStateRaw,
      selfHand,
      effectiveToxicMask,
      pendingInbox: inboxStatus.stones,
      pendingToxicCharges: inboxStatus.toxicCharges,
      pendingFrostActive: inboxStatus.frostActive,
      rivalStates,
      rivalInboxes,
      rivalInboxStatuses,
    };
  }

  public async getClaimableBalance(player?: Address): Promise<bigint> {
    const addr = player || this.getUserAddress();
    if (!addr) return 0n;
    const val = await publicClient.readContract({
      address: CONTRACT_ADDRESSES.vault as Address,
      abi: MonadianVaultArtifact.abi,
      functionName: 'claimable',
      args: [addr],
    });
    return BigInt(val as bigint);
  }

  public async getSponsorDeposit(roundId: bigint, sponsor?: Address): Promise<bigint> {
    const addr = sponsor || this.getUserAddress();
    if (!addr || roundId <= 0n) return 0n;
    const val = await publicClient.readContract({
      address: CONTRACT_ADDRESSES.vault as Address,
      abi: MonadianVaultArtifact.abi,
      functionName: 'sponsorDeposits',
      args: [roundId, addr],
    });
    return BigInt(val as bigint);
  }

  // --- ROUND LIFECYCLE TRANSACTIONS ---

  public async createRound(
    entryFeeMon: string = '0.05',
    maxPlayers: number = 2,
    durationSeconds: number = 60,
    weaponsEnabled: boolean = true,
    winnerTakesAll: boolean = true
  ): Promise<{ hash: Hex; roundId: bigint }> {
    const walletClient = await this.getConnectedWalletClient();
    await this.waitReserveBalanceSettle(this.lastMainTxAt, this.userAddress);

    const roundConfig = {
      entryFee: parseEther(entryFeeMon),
      maxPlayers,
      durationSeconds,
      weaponsEnabled,
      winnerTakesAll,
      sponsorToken: zeroAddress,
    };

    const gas = await estimateTightGas({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'createRound',
      args: [roundConfig],
      account: this.userAddress!,
    });

    const hash = await walletClient.writeContract({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'createRound',
      args: [roundConfig],
      gas,
    });

    const receipt = await publicClient.waitForTransactionReceipt({
      hash,
      timeout: MAIN_RECEIPT_TIMEOUT_MS,
    });
    this.lastMainTxAt = Date.now();
    if (receipt.status !== 'success') {
      throw new Error('Transaksi createRound gagal di on-chain');
    }

    const logs = parseEventLogs({
      abi: MonadianGameArtifact.abi,
      eventName: 'RoundCreated',
      logs: receipt.logs,
    });

    const parsedRoundId = (logs[0] as any)?.args?.roundId as bigint | undefined;
    if (!parsedRoundId || parsedRoundId <= 0n) {
      throw new Error('Gagal membaca roundId dari event RoundCreated');
    }

    return { hash, roundId: parsedRoundId };
  }

  public async depositSponsorBounty(roundId: bigint, amountMon: string): Promise<Hex> {
    if (roundId <= 0n) throw new Error('ID ronde tidak valid');
    const walletClient = await this.getConnectedWalletClient();
    const value = parseEther(amountMon);
    await this.waitReserveBalanceSettle(this.lastMainTxAt, this.userAddress, value);

    const gas = await estimateTightGas({
      address: CONTRACT_ADDRESSES.vault as Address,
      abi: MonadianVaultArtifact.abi,
      functionName: 'depositSponsorBounty',
      args: [roundId],
      account: this.userAddress!,
      value,
    });

    const hash = await walletClient.writeContract({
      address: CONTRACT_ADDRESSES.vault as Address,
      abi: MonadianVaultArtifact.abi,
      functionName: 'depositSponsorBounty',
      args: [roundId],
      value,
      gas,
    });

    const receipt = await publicClient.waitForTransactionReceipt({
      hash,
      timeout: MAIN_RECEIPT_TIMEOUT_MS,
    });
    this.lastMainTxAt = Date.now();
    if (receipt.status !== 'success') {
      throw new Error('Transaksi depositSponsorBounty gagal di on-chain');
    }
    return hash;
  }

  public async joinRound(roundId: bigint): Promise<{ hash: Hex; roundInfo: OnChainRoundInfo }> {
    const roundInfo = await this.getRoundOnChainInfo(roundId);
    if (roundInfo.status !== 1) {
      throw new Error('Ronde tidak sedang dalam fase Matchmaking');
    }

    const walletClient = await this.getConnectedWalletClient();
    await this.waitReserveBalanceSettle(this.lastMainTxAt, this.userAddress, roundInfo.entryFeeWei);
    if (!this.sessionAccount) {
      this.loadOrCreateSessionKey();
    }

    // 55 menit (3300s) memberi margin 300 detik terhadap clock skew vs MAX_SESSION_TTL = 3600s on-chain (FE-C1)
    const sessionExpiry = BigInt(Math.floor(Date.now() / 1000) + 3300);
    const sessionAddr = this.sessionAccount!.address;

    const gas = await estimateTightGas({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'joinRoundWithSession',
      args: [roundId, sessionAddr, sessionExpiry],
      account: this.userAddress!,
      value: roundInfo.entryFeeWei,
    });

    const hash = await walletClient.writeContract({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'joinRoundWithSession',
      args: [roundId, sessionAddr, sessionExpiry],
      value: roundInfo.entryFeeWei,
      gas,
    });

    const receipt = await publicClient.waitForTransactionReceipt({
      hash,
      timeout: MAIN_RECEIPT_TIMEOUT_MS,
    });
    this.lastMainTxAt = Date.now();
    if (receipt.status !== 'success') {
      throw new Error('Transaksi joinRoundWithSession gagal di on-chain');
    }

    this.registeredRounds.add(roundId.toString());
    return { hash, roundInfo };
  }

  public async startRound(roundId: bigint): Promise<Hex> {
    if (roundId <= 0n) throw new Error('ID ronde tidak valid');
    const walletClient = await this.getConnectedWalletClient();
    await this.waitReserveBalanceSettle(this.lastMainTxAt, this.userAddress);

    const gas = await estimateTightGas({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'startRound',
      args: [roundId],
      account: this.userAddress!,
    });

    const hash = await walletClient.writeContract({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'startRound',
      args: [roundId],
      gas,
    });

    const receipt = await publicClient.waitForTransactionReceipt({
      hash,
      timeout: MAIN_RECEIPT_TIMEOUT_MS,
    });
    this.lastMainTxAt = Date.now();
    if (receipt.status !== 'success') {
      throw new Error('Transaksi startRound gagal di on-chain');
    }
    return hash;
  }

  public async cancelRound(roundId: bigint): Promise<Hex> {
    if (roundId <= 0n) throw new Error('ID ronde tidak valid');
    const walletClient = await this.getConnectedWalletClient();
    await this.waitReserveBalanceSettle(this.lastMainTxAt, this.userAddress);

    const gas = await estimateTightGas({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'cancelRound',
      args: [roundId],
      account: this.userAddress!,
    });

    const hash = await walletClient.writeContract({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'cancelRound',
      args: [roundId],
      gas,
    });

    const receipt = await publicClient.waitForTransactionReceipt({
      hash,
      timeout: MAIN_RECEIPT_TIMEOUT_MS,
    });
    this.lastMainTxAt = Date.now();
    if (receipt.status !== 'success') {
      throw new Error('Transaksi cancelRound gagal di on-chain');
    }
    return hash;
  }

  public async claimTimeout(roundId: bigint, target: Address): Promise<Hex> {
    if (roundId <= 0n) throw new Error('ID ronde tidak valid');
    if (!isAddress(target) || target === zeroAddress) throw new Error('Alamat target tidak valid');
    const walletClient = await this.getConnectedWalletClient();
    await this.waitReserveBalanceSettle(this.lastMainTxAt, this.userAddress);

    const gas = await estimateTightGas({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'claimTimeout',
      args: [roundId, target],
      account: this.userAddress!,
    });

    const hash = await walletClient.writeContract({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'claimTimeout',
      args: [roundId, target],
      gas,
    });

    const receipt = await publicClient.waitForTransactionReceipt({
      hash,
      timeout: MAIN_RECEIPT_TIMEOUT_MS,
    });
    this.lastMainTxAt = Date.now();
    if (receipt.status !== 'success') {
      throw new Error('Transaksi claimTimeout gagal di on-chain');
    }
    return hash;
  }

  public async endRoundByTimer(roundId: bigint): Promise<Hex> {
    if (roundId <= 0n) throw new Error('ID ronde tidak valid');
    const walletClient = await this.getConnectedWalletClient();
    await this.waitReserveBalanceSettle(this.lastMainTxAt, this.userAddress);

    const gas = await estimateTightGas({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'endRoundByTimer',
      args: [roundId],
      account: this.userAddress!,
    });

    const hash = await walletClient.writeContract({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'endRoundByTimer',
      args: [roundId],
      gas,
    });

    const receipt = await publicClient.waitForTransactionReceipt({
      hash,
      timeout: MAIN_RECEIPT_TIMEOUT_MS,
    });
    this.lastMainTxAt = Date.now();
    if (receipt.status !== 'success') {
      throw new Error('Transaksi endRoundByTimer gagal di on-chain');
    }
    return hash;
  }

  public async claimPrize(): Promise<Hex> {
    const walletClient = await this.getConnectedWalletClient();
    await this.waitReserveBalanceSettle(this.lastMainTxAt, this.userAddress);
    const pendingWei = await this.getClaimableBalance(this.userAddress!);
    if (pendingWei === 0n) {
      throw new Error('Belum ada saldo hadiah siap klaim di MonadianVault untuk dompet ini.');
    }

    const gas = await estimateTightGas({
      address: CONTRACT_ADDRESSES.vault as Address,
      abi: MonadianVaultArtifact.abi,
      functionName: 'claimPrize',
      args: [],
      account: this.userAddress!,
    });

    const hash = await walletClient.writeContract({
      address: CONTRACT_ADDRESSES.vault as Address,
      abi: MonadianVaultArtifact.abi,
      functionName: 'claimPrize',
      args: [],
      gas,
    });

    const receipt = await publicClient.waitForTransactionReceipt({
      hash,
      timeout: MAIN_RECEIPT_TIMEOUT_MS,
    });
    this.lastMainTxAt = Date.now();
    if (receipt.status !== 'success') {
      throw new Error('Transaksi claimPrize gagal dieksekusi di on-chain');
    }

    return hash;
  }

  public async claimSponsorRefund(roundId: bigint): Promise<Hex> {
    if (roundId <= 0n) throw new Error('ID ronde tidak valid');
    const walletClient = await this.getConnectedWalletClient();
    await this.waitReserveBalanceSettle(this.lastMainTxAt, this.userAddress);
    const depositWei = await this.getSponsorDeposit(roundId, this.userAddress!);
    if (depositWei === 0n) {
      throw new Error('Tidak ada deposit sponsor aktif untuk ronde ini.');
    }

    const gas = await estimateTightGas({
      address: CONTRACT_ADDRESSES.vault as Address,
      abi: MonadianVaultArtifact.abi,
      functionName: 'claimSponsorRefund',
      args: [roundId],
      account: this.userAddress!,
    });

    const hash = await walletClient.writeContract({
      address: CONTRACT_ADDRESSES.vault as Address,
      abi: MonadianVaultArtifact.abi,
      functionName: 'claimSponsorRefund',
      args: [roundId],
      gas,
    });

    const receipt = await publicClient.waitForTransactionReceipt({
      hash,
      timeout: MAIN_RECEIPT_TIMEOUT_MS,
    });
    this.lastMainTxAt = Date.now();
    if (receipt.status !== 'success') {
      throw new Error('Transaksi claimSponsorRefund gagal dieksekusi di on-chain');
    }

    return hash;
  }

  // --- SEQUENTIAL SCOPED SESSION KEY GAMEPLAY TRANSACTIONS (0-POPUP) ---

  private enqueueSessionTx<T>(task: () => Promise<T>): Promise<T> {
    this.inFlightSessionTxCount += 1;
    this.mutationSeq += 1;
    const next = this.sessionTxQueue.then(task, task);
    this.sessionTxQueue = next.catch(() => {});
    return next.finally(() => {
      this.inFlightSessionTxCount = Math.max(0, this.inFlightSessionTxCount - 1);
      this.mutationSeq += 1;
    });
  }

  public async makeMove(
    roundId: bigint,
    pieceSlot: number,
    x: number,
    y: number
  ): Promise<Hex> {
    if (roundId <= 0n) throw new Error('Invalid roundId');
    if (!this.sessionAccount) {
      throw new Error('Session key tidak aktif');
    }
    if (!this.registeredRounds.has(roundId.toString())) {
      throw new Error('Session key belum diotorisasi untuk ronde ini');
    }

    return this.enqueueSessionTx(async () => {
      if (!this.sessionAccount) {
        throw new Error('Session key tidak aktif');
      }
      const sessionAddr = this.sessionAccount.address;
      const recentlyConfirmed = this.lastSessionTxAt > 0 && Date.now() - this.lastSessionTxAt < 3_000;

      // Cushion +25_000n menutup lonjakan SSTORE +22.8k bila TOXIC_HAND mendarat bersamaan saat makeMove
      const [balance, gas, fees, nonce] = await Promise.all([
        this.getFastSessionBalance(sessionAddr, 50_000_000_000_000_000n),
        estimateTightGas({
          address: CONTRACT_ADDRESSES.game as Address,
          abi: MonadianGameArtifact.abi,
          functionName: 'makeMove',
          args: [roundId, pieceSlot, x, y],
          account: sessionAddr,
          extraCushion: 25_000n,
          retryOnSlotLag: recentlyConfirmed,
        }),
        estimateTightFees(),
        this.getMonotonicSessionNonce(sessionAddr),
      ]);

      const maxFeeCap = fees.maxFeePerGas ?? 150_000_000_000n;
      const requiredWei = gas * maxFeeCap;
      if (balance < requiredWei) {
        this.cachedSessionBalance = null;
        throw new Error('Saldo gas session key terlalu rendah — isi gas tipis (+0.25 MON) untuk 0-popup');
      }
      if (balance < requiredWei * 3n) {
        await this.waitReserveBalanceSettle(this.lastSessionTxAt, sessionAddr);
      }

      const sessionWalletClient = createWalletClient({
        account: this.sessionAccount,
        chain: monadTestnet,
        transport: sessionRpcTransport,
      });

      try {
        const hash = await sessionWalletClient.writeContract({
          address: CONTRACT_ADDRESSES.game as Address,
          abi: MonadianGameArtifact.abi,
          functionName: 'makeMove',
          args: [roundId, pieceSlot, x, y],
          gas,
          nonce,
          ...(fees.maxFeePerGas ? { maxFeePerGas: fees.maxFeePerGas } : {}),
          ...(fees.maxPriorityFeePerGas ? { maxPriorityFeePerGas: fees.maxPriorityFeePerGas } : {}),
        });
        this.nextSessionNonce = nonce + 1;

        const receipt = await publicClient.waitForTransactionReceipt({
          hash,
          timeout: SESSION_RECEIPT_TIMEOUT_MS,
        });
        this.lastSessionTxAt = Date.now();
        if (receipt.blockNumber) {
          this.lastConfirmedBlock = Math.max(this.lastConfirmedBlock, Number(receipt.blockNumber));
        }
        this.deductCachedSessionBalance(sessionAddr, requiredWei);
        if (receipt.status !== 'success') {
          this.nextSessionNonce = null;
          this.cachedSessionBalance = null;
          throw new Error('Langkah makeMove ditolak on-chain (kemungkinan tabrakan Glitch Stone)');
        }
        return hash;
      } catch (err) {
        this.nextSessionNonce = null;
        this.cachedSessionBalance = null;
        cachedTightFees = null;
        throw err;
      }
    });
  }

  public async fireSabotage(
    roundId: bigint,
    target: Address,
    targetBitPosition: number
  ): Promise<Hex> {
    return this.fireWeapon(roundId, target, AttackTypeCode.GLITCH_STONE, targetBitPosition);
  }

  public async fireWeapon(
    roundId: bigint,
    target: Address,
    weapon: AttackTypeValue,
    targetBitPosition: number
  ): Promise<Hex> {
    if (roundId <= 0n) throw new Error('Invalid roundId');
    if (!isAddress(target) || target === zeroAddress) {
      throw new Error('Alamat target sabotase tidak valid');
    }
    if (targetBitPosition < 0 || targetBitPosition > 63) {
      throw new Error('Posisi bit target tidak valid');
    }
    if (!this.sessionAccount || !this.registeredRounds.has(roundId.toString())) {
      throw new Error('Session key belum diotorisasi untuk ronde ini');
    }

    return this.enqueueSessionTx(async () => {
      if (!this.sessionAccount) {
        throw new Error('Session key tidak aktif');
      }
      const sessionAddr = this.sessionAccount.address;

      const [balance, gas, fees, nonce] = await Promise.all([
        this.getFastSessionBalance(sessionAddr, 50_000_000_000_000_000n),
        estimateTightGas({
          address: CONTRACT_ADDRESSES.game as Address,
          abi: MonadianGameArtifact.abi,
          functionName: 'fireWeapon',
          args: [roundId, target, weapon, targetBitPosition],
          account: sessionAddr,
        }),
        estimateTightFees(),
        this.getMonotonicSessionNonce(sessionAddr),
      ]);

      const maxFeeCap = fees.maxFeePerGas ?? 150_000_000_000n;
      const requiredWei = gas * maxFeeCap;
      if (balance < requiredWei) {
        this.cachedSessionBalance = null;
        throw new Error('Saldo gas session key terlalu rendah');
      }
      if (balance < requiredWei * 3n) {
        await this.waitReserveBalanceSettle(this.lastSessionTxAt, sessionAddr);
      }

      const sessionWalletClient = createWalletClient({
        account: this.sessionAccount,
        chain: monadTestnet,
        transport: sessionRpcTransport,
      });

      try {
        const hash = await sessionWalletClient.writeContract({
          address: CONTRACT_ADDRESSES.game as Address,
          abi: MonadianGameArtifact.abi,
          functionName: 'fireWeapon',
          args: [roundId, target, weapon, targetBitPosition],
          gas,
          nonce,
          ...(fees.maxFeePerGas ? { maxFeePerGas: fees.maxFeePerGas } : {}),
          ...(fees.maxPriorityFeePerGas ? { maxPriorityFeePerGas: fees.maxPriorityFeePerGas } : {}),
        });
        this.nextSessionNonce = nonce + 1;

        const receipt = await publicClient.waitForTransactionReceipt({
          hash,
          timeout: SESSION_RECEIPT_TIMEOUT_MS,
        });
        this.lastSessionTxAt = Date.now();
        if (receipt.blockNumber) {
          this.lastConfirmedBlock = Math.max(this.lastConfirmedBlock, Number(receipt.blockNumber));
        }
        this.deductCachedSessionBalance(sessionAddr, requiredWei);
        if (receipt.status !== 'success') {
          this.nextSessionNonce = null;
          this.cachedSessionBalance = null;
          throw new Error('Tembakan fireWeapon ditolak on-chain');
        }
        return hash;
      } catch (err) {
        this.nextSessionNonce = null;
        this.cachedSessionBalance = null;
        cachedTightFees = null;
        throw err;
      }
    });
  }

  public async getPlayerState(roundId: bigint, player: Address) {
    return publicClient.readContract({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'getPlayerState',
      args: [roundId, player],
    });
  }
}

export const sessionEngine = new SessionKeyManager();
