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
  fallback,
  formatEther,
  http,
  isAddress,
  parseEther,
  parseEventLogs,
  zeroAddress,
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
  ...(monadTestnet.id === 10143 ? { batch: { multicall: { wait: 30 } } } : {}),
  transport: resilientTransport,
  pollingInterval: 700,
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
  players: Address[];
  selfState: OnChainPlayerState;
  selfHand: { pieces: number[]; used: boolean[] };
  effectiveToxicMask: number;
  pendingInbox: bigint;
  pendingToxicCharges: number;
  pendingFrostActive: boolean;
  rivalStates: Record<string, OnChainPlayerState>;
  rivalInboxes: Record<string, bigint>;
  rivalInboxStatuses: Record<string, OnChainInboxStatus>;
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
  const name = String(err?.name || err?.cause?.name || '');
  const msg = String(err?.shortMessage || err?.message || '').toLowerCase();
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
    msg.includes('target not timed out') ||
    msg.includes('target toxic inbox full') ||
    msg.includes('weapons disabled') ||
    msg.includes('insufficient mana') ||
    msg.includes('not in matchmaking') ||
    msg.includes('already joined') ||
    msg.includes('lobby is full')
  );
}

/**
 * Monad mengenakan biaya gas berdasarkan gas_limit (bukan gas_used) dengan min base fee 100 gwei.
 * Estimasi gas ketat (+8% buffer) mencegah overpaying maupun fallback gas MetaMask yang membengkak.
 * Error revert deterministik WAJIB dilempar ulang agar tidak mengirim transaksi gagal yang membakar gas_limit!
 */
async function estimateTightGas(params: {
  address: Address;
  abi: readonly unknown[];
  functionName: string;
  args?: readonly unknown[];
  account: Address;
  value?: bigint;
}): Promise<bigint | undefined> {
  try {
    const est = await publicClient.estimateContractGas(params as any);
    return est + (est * 8n) / 100n;
  } catch (err: any) {
    if (isDeterministicContractError(err)) {
      throw err;
    }
    return undefined;
  }
}

/**
 * Menghitung EIP-1559 fee cap ketat khusus Monad (max base fee step = 1/28 = 3.57%/blok).
 * Menggunakan 1.15x gasPrice + 2 gwei alih-alih default viem 2.0x sehingga saldo Session Key
 * bisa menjalankan ~2x lebih banyak langkah sebelum membutuhkan top-up.
 */
