/**
 * Monadian Scoped Ephemeral Session Key & Viem Client Engine (Monad-hardened)
 * - Ephemeral private key disimpan di sessionStorage / memory saja (tidak permanen di localStorage)
 *   dan langsung dihapus saat disconnect().
 * - Membaca konfigurasi & entryFee kanonis langsung dari kontrak (anti URL/QR spoofing).
 * - Estimasi gas ketat (+12% buffer) sesuai aturan billing gas_limit Monad.
 * - Menggunakan Pull-Over-Push MonadianVault.claimPrize() nyata dan memverifikasi tx receipt.
 */

import {
  createPublicClient,
  createWalletClient,
  custom,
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
import { monadTestnet, CONTRACT_ADDRESSES } from '../abi/config';
import MonadianGameArtifact from '../abi/MonadianGame.json';
import MonadianVaultArtifact from '../abi/MonadianVault.json';

const SESSION_KEY_STORAGE = 'monadian_ephemeral_session_key';
const USER_ADDRESS_STORAGE = 'monadian_user_address';

export const publicClient = createPublicClient({
  chain: monadTestnet,
  transport: http(),
});

export interface SessionKeyState {
  address: Address;
  isRegistered: boolean;
}

export interface OnChainRoundInfo {
  roundId: bigint;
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

// In-memory fallback untuk ephemeral key (hilang otomatis saat tab ditutup)
let memorySessionKey: Hex | null = null;
let memoryUserAddress: Address | null = null;

function safeSessionGet(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage.getItem(key);
    }
  } catch (e) {
    console.warn('sessionStorage not accessible, using memory fallback:', e);
  }
  return key === SESSION_KEY_STORAGE ? memorySessionKey : memoryUserAddress;
}

function safeSessionSet(key: string, value: string): void {
  if (key === SESSION_KEY_STORAGE) {
    memorySessionKey = value as Hex;
  } else if (key === USER_ADDRESS_STORAGE) {
    memoryUserAddress = value as Address;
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
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(key);
    }
    // Bersihkan juga sisa key lama dari localStorage versi sebelumnya
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {}
}