async function estimateTightFees(): Promise<{
  maxFeePerGas?: bigint;
  maxPriorityFeePerGas?: bigint;
}> {
  try {
    const gasPrice = await publicClient.getGasPrice();
    const maxPriorityFeePerGas = 2_000_000_000n; // 2 gwei
    const maxFeePerGas = (gasPrice * 115n) / 100n + maxPriorityFeePerGas;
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

  private async waitReserveBalanceSettle(lastTxAt: number, senderAddress?: Address | null): Promise<void> {
    if (lastTxAt <= 0) return;
    const elapsed = Date.now() - lastTxAt;
    if (elapsed >= MONAD_RESERVE_SETTLE_MS) return;
    // Hanya perlukan jeda k=3 blok jika akun berada di bawah batas reserve balance 10 MON
    if (senderAddress) {
      const bal = await publicClient.getBalance({ address: senderAddress }).catch(() => 0n);
      if (bal >= MONAD_RESERVE_THRESHOLD_WEI) return;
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
    const wei = await publicClient.getBalance({ address: this.sessionAccount!.address });
    return { wei, mon: formatEther(wei) };
  }

  /**
   * Mengisi saldo gas kecil ke ephemeral session key (explicit gas: 21000n sesuai aturan gas_limit Monad).
   * Menjaga aturan Reserve Balance (< 10 MON, k=3 blok) dan Async Execution (D=3 blok untuk akun baru).
   */
  public async fundSessionKey(amountMon: string = '0.25'): Promise<Hex> {
    if (!this.sessionAccount) {
      this.loadOrCreateSessionKey();
    }
    const walletClient = await this.getConnectedWalletClient();
    const sessionAddr = this.sessionAccount!.address;
    const [preSessionBal] = await Promise.all([
      publicClient.getBalance({ address: sessionAddr }).catch(() => 0n),
      this.waitReserveBalanceSettle(this.lastMainTxAt, this.userAddress),
    ]);
    const value = parseEther(amountMon);

    const hash = await walletClient.sendTransaction({
      to: sessionAddr,
      value,
      gas: NATIVE_TRANSFER_GAS,
    });

    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    this.lastMainTxAt = Date.now();
    if (receipt.status !== 'success') {
      throw new Error('Top-up gas session key gagal di on-chain');
    }

    // Jika session key sebelumnya kosong (0 MON), tunggu settle Async Execution Monad (D=3 blok)
    if (preSessionBal === 0n) {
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
      const sessionAddr = this.sessionAccount!.address;
      await this.waitReserveBalanceSettle(this.lastSessionTxAt, sessionAddr);

      const [balance, gasPrice] = await Promise.all([
        publicClient.getBalance({ address: sessionAddr }),
        publicClient.getGasPrice(),
      ]);

      const maxPriorityFeePerGas = 2_000_000_000n; // 2 gwei
      const maxFeePerGas = gasPrice + (gasPrice * 20n) / 100n + maxPriorityFeePerGas;
      const feeReserve = NATIVE_TRANSFER_GAS * maxFeePerGas;

      if (balance <= feeReserve) {
        throw new Error('Saldo sisa gas terlalu kecil untuk menutup biaya transfer 21.000 gas.');
      }

      const sendValue = balance - feeReserve;
      const sessionWalletClient = createWalletClient({
        account: this.sessionAccount!,
        chain: monadTestnet,
        transport: sessionRpcTransport,
      });

      const hash = await sessionWalletClient.sendTransaction({
        to: target,
        value: sendValue,
        gas: NATIVE_TRANSFER_GAS,
        maxFeePerGas,
        maxPriorityFeePerGas,
      });

      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      this.lastSessionTxAt = Date.now();
      if (receipt.status !== 'success') {
        throw new Error('Penarikan sisa gas session key gagal');
      }
      return hash;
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
  ): Promise<{ pieces: number[]; used: boolean[] }> {
    const res = (await publicClient.readContract({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'getHandPieces',
      args: [roundId, player],
    })) as readonly [readonly (number | bigint)[], readonly boolean[]];

    return {
      pieces: Array.from(res[0]).map((n) => Number(n)),
      used: Array.from(res[1]).map((b) => Boolean(b)),
    };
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
      ...(gas ? { gas } : {}),
    });

    const receipt = await publicClient.waitForTransactionReceipt({ hash });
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
    await this.waitReserveBalanceSettle(this.lastMainTxAt, this.userAddress);
    const value = parseEther(amountMon);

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
      ...(gas ? { gas } : {}),
    });

    const receipt = await publicClient.waitForTransactionReceipt({ hash });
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
    await this.waitReserveBalanceSettle(this.lastMainTxAt, this.userAddress);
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
      ...(gas ? { gas } : {}),
    });

    const receipt = await publicClient.waitForTransactionReceipt({ hash });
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
      ...(gas ? { gas } : {}),
    });

    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    this.lastMainTxAt = Date.now();
    if (receipt.status !== 'success') {
      throw new Error('Transaksi startRound gagal di on-chain');
    }
    return hash;
  }

  public async cancelRound(roundId: bigint): Promise<Hex> {
    if (roundId <= 0n) throw new Error('ID ronde tidak valid');
    const walletClient = await this.getConnectedWalletClient();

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
      ...(gas ? { gas } : {}),
    });

    const receipt = await publicClient.waitForTransactionReceipt({ hash });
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
      ...(gas ? { gas } : {}),
    });

    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    this.lastMainTxAt = Date.now();
    if (receipt.status !== 'success') {
      throw new Error('Transaksi claimTimeout gagal di on-chain');
    }
    return hash;
  }

  public async endRoundByTimer(roundId: bigint): Promise<Hex> {
    if (roundId <= 0n) throw new Error('ID ronde tidak valid');
    const walletClient = await this.getConnectedWalletClient();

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
      ...(gas ? { gas } : {}),
    });

    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    this.lastMainTxAt = Date.now();
    if (receipt.status !== 'success') {
      throw new Error('Transaksi endRoundByTimer gagal di on-chain');
    }
    return hash;
  }

  public async claimPrize(): Promise<Hex> {
    const walletClient = await this.getConnectedWalletClient();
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
      ...(gas ? { gas } : {}),
    });

    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    this.lastMainTxAt = Date.now();
    if (receipt.status !== 'success') {
      throw new Error('Transaksi claimPrize gagal dieksekusi di on-chain');
    }

    return hash;
  }

  public async claimSponsorRefund(roundId: bigint): Promise<Hex> {
    if (roundId <= 0n) throw new Error('ID ronde tidak valid');
    const walletClient = await this.getConnectedWalletClient();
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
      ...(gas ? { gas } : {}),
    });

    const receipt = await publicClient.waitForTransactionReceipt({ hash });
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
      const balance = await publicClient.getBalance({ address: this.sessionAccount!.address });
      if (balance === 0n) {
        throw new Error('Saldo gas session key 0 MON — isi gas tipis (0.25 MON) di lobi untuk 0-popup');
      }

      const sessionWalletClient = createWalletClient({
        account: this.sessionAccount!,
        chain: monadTestnet,
        transport: sessionRpcTransport,
      });

      const [gas, fees] = await Promise.all([
        estimateTightGas({
          address: CONTRACT_ADDRESSES.game as Address,
          abi: MonadianGameArtifact.abi,
          functionName: 'makeMove',
          args: [roundId, pieceSlot, x, y],
          account: this.sessionAccount!.address,
        }),
        estimateTightFees(),
      ]);

      const hash = await sessionWalletClient.writeContract({
        address: CONTRACT_ADDRESSES.game as Address,
        abi: MonadianGameArtifact.abi,
        functionName: 'makeMove',
        args: [roundId, pieceSlot, x, y],
        ...(gas ? { gas } : {}),
        ...(fees.maxFeePerGas ? { maxFeePerGas: fees.maxFeePerGas } : {}),
        ...(fees.maxPriorityFeePerGas ? { maxPriorityFeePerGas: fees.maxPriorityFeePerGas } : {}),
      });

      // Tunggu konfirmasi 1 blok Monad (~0.3s) agar nonce berikutnya tidak bentrok aturan reserve balance
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      this.lastSessionTxAt = Date.now();
      if (receipt.status !== 'success') {
        throw new Error('Langkah makeMove ditolak on-chain (kemungkinan tabrakan Glitch Stone)');
      }
      return hash;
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
      const balance = await publicClient.getBalance({ address: this.sessionAccount!.address });
      if (balance === 0n) {
        throw new Error('Saldo gas session key 0 MON');
      }

      const sessionWalletClient = createWalletClient({
        account: this.sessionAccount!,
        chain: monadTestnet,
        transport: sessionRpcTransport,
      });

      const [gas, fees] = await Promise.all([
        estimateTightGas({
          address: CONTRACT_ADDRESSES.game as Address,
          abi: MonadianGameArtifact.abi,
          functionName: 'fireWeapon',
          args: [roundId, target, weapon, targetBitPosition],
          account: this.sessionAccount!.address,
        }),
        estimateTightFees(),
      ]);

      const hash = await sessionWalletClient.writeContract({
        address: CONTRACT_ADDRESSES.game as Address,
        abi: MonadianGameArtifact.abi,
        functionName: 'fireWeapon',
        args: [roundId, target, weapon, targetBitPosition],
        ...(gas ? { gas } : {}),
        ...(fees.maxFeePerGas ? { maxFeePerGas: fees.maxFeePerGas } : {}),
        ...(fees.maxPriorityFeePerGas ? { maxPriorityFeePerGas: fees.maxPriorityFeePerGas } : {}),
      });

      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      this.lastSessionTxAt = Date.now();
      if (receipt.status !== 'success') {
        throw new Error('Tembakan fireWeapon ditolak on-chain');
      }
      return hash;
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