/**
 * Monad mengenakan biaya gas berdasarkan gas_limit (bukan gas_used).
 * Estimasi gas ketat + buffer 12% mencegah overpaying maupun fallback gas MetaMask yang membengkak.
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
    return est + (est * 12n) / 100n;
  } catch {
    return undefined;
  }
}

export class SessionKeyManager {
  private sessionAccount: ReturnType<typeof privateKeyToAccount> | null = null;
  private userAddress: Address | null = null;
  private registeredRounds: Set<string> = new Set();

  constructor() {
    // Hapus jejak private key plaintext lama di localStorage jika ada
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(SESSION_KEY_STORAGE);
      }
    } catch {}

    try {
      this.loadOrCreateSessionKey();
    } catch (e) {
      console.warn('SessionKeyManager startup fallback:', e);
    }
  }

  /**
   * Load atau generate ephemeral private key di sessionStorage/memory (scoped per sesi tab)
   */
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

  /**
   * Memutuskan wallet dan langsung menghapus ephemeral session key dari memory & storage
   */
  public disconnect(): void {
    this.userAddress = null;
    this.sessionAccount = null;
    this.registeredRounds.clear();
    safeSessionRemove(USER_ADDRESS_STORAGE);
    safeSessionRemove(SESSION_KEY_STORAGE);
  }

  /**
   * Koneksi Web3 Wallet (MetaMask, Rabby, dll.) dengan timeout 8 detik
   */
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
    this.userAddress = account;
    safeSessionSet(USER_ADDRESS_STORAGE, account);

    if (!this.sessionAccount) {
      this.loadOrCreateSessionKey();
    }

    await this.switchOrAddMonadChain().catch((e) => {
      console.info('Switch Monad chain info:', e?.message || e);
    });

    return account;
  }

  /**
   * Beralih atau otomatis menambahkan Monad Testnet (Chain ID 10143) ke Wallet
   */
  public async switchOrAddMonadChain(): Promise<boolean> {
    if (typeof window === 'undefined' || !(window as unknown as { ethereum?: unknown }).ethereum) {
      return false;
    }

    const ethereum = (window as unknown as { ethereum: any }).ethereum;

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
              blockExplorerUrls: ['https://testnet.monadexplorer.com'],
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
    await this.switchOrAddMonadChain();
    const ethereum = (window as unknown as { ethereum: any }).ethereum;
    return createWalletClient({
      account: this.userAddress!,
      chain: monadTestnet,
      transport: custom(ethereum),
    });
  }

  /**
   * Membaca konfigurasi ronde & entryFee kanonis langsung dari blockchain Monad.
   * Mencegah spoofing biaya tiket melalui URL query atau QR Code palsu.
   */
  public async getRoundOnChainInfo(roundId: bigint): Promise<OnChainRoundInfo> {
    if (roundId <= 0n) {
      throw new Error('ID ronde tidak valid');
    }

    const [cfgRaw, statusRaw, playersRaw, prizePoolRaw] = await Promise.all([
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

  /**
   * Membaca saldo hadiah claimable pemain di MonadianVault (Pull-Over-Push)
   */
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

  /**
   * Membuat ronde turnamen baru di Monad dan mem-parsing roundId asli dari event RoundCreated
   */
  public async createRound(
    entryFeeMon: string = '0.05',
    maxPlayers: number = 2,
    durationSeconds: number = 60,
    weaponsEnabled: boolean = true,
    winnerTakesAll: boolean = true
  ): Promise<{ hash: Hex; roundId: bigint }> {
    const walletClient = await this.getConnectedWalletClient();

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

  /**
   * Menyetor sponsor bounty ke MonadianVault untuk roundId yang sah
   */
  public async depositSponsorBounty(roundId: bigint, amountMon: string): Promise<Hex> {
    if (roundId <= 0n) throw new Error('ID ronde tidak valid');
    const walletClient = await this.getConnectedWalletClient();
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
    if (receipt.status !== 'success') {
      throw new Error('Transaksi depositSponsorBounty gagal di on-chain');
    }
    return hash;
  }

  /**
   * Bergabung ke ronde dengan membaca entryFee kanonis langsung dari on-chain
   * dan sekaligus mendaftarkan scoped session key dalam 1 transaksi.
   */
  public async joinRound(roundId: bigint): Promise<{ hash: Hex; roundInfo: OnChainRoundInfo }> {
    const roundInfo = await this.getRoundOnChainInfo(roundId);
    if (roundInfo.status !== 1) {
      throw new Error('Ronde tidak sedang dalam fase Matchmaking');
    }

    const walletClient = await this.getConnectedWalletClient();
    if (!this.sessionAccount) {
      this.loadOrCreateSessionKey();
    }

    const sessionExpiry = BigInt(Math.floor(Date.now() / 1000) + 3600);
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
    if (receipt.status !== 'success') {
      throw new Error('Transaksi joinRoundWithSession gagal di on-chain');
    }

    this.registeredRounds.add(roundId.toString());
    return { hash, roundInfo };
  }

  /**
   * Memulai ronde secara resmi oleh creator (atau setelah MATCHMAKING_TIMEOUT)
   */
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
    if (receipt.status !== 'success') {
      throw new Error('Transaksi startRound gagal di on-chain');
    }
    return hash;
  }

  /**
   * Klaim hadiah juara / refund secara Pull-Over-Push dari MonadianVault.claimPrize()
   */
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
    if (receipt.status !== 'success') {
      throw new Error('Transaksi claimPrize gagal dieksekusi di on-chain');
    }

    return hash;
  }

  /**
   * Mengeksekusi penempatan balok on-chain via Scoped Session Key terotorisasi (0 MetaMask popup)
   */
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

    const balance = await publicClient.getBalance({ address: this.sessionAccount.address });
    if (balance === 0n) {
      throw new Error('Saldo gas session key 0 MON — butuh gas kecil untuk mengirim langkah 0-popup');
    }

    const sessionWalletClient = createWalletClient({
      account: this.sessionAccount,
      chain: monadTestnet,
      transport: http(),
    });

    const gas = await estimateTightGas({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'makeMove',
      args: [roundId, pieceSlot, x, y],
      account: this.sessionAccount.address,
    });

    return sessionWalletClient.writeContract({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'makeMove',
      args: [roundId, pieceSlot, x, y],
      ...(gas ? { gas } : {}),
    });
  }

  /**
   * Menembakkan sabotase senjata on-chain via Scoped Session Key ke alamat lawan valid
   */
  public async fireSabotage(
    roundId: bigint,
    target: Address,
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

    const balance = await publicClient.getBalance({ address: this.sessionAccount.address });
    if (balance === 0n) {
      throw new Error('Saldo gas session key 0 MON');
    }

    const sessionWalletClient = createWalletClient({
      account: this.sessionAccount,
      chain: monadTestnet,
      transport: http(),
    });

    const gas = await estimateTightGas({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'fireSabotage',
      args: [roundId, target, targetBitPosition],
      account: this.sessionAccount.address,
    });

    return sessionWalletClient.writeContract({
      address: CONTRACT_ADDRESSES.game as Address,
      abi: MonadianGameArtifact.abi,
      functionName: 'fireSabotage',
      args: [roundId, target, targetBitPosition],
      ...(gas ? { gas } : {}),
    });
  }

  /**
   * Membaca status state pemain on-chain
   */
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
