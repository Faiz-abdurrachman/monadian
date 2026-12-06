import { useState, useEffect, useCallback, useRef } from 'react';
import { Board3D, Board3DHandle, getPieceThemeIndex, CANDY_THEMES } from './components/Board3D';
import { HandTray } from './components/HandTray';
import { GamePauseModal } from './components/GamePauseModal';
import { GameOverModal } from './components/GameOverModal';
import { LaserBeams, BeamInstance } from './components/LaserBeams';
import { IncomingAttackBanner } from './components/IncomingAttackBanner';
import { LobbyQRModal } from './components/LobbyQRModal';
import { HowToPlayModal } from './components/HowToPlayModal';
import { PitchDeckModal } from './components/PitchDeckModal';
import { LobbyLandingView, GuestRoomInfo } from './components/LobbyLandingView';
import { CreateArenaModal, ArenaConfig } from './components/CreateArenaModal';
import { HostArenaView } from './components/HostArenaView';
import { CameraQrScannerModal } from './components/CameraQrScannerModal';
import { FaucetModal } from './components/FaucetModal';
import { AmbientPlayStage } from './components/AmbientPlayStage';
import { MonadianLogoMark } from './components/MonadianLogo';
import { MonaBunnyMascot } from './components/MonaBunnyMascot';
import {
  TrophyBadgeIcon,
  PrizeCoinIcon,
  BlossomPetalIcon,
  KoSkullIcon,
  FrostShardIcon,
  ToxicCubeIcon,
  GlitchGemIcon,
  ManaBoltIcon,
  StarScoreIcon,
  SpectateEyeIcon,
  ZenRingIcon,
  FinishFlagIcon,
} from './components/MonadianIcons';
import { formatEther, zeroHash, type Address, type Hex } from 'viem';
import {
  CombatAttack,
  consumePlayerInbox,
  evaluateBotCombat,
  findRandomEmptyCell,
  pickSmartSabotageBit,
  OpponentState,
  WeaponType,
} from './engine/combatEngine';
import {
  PIECES,
  isBitSet,
  getMaskAt,
  placePiece,
  clearLines,
  calculateMana,
  canPlaceAnyPiece,
  canPlaceSinglePiece,
  findBestPlacement,
} from './engine/bitwise';
import { sounds } from './engine/audio';
import {
  sessionEngine,
  countBoardBits,
  deriveDeterministicHand,
  AttackTypeCode,
  type AttackTypeValue,
  type WalletAuthMethod,
} from './engine/sessionKey';
import {
  claimMonadTestnetFaucet,
  isMonadTestnetActive,
  FAUCET_AUTO_CLAIM_THRESHOLD_MON,
  FAUCET_LOW_BALANCE_THRESHOLD_MON,
  hasAttemptedAutoFaucet,
  markAutoFaucetAttempted,
  type FaucetClaimResult,
} from './engine/faucet';
import { useMonadianAuth } from './providers/AuthBridgeProvider';
import { Pause, Volume2, VolumeX, Timer, Crosshair, Check, Loader2 } from 'lucide-react';
import { useLanguage } from './locales/LanguageContext';

const INITIAL_OPPONENTS: OpponentState[] = Array.from({ length: 15 }, (_, i) => ({
  id: `bot-${i + 1}`,
  name: `Pemain_${i + 2}`,
  isAlive: true,
  boardFillPercent: Math.floor(Math.random() * 25) + 20,
  sabotaged: false,
  mana: Math.floor(Math.random() * 25),
  lastAttackTime: Date.now(),
}));

export function App() {
  const { language } = useLanguage();

  // View State (Lobby Landing vs Host Screen vs Battle Arena)
  const [currentView, setCurrentView] = useState<'lobby' | 'host' | 'game'>('lobby');
  const [playerName, setPlayerName] = useState<string>('Pemain_1');

  // Tournament Arena State (Mode 1: P2P Buy-in vs Mode 2: Sponsored Bounty)
  const [isCreateArenaOpen, setIsCreateArenaOpen] = useState<boolean>(false);
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState<boolean>(false);
  const [activeArenaConfig, setActiveArenaConfig] = useState<ArenaConfig | null>(null);
  const [joinedPlayers, setJoinedPlayers] = useState<string[]>([]);
  const [guestRoomInfo, setGuestRoomInfo] = useState<GuestRoomInfo | null>(null);

  // Game State
  const [board, setBoard] = useState<bigint>(0n);
  const [sabotageMask, setSabotageMask] = useState<bigint>(0n);
  const [cellColors, setCellColors] = useState<(number | null)[]>(() => Array(64).fill(null));
  const [score, setScore] = useState<number>(0);
  const [mana, setMana] = useState<number>(0);
  const [comboStreak, setComboStreak] = useState<number>(0);
  const [maxCombo, setMaxCombo] = useState<number>(1);
  const [sabotageSentCount, setSabotageSentCount] = useState<number>(0);
  const [timeLeft, setTimeLeft] = useState<number>(60);
  const [isGameOver, setIsGameOver] = useState<boolean>(false);
  const [isWinner, setIsWinner] = useState<boolean>(false);
  const [rank, setRank] = useState<number>(1);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isAttackedFlash, setIsAttackedFlash] = useState<boolean>(false);

  // Combat Inbox & Visual FX State
  const [pendingAttacks, setPendingAttacks] = useState<CombatAttack[]>([]);
  const [activeBeams, setActiveBeams] = useState<BeamInstance[]>([]);
  const [isQrModalOpen, setIsQrModalOpen] = useState<boolean>(false);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState<boolean>(false);
  const [isPitchDeckOpen, setIsPitchDeckOpen] = useState<boolean>(false);

  // Hand pieces (3 pieces per cycle)
  const [pieces, setPieces] = useState<number[]>([1, 9, 3]); // Line H2, Sqr 2x2, Line H3
  const [used, setUsed] = useState<boolean[]>([false, false, false]);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(0);

  // Drag and Drop State
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragCoords, setDragCoords] = useState<{ x: number; y: number } | null>(null);
  const [draggedSlot, setDraggedSlot] = useState<number | null>(null);
  const [boardCellSize, setBoardCellSize] = useState<number>(38);

  // Ghost Indicator & Explosive Clear Spectacle
  const [hoverCoords, setHoverCoords] = useState<{ x: number; y: number } | null>(null);
  const [clearingRows, setClearingRows] = useState<number[]>([]);
  const [clearingCols, setClearingCols] = useState<number[]>([]);
  const [clearBanner, setClearBanner] = useState<{ text: string; subtext?: string } | null>(null);
  const [comboNotification, setComboNotification] = useState<{ streak: number; bonus: number } | null>(null);
  const [isShaking, setIsShaking] = useState<boolean>(false);

  // 3D Board Ref for Raycasting & Layout Measurement
  const board3DRef = useRef<Board3DHandle>(null);
  const mainBoardContainerRef = useRef<HTMLDivElement>(null);
  const [boardBoxSize, setBoardBoxSize] = useState<number>(300);

  // Dynamic Responsive Board Sizing: Always fits exact available space without overflowing
  useEffect(() => {
    if (currentView !== 'game') return;

    let rafId: number;

    const measureAndSetSize = () => {
      if (!mainBoardContainerRef.current) return;
      const rect = mainBoardContainerRef.current.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      if (width > 0 && height > 0) {
        // Reserve 40px vertical clearance for bunny ears & padding, and 16px horizontal
        const optimal = Math.floor(Math.min(width - 16, height - 40, 420));
        if (optimal > 60) {
          setBoardBoxSize((prev) => (Math.abs(prev - optimal) > 2 ? optimal : prev));
          const measuredCell = board3DRef.current?.getCellSizePx();
          if (measuredCell && measuredCell > 12) {
            setBoardCellSize(measuredCell);
          }
        }
      }
    };

    // Immediate initial measurement on entering game view
    measureAndSetSize();
    rafId = requestAnimationFrame(measureAndSetSize);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          const optimal = Math.floor(Math.min(width - 16, height - 40, 420));
          if (optimal > 60) {
            cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(() => {
              setBoardBoxSize((prev) => (Math.abs(prev - optimal) > 2 ? optimal : prev));
              const measuredCell = board3DRef.current?.getCellSizePx();
              if (measuredCell && measuredCell > 12) {
                setBoardCellSize(measuredCell);
              }
            });
          }
        }
      }
    });

    if (mainBoardContainerRef.current) {
      observer.observe(mainBoardContainerRef.current);
    }
    window.addEventListener('resize', measureAndSetSize);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('resize', measureAndSetSize);
    };
  }, [currentView]);

  // Opponents & Target
  const [opponents, setOpponents] = useState<OpponentState[]>(INITIAL_OPPONENTS);
  const [selectedTargetId, setSelectedTargetId] = useState<string>('bot-1');

  // Network Demo Mode Toggle, Wallet Connection, Active On-Chain Round & Session Key
  const [isLiveTestnet, setIsLiveTestnet] = useState<boolean>(() => !!sessionEngine.getUserAddress());
  const [activeRoundId, setActiveRoundId] = useState<bigint | null>(null);
  const [roundCreatorAddress, setRoundCreatorAddress] = useState<string | null>(null);
  const [roundWeaponsEnabled, setRoundWeaponsEnabled] = useState<boolean>(true);
  const [roundStartTime, setRoundStartTime] = useState<number>(0);
  const [roundDurationSec, setRoundDurationSec] = useState<number>(60);
  const [isSelfEliminated, setIsSelfEliminated] = useState<boolean>(false);
  const [selfFinishRank, setSelfFinishRank] = useState<number>(0);
  const [toxicSlots, setToxicSlots] = useState<boolean[]>([false, false, false]);
  const [hasClaimedCurrentPrize, setHasClaimedCurrentPrize] = useState<boolean>(false);
  const [sessionAddress, setSessionAddress] = useState<string | null>(null);
  const [userAddress, setUserAddress] = useState<string | null>(() => sessionEngine.getUserAddress());
  const [isConnectingWallet, setIsConnectingWallet] = useState<boolean>(false);
  const [txNotice, setTxNotice] = useState<string | null>(null);
  const [claimableMon, setClaimableMon] = useState<string>('0');
  const [isClaimingVault, setIsClaimingVault] = useState<boolean>(false);
  const [sessionBalanceMon, setSessionBalanceMon] = useState<string>('0');
  const [isFundingSession, setIsFundingSession] = useState<boolean>(false);
  const [isSweepingGas, setIsSweepingGas] = useState<boolean>(false);
  const [isCancellingRound, setIsCancellingRound] = useState<boolean>(false);
  const [isFinalizingOnChain, setIsFinalizingOnChain] = useState<boolean>(false);
  const [onChainTimestamp, setOnChainTimestamp] = useState<number>(0);
  const [sponsorRefundInfo, setSponsorRefundInfo] = useState<{ roundId: string; amountMon: string } | null>(null);
  const [isClaimingSponsorRefund, setIsClaimingSponsorRefund] = useState<boolean>(false);
  const [isFrostLocked, setIsFrostLocked] = useState<boolean>(false);
  const lastInboxMaskRef = useRef<bigint>(0n);
  const lastToxicCountRef = useRef<number>(0);
  const lastFrostActiveRef = useRef<boolean>(false);
  const lastAppliedBlockRef = useRef<number>(0);
  const clearAnimTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [arenaSetupState, setArenaSetupState] = useState<{
    title: string;
    subtitle: string;
    steps: { id: string; label: string; status: 'done' | 'active' | 'pending' }[];
  } | null>(null);
  const [isJoiningRoom, setIsJoiningRoom] = useState<boolean>(false);
  const [isStartingRound, setIsStartingRound] = useState<boolean>(false);
  const [isDisconnecting, setIsDisconnecting] = useState<boolean>(false);
  const [pendingJoinConfirm, setPendingJoinConfirm] = useState<{
    roundId: bigint;
    entryFeeMon: string;
    entryFeeWei: bigint;
    prizePoolMon: string;
    durationSeconds: number;
    weaponsEnabled: boolean;
    playerCount: number;
    maxPlayers: number;
  } | null>(null);
  const fundingInFlightRef = useRef<boolean>(false);
  const creatingArenaRef = useRef<boolean>(false);
  const joiningRoomRef = useRef<boolean>(false);
  const startingRoundRef = useRef<boolean>(false);
  const disconnectingRef = useRef<boolean>(false);
  const enteredRoundIdRef = useRef<string | null>(null);
  const roundSeedRef = useRef<Hex | null>(null);
  const handCycleRef = useRef<number>(0);
  const [isHandSyncing, setIsHandSyncing] = useState<boolean>(false);
  const lastSyncedGoogleAddrRef = useRef<string | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; pointerId: number | null }>({
    x: 0,
    y: 0,
    pointerId: null,
  });
  const hasDraggedRef = useRef<boolean>(false);
  const activeUserRef = useRef<string | null>(userAddress);
  activeUserRef.current = userAddress;
  const activeRoundIdRef = useRef<bigint | null>(activeRoundId);
  activeRoundIdRef.current = activeRoundId;
  const currentViewRef = useRef<'lobby' | 'host' | 'game'>(currentView);
  currentViewRef.current = currentView;

  const showNotice = useCallback((msg: string | null, durationMs: number = 4000) => {
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setTxNotice(msg);
    if (msg && durationMs > 0) {
      noticeTimerRef.current = setTimeout(() => {
        setTxNotice(null);
        noticeTimerRef.current = null;
      }, durationMs);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      if (clearAnimTimerRef.current) clearTimeout(clearAnimTimerRef.current);
    };
  }, []);

  // Dual-Auth (Privy Google Embedded Wallet + Classic Web3 Wallet) & Hybrid Faucet State
  const {
    isPrivyConfigured,
    isGoogleAuthenticating,
    googleEmail,
    googleWalletAddress,
    loginWithGoogle,
    logoutGoogle,
    exportGoogleWallet,
  } = useMonadianAuth();
  const [authMethod, setAuthMethod] = useState<WalletAuthMethod | null>(() =>
    sessionEngine.getAuthMethod()
  );
  const [mainBalanceMon, setMainBalanceMon] = useState<string>('0');
  const [hasLoadedMainBalance, setHasLoadedMainBalance] = useState<boolean>(false);
  const [isFaucetModalOpen, setIsFaucetModalOpen] = useState<boolean>(false);
  const [isClaimingFaucet, setIsClaimingFaucet] = useState<boolean>(false);
  const [faucetResult, setFaucetResult] = useState<FaucetClaimResult | null>(null);
  const isTestnetFaucetAvailable = isMonadTestnetActive();
  const isFaucetEligible =
    isTestnetFaucetAvailable &&
    Boolean(userAddress) &&
    hasLoadedMainBalance &&
    Number(mainBalanceMon) < FAUCET_LOW_BALANCE_THRESHOLD_MON;

  const refreshOnChainBalances = useCallback(async (addrOverride?: string | null) => {
    const targetAddr = (addrOverride ?? userAddress) as Address | null;
    try {
      const [sessBal, claimWei, mainRes] = await Promise.all([
        sessionEngine.getSessionBalance().catch(() => null),
        targetAddr ? sessionEngine.getClaimableBalance(targetAddr).catch(() => null) : Promise.resolve(0n),
        targetAddr
          ? sessionEngine
              .getMainWalletBalance(targetAddr)
              .then((res) => ({ ok: true as const, mon: res.mon }))
              .catch(() => ({ ok: false as const, mon: '' }))
          : Promise.resolve({ ok: false as const, mon: '0' }),
      ]);
      if (sessBal) setSessionBalanceMon(sessBal.mon);
      if (claimWei !== null) setClaimableMon(formatEther(claimWei));
      // Hanya tandai hasLoadedMainBalance=true jika RPC getBalance benar-benar sukses (hindari false-0 auto-faucet saat RPC error)
      if (targetAddr && mainRes.ok) {
        if (!activeUserRef.current || activeUserRef.current.toLowerCase() === targetAddr.toLowerCase()) {
          setMainBalanceMon(mainRes.mon);
          setHasLoadedMainBalance(true);
        }
      } else if (!targetAddr) {
        setMainBalanceMon('0');
        setHasLoadedMainBalance(false);
      }
    } catch {}
  }, [userAddress]);

  // Sinkronkan Google Embedded Wallet (Privy) 1x per alamat agar toggle bahasa tidak mereset saldo/toast
  useEffect(() => {
    if (!googleWalletAddress) {
      lastSyncedGoogleAddrRef.current = null;
      return;
    }
    const lower = googleWalletAddress.toLowerCase();
    if (lastSyncedGoogleAddrRef.current === lower) return;
    lastSyncedGoogleAddrRef.current = lower;
    setUserAddress(googleWalletAddress);
    setAuthMethod('google');
    setIsLiveTestnet(true);
    setHasLoadedMainBalance(false);
    refreshOnChainBalances(googleWalletAddress);
    showNotice(
      language === 'id'
        ? `Masuk via Google. Wallet Monad siap: ${googleWalletAddress.slice(0, 6)}...${googleWalletAddress.slice(-4)}`
        : `Signed in with Google. Monad Wallet ready: ${googleWalletAddress.slice(0, 6)}...${googleWalletAddress.slice(-4)}`,
      4000
    );
  }, [googleWalletAddress, language, refreshOnChainBalances, showNotice]);

  // Dengarkan perubahan akun pada injected wallet (MetaMask/Rabby) agar signer tidak stale (FE-M2)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const eth = (window as unknown as { ethereum?: any }).ethereum;
    if (!eth || typeof eth.on !== 'function') return;

    const onAccountsChanged = (accounts: string[]) => {
      if (sessionEngine.getAuthMethod() === 'google') return;
      const next = accounts && accounts[0] ? (accounts[0] as Address) : null;
      sessionEngine.syncInjectedAccount(next);
      enteredRoundIdRef.current = null;
      setUserAddress(next);
      setAuthMethod(next ? 'wallet' : null);
      setHasLoadedMainBalance(false);
      setActiveRoundId(null);
      setActiveArenaConfig(null);
      setSponsorRefundInfo(null);
      setPendingJoinConfirm(null);
      if (next) {
        refreshOnChainBalances(next);
      } else {
        setMainBalanceMon('0');
        setClaimableMon('0');
      }
    };

    eth.on('accountsChanged', onAccountsChanged);
    return () => {
      if (typeof eth.removeListener === 'function') {
        eth.removeListener('accountsChanged', onAccountsChanged);
      }
    };
  }, [refreshOnChainBalances]);

  useEffect(() => {
    refreshOnChainBalances();
  }, [refreshOnChainBalances, currentView, isGameOver]);

  const handleClaimVaultBalance = async () => {
    setIsClaimingVault(true);
    try {
      const hash = await sessionEngine.claimPrize();
      await refreshOnChainBalances();
      showNotice(
        language === 'id'
          ? `🎉 Saldo Vault berhasil diklaim! Tx: ${hash.slice(0, 10)}...`
          : `🎉 Vault balance claimed! Tx: ${hash.slice(0, 10)}...`,
        5000
      );
    } catch (err: any) {
      showNotice(`⚠️ ${err?.shortMessage || err?.message || 'Klaim gagal'}`, 4000);
    } finally {
      setIsClaimingVault(false);
    }
  };

  const handleClaimSponsorRefund = async () => {
    if (!sponsorRefundInfo) return;
    setIsClaimingSponsorRefund(true);
    try {
      const hash = await sessionEngine.claimSponsorRefund(BigInt(sponsorRefundInfo.roundId));
      setSponsorRefundInfo(null);
      await refreshOnChainBalances();
      showNotice(
        language === 'id'
          ? `🎁 Refund Bounty Sponsor 100% berhasil ditarik! Tx: ${hash.slice(0, 10)}...`
          : `🎁 100% Sponsor Bounty refund claimed! Tx: ${hash.slice(0, 10)}...`,
        5000
      );
    } catch (err: any) {
      showNotice(`⚠️ ${err?.shortMessage || err?.message || 'Gagal klaim refund sponsor'}`, 4000);
    } finally {
      setIsClaimingSponsorRefund(false);
    }
  };

  const handleFundSessionKey = async () => {
    if (fundingInFlightRef.current) return;
    fundingInFlightRef.current = true;
    setIsFundingSession(true);
    try {
      const hash = await sessionEngine.fundSessionKey('0.25');
      await refreshOnChainBalances();
      showNotice(
        language === 'id'
          ? `Gas Session Key +0.25 MON siap (21k gas) · Tx ${hash.slice(0, 10)}`
          : `Session Key funded +0.25 MON (21k gas) · Tx ${hash.slice(0, 10)}`,
        4500
      );
    } catch (err: any) {
      showNotice(`${err?.shortMessage || err?.message || 'Top-up gas dibatalkan'}`, 4000);
    } finally {
      fundingInFlightRef.current = false;
      setIsFundingSession(false);
    }
  };

  /**
   * Otomatis mengisi +0.25 MON gas Session Key SEBELUM masuk PvP jika saldo session < 0.06 MON
   * dan dompet utama memiliki ruang cukup (>= extraReserveMon + 0.35 MON). Dilindungi mutex anti-double-fund.
   */
  const ensureSessionKeyGas = useCallback(
    async (targetAddr?: Address | null, extraReserveMon = 0, silent = false): Promise<boolean> => {
      if (fundingInFlightRef.current) return false;
      fundingInFlightRef.current = true;
      try {
        const activeAddr = targetAddr ?? sessionEngine.getUserAddress();
        if (!activeAddr) return false;
        const [sessBal, mainBal] = await Promise.all([
          sessionEngine.getSessionBalance().catch(() => ({ wei: 0n, mon: '0' })),
          sessionEngine.getMainWalletBalance(activeAddr).catch(() => ({ wei: 0n, mon: '0' })),
        ]);
        const sessMon = Number(sessBal.mon);
        const mainMon = Number(mainBal.mon);
        if (sessMon >= 0.06) return true;
        if (mainMon < extraReserveMon + 0.35) return false;

        setIsFundingSession(true);
        if (!silent) {
          showNotice(
            language === 'id'
              ? 'Mengisi otomatis +0.25 MON gas Session Key untuk gerak 0-popup (100% bisa ditarik kembali)...'
              : 'Auto-funding +0.25 MON Session Key gas for 0-popup moves (100% sweepable)...',
            0
          );
        }
        await sessionEngine.fundSessionKey('0.25');
        await refreshOnChainBalances(activeAddr);
        return true;
      } catch (err: any) {
        console.info('Auto-fund session gas skipped:', err?.shortMessage || err?.message || err);
        return false;
      } finally {
        fundingInFlightRef.current = false;
        setIsFundingSession(false);
      }
    },
    [language, refreshOnChainBalances, showNotice]
  );

  const handleSweepSessionGas = async () => {
    setIsSweepingGas(true);
    try {
      const hash = await sessionEngine.sweepSessionKeyGas();
      await refreshOnChainBalances();
      showNotice(
        language === 'id'
          ? `Sisa gas dikembalikan ke dompet utama · Tx ${hash.slice(0, 10)}`
          : `Leftover session gas swept to wallet · Tx ${hash.slice(0, 10)}`,
        4500
      );
    } catch (err: any) {
      showNotice(`${err?.shortMessage || err?.message || 'Gagal menarik sisa gas'}`, 4000);
    } finally {
      setIsSweepingGas(false);
    }
  };

  const handleCancelRound = async () => {
    if (activeRoundId === null) return;
    setIsCancellingRound(true);
    const cancelledId = activeRoundId;
    try {
      const hash = await sessionEngine.cancelRound(cancelledId);
      enteredRoundIdRef.current = null;
      activeRoundIdRef.current = null;
      setActiveRoundId(null);
      setRoundCreatorAddress(null);
      setActiveArenaConfig(null);
      setCurrentView('lobby');
      await refreshOnChainBalances();

      // Cek apakah dompet ini menyetor Sponsor Bounty pada ronde yang dibatalkan -> tampilkan tombol Tarik Bounty!
      const sponsorDep = await sessionEngine
        .getSponsorDeposit(cancelledId, (userAddress || sessionEngine.getUserAddress()) as Address | undefined)
        .catch(() => 0n);
      if (sponsorDep > 0n) {
        setSponsorRefundInfo({ roundId: cancelledId.toString(), amountMon: formatEther(sponsorDep) });
      }

      showNotice(
        language === 'id'
          ? `Ronde #${cancelledId.toString()} dibatalkan · Refund 100% MON siap diklaim di Lobi · Tx ${hash.slice(0, 10)}`
          : `Round #${cancelledId.toString()} cancelled · 100% MON refund ready in Lobby · Tx ${hash.slice(0, 10)}`,
        5500
      );
    } catch (err: any) {
      showNotice(`${err?.shortMessage || err?.message || 'Gagal membatalkan ronde'}`, 4500);
    } finally {
      setIsCancellingRound(false);
    }
  };

  const handleClaimOpponentTimeout = async (targetAddr: Address) => {
    if (activeRoundId === null) return;
    setIsFinalizingOnChain(true);
    try {
      const hash = await sessionEngine.claimTimeout(activeRoundId, targetAddr);
      const targetLower = targetAddr.toLowerCase();
      setOpponents((prev) => {
        const next = prev.map((opp) =>
          opp.walletAddress?.toLowerCase() === targetLower ? { ...opp, isAlive: false } : opp
        );
        const currentSelected = next.find((o) => o.id === selectedTargetId);
        if (!currentSelected || !currentSelected.isAlive) {
          const nextAlive = next.find((o) => o.isAlive);
          if (nextAlive) setSelectedTargetId(nextAlive.id);
        }
        return next;
      });
      await refreshOnChainBalances();
      showNotice(
        language === 'id'
          ? `Timeout AFK lawan diklaim on-chain · Tx ${hash.slice(0, 10)}`
          : `Rival AFK timeout claimed on-chain · Tx ${hash.slice(0, 10)}`,
        4500
      );
    } catch (err: any) {
      showNotice(`${err?.shortMessage || err?.message || 'Lawan belum melewati 8 detik AFK'}`, 4000);
    } finally {
      setIsFinalizingOnChain(false);
    }
  };

  const handleEndRoundByTimer = async () => {
    if (activeRoundId === null) return;
    setIsFinalizingOnChain(true);
    try {
      const hash = await sessionEngine.endRoundByTimer(activeRoundId);
      await refreshOnChainBalances();
      showNotice(
        language === 'id'
          ? `🏁 Ronde difinalisasi on-chain! Tx: ${hash.slice(0, 10)}...`
          : `🏁 Round finalized on-chain! Tx: ${hash.slice(0, 10)}...`,
        4500
      );
    } catch (err: any) {
      showNotice(`⚠️ ${err?.shortMessage || err?.message || 'Durasi ronde on-chain belum berakhir'}`, 4000);
    } finally {
      setIsFinalizingOnChain(false);
    }
  };

  // Ekstrak roundId numerik murni dari QR/URL (JANGAN pernah mempercayai parameter pot/entryFee dari URL/QR)
  const extractCanonicalRoundId = (raw: string): bigint | null => {
    try {
      const trimmed = raw.trim();
      if (/^#?\d+$/.test(trimmed)) {
        const id = BigInt(trimmed.replace(/^#/, ''));
        return id > 0n ? id : null;
      }
      const queryPart = trimmed.includes('?') ? trimmed.substring(trimmed.indexOf('?')) : `?${trimmed}`;
      const params = new URLSearchParams(queryPart);
      const candidate = params.get('roundId') || params.get('room');
      if (candidate && /^\d+$/.test(candidate.trim())) {
        const id = BigInt(candidate.trim());
        return id > 0n ? id : null;
      }
    } catch {}
    return null;
  };

  // Sync 3 deterministik pieces + roundSeed & handCycle dari kontrak MonadianGame (1:1 parity on-chain)
  const syncOnChainHand = useCallback(async (roundId: bigint, playerAddr: Address) => {
    try {
      const [hand, st] = await Promise.all([
        sessionEngine.getHandPieces(roundId, playerAddr),
        sessionEngine.getPlayerStateTyped(roundId, playerAddr).catch(() => null),
      ]);
      if (hand.roundSeed && hand.roundSeed !== zeroHash) {
        roundSeedRef.current = hand.roundSeed;
      }
      if (st) {
        handCycleRef.current = st.handCycle;
      }
      if (hand.pieces.length === 3) {
        setPieces(hand.pieces);
        setUsed(hand.used);
        const firstUnused = hand.used.findIndex((u) => !u);
        setSelectedSlot(firstUnused === -1 ? 0 : firstUnused);
        setIsHandSyncing(false);
      }
    } catch (err) {
      console.warn('getHandPieces sync note:', err);
    }
  }, []);

  // Masuk langsung ke arena PvP on-chain dengan daftar lawan kanonis & tangan deterministik
  const enterOnChainMatch = useCallback(
    async (
      roundId: bigint,
      players: Address[],
      selfAddrOverride?: Address | null,
      meta?: { weaponsEnabled?: boolean; durationSeconds?: number }
    ) => {
      const roundKey = roundId.toString();
      if (enteredRoundIdRef.current === roundKey) return;
      enteredRoundIdRef.current = roundKey;

      const selfAddr = (selfAddrOverride || sessionEngine.getUserAddress() || userAddress) as Address | null;
      const myLower = selfAddr?.toLowerCase();
      const rivalAddresses = players.filter((a) => a.toLowerCase() !== myLower);

      const opponentsList: OpponentState[] = rivalAddresses.map((addr, idx) => ({
        id: `rival-${idx + 1}`,
        name: `${addr.slice(0, 6)}...${addr.slice(-4)}`,
        walletAddress: addr,
        board: 0n,
        pendingInbox: 0n,
        pendingToxicCharges: 0,
        pendingFrostActive: false,
        isAlive: true,
        boardFillPercent: 0,
        sabotaged: false,
        mana: 0,
        score: 0,
        lastMoveTimestamp: Math.floor(Date.now() / 1000),
        lastAttackTime: Date.now(),
      }));

      if (clearAnimTimerRef.current) {
        clearTimeout(clearAnimTimerRef.current);
        clearAnimTimerRef.current = null;
      }
      setIsPaused(false);
      setIsDragging(false);
      setDraggedSlot(null);
      setDragCoords(null);
      setHoverCoords(null);
      hasDraggedRef.current = false;
      setIsShaking(false);
      setIsAttackedFlash(false);
      setClearBanner(null);
      setComboNotification(null);
      setOnChainTimestamp(0);
      showNotice(null);
      setClearingRows([]);
      setClearingCols([]);
      lastInboxMaskRef.current = 0n;
      lastToxicCountRef.current = 0;
      lastFrostActiveRef.current = false;
      lastAppliedBlockRef.current = 0;
      roundSeedRef.current = null;
      handCycleRef.current = 0;
      setIsHandSyncing(false);
      setIsFrostLocked(false);
      setIsSelfEliminated(false);
      setSelfFinishRank(0);
      setToxicSlots([false, false, false]);
      setHasClaimedCurrentPrize(false);
      setRoundWeaponsEnabled(meta?.weaponsEnabled ?? true);
      setRoundDurationSec(meta?.durationSeconds ?? 60);
      setRoundStartTime(0);
      setBoard(0n);
      setSabotageMask(0n);
      setCellColors(Array(64).fill(null));
      setScore(0);
      setMana(0);
      setComboStreak(0);
      setMaxCombo(1);
      setSabotageSentCount(0);
      setPendingAttacks([]);
      setActiveBeams([]);
      setTimeLeft(meta?.durationSeconds ?? 60);
      setIsGameOver(false);
      setIsWinner(false);
      setOpponents(opponentsList);
      if (opponentsList.length > 0) {
        setSelectedTargetId(opponentsList[0].id);
      }
      if (selfAddr) {
        await syncOnChainHand(roundId, selfAddr);
      }
      await refreshOnChainBalances(selfAddr);
      // Cegah teleport ke game jika user sudah klik Kembali ke Lobi atau membatalkan ronde selama await RPC
      if (activeRoundIdRef.current !== null && activeRoundIdRef.current !== roundId) {
        return;
      }
      if (enteredRoundIdRef.current !== roundKey) {
        return;
      }
      setCurrentView('game');
    },
    [userAddress, syncOnChainHand, refreshOnChainBalances, showNotice]
  );

  // Eksekusi join setelah user mengonfirmasi modal in-app (bebas blokir window.confirm di WebView mobile!)
  const executeConfirmedJoin = useCallback(
    async (parsedRoundId: bigint) => {
      if (joiningRoomRef.current) return;
      joiningRoomRef.current = true;
      setIsJoiningRoom(true);
      setPendingJoinConfirm(null);

      try {
        // Pastikan dompet terhubung (dukung fallback Login Google untuk browser HP tanpa MetaMask)
        let activeJoinAddr = sessionEngine.getUserAddress();
        if (!activeJoinAddr) {
          const hasInjected =
            typeof window !== 'undefined' && Boolean((window as unknown as { ethereum?: unknown }).ethereum);
          if (!hasInjected && isPrivyConfigured) {
            showNotice(
              language === 'id'
                ? 'Masuk dengan Google terlebih dahulu, lalu ketuk GABUNG lagi.'
                : 'Sign in with Google first, then tap JOIN again.',
              4500
            );
            await loginWithGoogle();
            return;
          }
          activeJoinAddr = await sessionEngine.connectWallet();
          setUserAddress(activeJoinAddr);
          setAuthMethod('wallet');
        }

        // Re-verifikasi status ronde on-chain SETELAH konfirmasi user & SEBELUM mengisi gas Session Key!
        const freshInfo = await sessionEngine.getRoundOnChainInfo(parsedRoundId);
        const myLower = activeJoinAddr.toLowerCase();
        const alreadyInRound = freshInfo.players.some((a) => a.toLowerCase() === myLower);

        if (alreadyInRound && (freshInfo.status === 1 || freshInfo.status === 2)) {
          const existingConfig: ArenaConfig = {
            roomName: `Monadian Arena #${parsedRoundId.toString()}`,
            roomCode: parsedRoundId.toString(),
            onChainRoundId: parsedRoundId.toString(),
            poolType: freshInfo.entryFeeWei === 0n ? 'sponsored' : 'buyIn',
            entryFeeMon: freshInfo.entryFeeMon,
            sponsorPotMon: freshInfo.entryFeeWei === 0n ? freshInfo.prizePoolMon : '0',
            prizeScheme: freshInfo.winnerTakesAll ? 'winnerTakesAll' : 'podium',
            maxPlayers: freshInfo.maxPlayers,
            hostName: freshInfo.creator
              ? `${freshInfo.creator.slice(0, 6)}...${freshInfo.creator.slice(-4)}`
              : 'Host.mon',
          };
          activeRoundIdRef.current = parsedRoundId;
          setActiveRoundId(parsedRoundId);
          setRoundCreatorAddress(freshInfo.creator);
          setRoundWeaponsEnabled(freshInfo.weaponsEnabled);
          setActiveArenaConfig(existingConfig);
          setJoinedPlayers(freshInfo.players.map((addr) => `${addr.slice(0, 6)}...${addr.slice(-4)}`));
          setGuestRoomInfo(null);
          if (freshInfo.status === 2) {
            await enterOnChainMatch(parsedRoundId, freshInfo.players, activeJoinAddr, {
              weaponsEnabled: freshInfo.weaponsEnabled,
              durationSeconds: freshInfo.durationSeconds,
            });
          } else {
            setCurrentView('host');
          }
          return;
        }

        if (freshInfo.status !== 1) {
          showNotice(
            language === 'id'
              ? `Ronde #${parsedRoundId.toString()} sudah penuh atau tidak lagi menerima peserta.`
              : `Round #${parsedRoundId.toString()} is already full or no longer open.`,
            4500
          );
          return;
        }

        const gasReady = await ensureSessionKeyGas(
          activeJoinAddr,
          Number(freshInfo.entryFeeMon || '0')
        );

        showNotice(
          language === 'id'
            ? `Menyetor tiket terverifikasi ${freshInfo.entryFeeMon} MON ke MonadianVault...`
            : `Depositing verified ${freshInfo.entryFeeMon} MON entry fee to MonadianVault...`,
          0
        );

        const { hash } = await sessionEngine.joinRound(parsedRoundId);
        const connectedAddr = sessionEngine.getUserAddress() || activeJoinAddr;
        if (connectedAddr) {
          setUserAddress(connectedAddr);
        }
        setIsLiveTestnet(true);

        const updatedInfo = await sessionEngine.getRoundOnChainInfo(parsedRoundId);

        const verifiedConfig: ArenaConfig = {
          roomName: `Monadian Arena #${parsedRoundId.toString()}`,
          roomCode: parsedRoundId.toString(),
          onChainRoundId: parsedRoundId.toString(),
          poolType: updatedInfo.entryFeeWei === 0n ? 'sponsored' : 'buyIn',
          entryFeeMon: updatedInfo.entryFeeMon,
          sponsorPotMon: updatedInfo.entryFeeWei === 0n ? updatedInfo.prizePoolMon : '0',
          prizeScheme: updatedInfo.winnerTakesAll ? 'winnerTakesAll' : 'podium',
          maxPlayers: updatedInfo.maxPlayers,
          hostName: updatedInfo.creator
            ? `${updatedInfo.creator.slice(0, 6)}...${updatedInfo.creator.slice(-4)}`
            : 'Host.mon',
        };

        activeRoundIdRef.current = parsedRoundId;
        setActiveRoundId(parsedRoundId);
        setRoundCreatorAddress(updatedInfo.creator);
        setRoundWeaponsEnabled(updatedInfo.weaponsEnabled);
        setActiveArenaConfig(verifiedConfig);
        setJoinedPlayers(
          updatedInfo.players.map((addr) => `${addr.slice(0, 6)}...${addr.slice(-4)}`)
        );
        setGuestRoomInfo(null);
        sounds.playPickup();

        // Jika lobi penuh (mis. 1v1 maxPlayers=2), kontrak langsung memulai ronde (status=2 ACTIVE)!
        // Segera masuk ke layar game agar tidak terkena AFK_TIMEOUT 8 detik.
        if (updatedInfo.status === 2) {
          await enterOnChainMatch(parsedRoundId, updatedInfo.players, connectedAddr, {
            weaponsEnabled: updatedInfo.weaponsEnabled,
            durationSeconds: updatedInfo.durationSeconds,
          });
          showNotice(
            language === 'id'
              ? gasReady
                ? `Ronde #${parsedRoundId.toString()} langsung dimulai. Gas Session Key siap (0-popup).`
                : `Ronde #${parsedRoundId.toString()} langsung dimulai. Isi gas Session Key jika 0 MON.`
              : gasReady
              ? `Round #${parsedRoundId.toString()} auto-started. Session Key gas ready (0-popup).`
              : `Round #${parsedRoundId.toString()} auto-started. Fund Session Key if 0 MON.`,
            5000
          );
        } else {
          setCurrentView('host');
          showNotice(
            language === 'id'
              ? gasReady
                ? `Tiket terbayar & gas Session Key siap · Ronde #${parsedRoundId.toString()} (${hash.slice(0, 8)})`
                : `Tiket terbayar & Session Key aktif · Ronde #${parsedRoundId.toString()} (${hash.slice(0, 8)})`
              : gasReady
              ? `Entry paid & Session Key gas funded · Round #${parsedRoundId.toString()} (${hash.slice(0, 8)})`
              : `Entry paid & Session Key authorized · Round #${parsedRoundId.toString()} (${hash.slice(0, 8)})`,
            5000
          );
        }
      } catch (err: any) {
        console.warn('On-chain joinRound error:', err);
        showNotice(
          language === 'id'
            ? `Gagal gabung on-chain: ${err?.shortMessage || err?.message || 'Transaksi dibatalkan'}`
            : `On-chain join failed: ${err?.shortMessage || err?.message || 'Transaction cancelled'}`,
          4500
        );
      } finally {
        joiningRoomRef.current = false;
        setIsJoiningRoom(false);
      }
    },
    [language, isPrivyConfigured, loginWithGoogle, enterOnChainMatch, ensureSessionKeyGas, showNotice]
  );

  // Join Arena via Camera QR Scan atau klik tombol eksplisit GABUNG — selalu validasi entryFee langsung dari on-chain!
  const handleScanQrSuccess = useCallback(
    async (scannedData: string) => {
      if (joiningRoomRef.current) return;
      const parsedRoundId = extractCanonicalRoundId(scannedData);
      if (!parsedRoundId) {
        showNotice(
          language === 'id'
            ? 'QR / kode arena tidak memiliki ID ronde on-chain yang valid.'
            : 'QR / room code does not contain a valid on-chain round ID.',
          4000
        );
        return;
      }

      joiningRoomRef.current = true;
      setIsJoiningRoom(true);
      try {
        showNotice(
          language === 'id'
            ? `Memverifikasi Ronde #${parsedRoundId.toString()} di blockchain Monad...`
            : `Verifying Round #${parsedRoundId.toString()} on Monad blockchain...`,
          0
        );

        const roundInfo = await sessionEngine.getRoundOnChainInfo(parsedRoundId);
        const currentAddr = sessionEngine.getUserAddress();
        const alreadyJoined =
          Boolean(currentAddr) &&
          roundInfo.players.some((a) => a.toLowerCase() === currentAddr!.toLowerCase());

        if (alreadyJoined && (roundInfo.status === 1 || roundInfo.status === 2)) {
          showNotice(null);
          joiningRoomRef.current = false;
          setIsJoiningRoom(false);
          await executeConfirmedJoin(parsedRoundId);
          return;
        }

        if (roundInfo.status !== 1) {
          showNotice(
            language === 'id'
              ? `Ronde #${parsedRoundId.toString()} sudah tidak menerima peserta (Status: ${roundInfo.status}).`
              : `Round #${parsedRoundId.toString()} is no longer open for matchmaking.`,
            4500
          );
          return;
        }

        showNotice(null);
        setPendingJoinConfirm({
          roundId: parsedRoundId,
          entryFeeMon: roundInfo.entryFeeMon,
          entryFeeWei: roundInfo.entryFeeWei,
          prizePoolMon: roundInfo.prizePoolMon,
          durationSeconds: roundInfo.durationSeconds,
          weaponsEnabled: roundInfo.weaponsEnabled,
          playerCount: roundInfo.players.length,
          maxPlayers: roundInfo.maxPlayers,
        });
      } catch (err: any) {
        console.warn('On-chain round verify error:', err);
        showNotice(
          language === 'id'
            ? `Gagal membaca ronde on-chain: ${err?.shortMessage || err?.message || 'Coba lagi'}`
            : `Failed to verify on-chain round: ${err?.shortMessage || err?.message || 'Try again'}`,
          4500
        );
      } finally {
        joiningRoomRef.current = false;
        setIsJoiningRoom(false);
      }
    },
    [language, executeConfirmedJoin, showNotice]
  );

  // Inisialisasi Scoped Ephemeral Session Key & preview undangan URL (TANPA auto-trigger transaksi wallet!)
  useEffect(() => {
    const s = sessionEngine.loadOrCreateSessionKey();
    setSessionAddress(s.address);
    const existingUser = sessionEngine.getUserAddress();
    if (existingUser) setUserAddress(existingUser);

    if (typeof window !== 'undefined' && window.location.search) {
      const inviteRoundId = extractCanonicalRoundId(window.location.search);
      if (inviteRoundId) {
        // HANYA baca metadata kanonis dari blockchain untuk preview banner — user wajib klik tombol GABUNG secara eksplisit
        sessionEngine
          .getRoundOnChainInfo(inviteRoundId)
          .then((info) => {
            if (info.status === 1) {
              setGuestRoomInfo({
                roomCode: inviteRoundId.toString(),
                mode: info.entryFeeWei === 0n ? 'sponsored' : 'buyIn',
                pot: info.entryFeeWei === 0n ? info.prizePoolMon : info.entryFeeMon,
              });
            }
          })
          .catch(() => {
            // Abaikan undangan ronde yang tidak valid di on-chain
          });
      }
    }
  }, []);

  // Mulai BGM arcade prosedural saat interaksi pertama user
  useEffect(() => {
    const handleFirstGesture = () => {
      sounds.startBGM();
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
    window.addEventListener('pointerdown', handleFirstGesture, { once: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, []);

  const handleConnectWallet = async () => {
    setIsConnectingWallet(true);
    try {
      const account = await sessionEngine.connectWallet();
      setUserAddress(account);
      setAuthMethod('wallet');
      setIsLiveTestnet(true);
      setHasLoadedMainBalance(false);
      refreshOnChainBalances(account);
      sounds.playPickup();
      showNotice(
        language === 'id'
          ? `Terhubung: ${account.slice(0, 6)}...${account.slice(-4)} (Monad 10143)`
          : `Connected: ${account.slice(0, 6)}...${account.slice(-4)} (Monad 10143)`,
        3500
      );
    } catch (e: any) {
      console.warn('Wallet connection error / fallback:', e);
      showNotice(
        language === 'id'
          ? (e.message?.includes('tidak terdeteksi')
              ? '🦊 Pasang MetaMask / Rabby atau gunakan Masuk dengan Google!'
              : 'Koneksi wallet dibatalkan')
          : (e.message || 'Wallet connection cancelled'),
        3500
      );
    } finally {
      setIsConnectingWallet(false);
    }
  };

  const handleLoginWithGoogle = async () => {
    sounds.playPickup();
    const res = await loginWithGoogle();
    if (!res.ok) {
      if (res.reason === 'NOT_CONFIGURED') {
        showNotice(
          language === 'id'
            ? '⚙️ Login Google siap aktif setelah VITE_PRIVY_APP_ID dipasang di Vercel (gratis di dashboard.privy.io).'
            : '⚙️ Google Login activates once VITE_PRIVY_APP_ID is set in Vercel (free at dashboard.privy.io).',
          5000
        );
      } else if (res.reason === 'NOT_READY') {
        showNotice(
          language === 'id'
            ? '⏳ Menyiapkan layanan Login Google... coba klik lagi sebentar.'
            : '⏳ Initializing Google Login... please click again in a moment.',
          5000
        );
      } else {
        showNotice(`⚠️ ${res.message || (language === 'id' ? 'Login Google dibatalkan' : 'Google login cancelled')}`, 5000);
      }
    }
  };

  const handleExportGoogleWallet = async () => {
    sounds.playPickup();
    const ok = await exportGoogleWallet();
    if (!ok) {
      showNotice(
        language === 'id'
          ? '⚠️ Backup key hanya tersedia saat login memakai akun Google.'
          : '⚠️ Key export is only available when signed in with Google.',
        3500
      );
    }
  };

  const autoFaucetTriggeredRef = useRef<Set<string>>(new Set());

  const handleClaimFaucet = useCallback(
    async (isAuto = false) => {
      const requestedAddr = userAddress;
      if (!requestedAddr) {
        if (!isAuto) {
          showNotice(
            language === 'id'
              ? 'Hubungkan akun Google atau Wallet terlebih dahulu.'
              : 'Connect Google or Web3 Wallet first.',
            3000
          );
        }
        return;
      }

      setIsClaimingFaucet(true);
      setFaucetResult(null);
      if (isAuto) {
        showNotice(
          language === 'id'
            ? '🎁 Akun baru terdeteksi! Mengklaim 1.0 MON Testnet otomatis...'
            : '🎁 New wallet detected! Auto-claiming 1.0 free Testnet MON...',
          0
        );
      } else {
        sounds.playPickup();
      }
      try {
        const result = await claimMonadTestnetFaucet(requestedAddr);
        // Abaikan pembaruan state jika user sudah berpindah akun / logout selama request faucet berjalan
        if (!activeUserRef.current || activeUserRef.current.toLowerCase() !== requestedAddr.toLowerCase()) {
          return;
        }
        setFaucetResult(result);
        if (result.ok) {
          if (result.newBalanceMon) {
            setMainBalanceMon(result.newBalanceMon);
            setHasLoadedMainBalance(true);
          }
          await refreshOnChainBalances(requestedAddr);
          sounds.playPickup();
          showNotice(language === 'id' ? result.messageId : result.messageEn, 5500);
        } else {
          showNotice(language === 'id' ? result.messageId : result.messageEn, 5000);
          if (result.shouldOpenFallback) {
            setIsFaucetModalOpen(true);
          }
        }
      } finally {
        setIsClaimingFaucet(false);
      }
    },
    [userAddress, language, refreshOnChainBalances, showNotice]
  );

  // Zero-Click Onboarding: begitu akun baru (< 0.05 MON) terhubung di Monad Testnet 10143,
  // langsung otomatis mengklaim 1.0 MON 1x per sesi tanpa user perlu klik tombol faucet!
  useEffect(() => {
    if (
      currentView !== 'lobby' ||
      !isTestnetFaucetAvailable ||
      !userAddress ||
      !hasLoadedMainBalance ||
      isClaimingFaucet
    ) {
      return;
    }
    const bal = Number(mainBalanceMon);
    if (!Number.isFinite(bal) || bal >= FAUCET_AUTO_CLAIM_THRESHOLD_MON) {
      return;
    }
    const addrLower = userAddress.toLowerCase();
    if (autoFaucetTriggeredRef.current.has(addrLower) || hasAttemptedAutoFaucet(userAddress)) {
      return;
    }
    autoFaucetTriggeredRef.current.add(addrLower);
    markAutoFaucetAttempted(userAddress);
    handleClaimFaucet(true);
  }, [
    currentView,
    isTestnetFaucetAvailable,
    userAddress,
    hasLoadedMainBalance,
    isClaimingFaucet,
    mainBalanceMon,
    handleClaimFaucet,
  ]);

  const handleDisconnectWallet = async () => {
    if (disconnectingRef.current) return;
    disconnectingRef.current = true;
    setIsDisconnecting(true);
    try {
      const wasGoogle = authMethod === 'google' || sessionEngine.getAuthMethod() === 'google';
      // FE-M1: Selamatkan sisa gas Session Key ke dompet utama otomatis sebelum menghapus ephemeral key!
      if (Number(sessionBalanceMon || '0') > 0.003 && sessionEngine.getUserAddress()) {
        showNotice(
          language === 'id'
            ? 'Menarik sisa gas Session Key sebelum keluar...'
            : 'Sweeping leftover Session Key gas before disconnecting...',
          0
        );
        await sessionEngine.sweepSessionKeyGas().catch(() => null);
      }
      if (wasGoogle) {
        await logoutGoogle().catch(() => {});
      }
      sessionEngine.disconnect();
      enteredRoundIdRef.current = null;
      activeRoundIdRef.current = null;
      roundSeedRef.current = null;
      handCycleRef.current = 0;
      setIsHandSyncing(false);
      lastSyncedGoogleAddrRef.current = null;
      setUserAddress(null);
      setAuthMethod(null);
      setSessionAddress(null);
      setSessionBalanceMon('0');
      setClaimableMon('0');
      setSponsorRefundInfo(null);
      setPendingJoinConfirm(null);
      setActiveRoundId(null);
      setRoundCreatorAddress(null);
      setActiveArenaConfig(null);
      setIsLiveTestnet(false);
      setMainBalanceMon('0');
      setHasLoadedMainBalance(false);
      setFaucetResult(null);
      setIsFaucetModalOpen(false);
      sounds.playDrop();
      showNotice(language === 'id' ? 'Akun & Session Key terputus' : 'Account & Session Key disconnected', 2500);
    } finally {
      disconnectingRef.current = false;
      setIsDisconnecting(false);
    }
  };

  const handleToggleNetwork = async () => {
    if (!isLiveTestnet) {
      if (!userAddress) {
        await handleConnectWallet();
      } else {
        try {
          await sessionEngine.switchOrAddMonadChain();
        } catch (e) {
          console.warn('Gagal switch atau add Monad chain:', e);
        }
        setIsLiveTestnet(true);
        showNotice(language === 'id' ? 'Monad Testnet Aktif (Chain 10143)' : 'Monad Testnet Active (Chain 10143)', 2500);
      }
    } else {
      setIsLiveTestnet(false);
      showNotice(language === 'id' ? 'Kembali ke Mode Panggung (Offline Safe)' : 'Switched to Stage Demo Mode (Offline Safe)', 2500);
    }
  };

  // Generate 3 random pieces for Solo offline mode (atau delegasi ke on-chain saat activeRoundId aktif)
  const generateNewHand = useCallback(() => {
    if (activeRoundId !== null && userAddress) {
      syncOnChainHand(activeRoundId, userAddress as Address);
      return;
    }
    const newP = [
      Math.floor(Math.random() * PIECES.length),
      Math.floor(Math.random() * PIECES.length),
      Math.floor(Math.random() * PIECES.length),
    ];
    setPieces(newP);
    setUsed([false, false, false]);
    setSelectedSlot(0);
  }, [activeRoundId, userAddress, syncOnChainHand]);

  // 60-Second Round Countdown (Only active in arena game view)
  useEffect(() => {
    if (currentView !== 'game' || isGameOver || isPaused || !activeArenaConfig) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [currentView, isGameOver, isPaused, activeArenaConfig]);

  // Pada mode offline demo, deklarasi selesai secara bersih di luar updater state ketika timeLeft === 0
  useEffect(() => {
    if (
      currentView === 'game' &&
      !isGameOver &&
      !isPaused &&
      activeArenaConfig &&
      activeRoundId === null &&
      timeLeft === 0
    ) {
      handleGameOver(true);
    }
  }, [currentView, isGameOver, isPaused, activeArenaConfig, activeRoundId, timeLeft]);

  // LIVE ON-CHAIN PVP POLLER (1.6s) — sinkronisasi real state lawan, Combat Inbox, Toxic slots, & penyelesaian ronde dari Monad RPC
  useEffect(() => {
    if (currentView !== 'game' || isGameOver || activeRoundId === null || !userAddress) return;
    let cancelled = false;

    const pollLiveMatch = async () => {
      try {
        const seqBefore = sessionEngine.getMutationSeq();
        const snap = await sessionEngine.getRoundLiveSnapshot(activeRoundId, userAddress as Address);
        if (cancelled) return;

        // Buang snapshot dari node RPC fallback yang tertinggal bloknya (FE-C4)
        const prevBlock = lastAppliedBlockRef.current;
        if (snap.blockNumber > 0 && snap.blockNumber < prevBlock) {
          return;
        }
        if (snap.blockNumber > 0) {
          lastAppliedBlockRef.current = snap.blockNumber;
        }

        const isMutationStable = sessionEngine.getMutationSeq() === seqBefore;
        const isCleanSnapshot = !sessionEngine.hasPendingSessionTx() && isMutationStable;
        const canApplyInboxAlerts =
          isMutationStable && (snap.blockNumber === 0 || snap.blockNumber > prevBlock || prevBlock === 0);

        // 1. Update sisa waktu, metadata senjata & jam blok kanonis dari blockchain Monad
        setRoundWeaponsEnabled(snap.weaponsEnabled);
        if (snap.startTime > 0) setRoundStartTime(snap.startTime);
        if (snap.durationSeconds > 0) setRoundDurationSec(snap.durationSeconds);
        if (snap.blockTimestamp > 0) {
          setOnChainTimestamp(snap.blockTimestamp);
        }
        if (snap.startTime > 0 && snap.durationSeconds > 0) {
          const canonicalNow = snap.blockTimestamp > 0 ? snap.blockTimestamp : Math.floor(Date.now() / 1000);
          const remaining = Math.max(0, snap.startTime + snap.durationSeconds - canonicalNow);
          setTimeLeft(remaining);
        }

        // 2. Deteksi seluruh serangan Multi-Weapon masuk nyata dari MonadianCombat.getInboxStatus()
        if (canApplyInboxAlerts) {
          if (snap.pendingFrostActive && !lastFrostActiveRef.current) {
            lastFrostActiveRef.current = true;
            setIsFrostLocked(true);
            sounds.playSabotage();
            setIsShaking(true);
            setTimeout(() => setIsShaking(false), 600);
            setIsAttackedFlash(true);
            setTimeout(() => setIsAttackedFlash(false), 600);
            // FE-H3: merge batu sabotase ke board DAN sabotageMask sekaligus agar collision 100% akurat
            setBoard((prev) => prev | snap.pendingInbox);
            setSabotageMask((prev) => prev | snap.pendingInbox);
            showNotice(
              language === 'id'
                ? 'FROST LOCK MASUK! 3 Petak Beku + Kombo Dibekukan & Mana -50%.'
                : 'INCOMING FROST LOCK! 3 Frozen Tiles + Combo Freeze & -50% Mana.',
              4200
            );
          } else if (!snap.pendingFrostActive) {
            lastFrostActiveRef.current = false;
            setIsFrostLocked(false);
          }

          if (snap.pendingToxicCharges > lastToxicCountRef.current) {
            lastToxicCountRef.current = snap.pendingToxicCharges;
            sounds.playSabotage();
            setIsShaking(true);
            setTimeout(() => setIsShaking(false), 500);
            setIsAttackedFlash(true);
            setTimeout(() => setIsAttackedFlash(false), 500);
            showNotice(
              language === 'id'
                ? 'TOXIC HAND MASUK! Slot bidakmu dikutuk jadi Square 3x3.'
                : 'INCOMING TOXIC HAND! Your hand slot was cursed to 3x3 Square.',
              4000
            );
          } else if (snap.pendingToxicCharges < lastToxicCountRef.current) {
            lastToxicCountRef.current = snap.pendingToxicCharges;
          }

          if (snap.pendingInbox !== 0n && snap.pendingInbox !== lastInboxMaskRef.current) {
            lastInboxMaskRef.current = snap.pendingInbox;
            if (!snap.pendingFrostActive) {
              sounds.playSabotage();
              setIsShaking(true);
              setTimeout(() => setIsShaking(false), 500);
              setIsAttackedFlash(true);
              setTimeout(() => setIsAttackedFlash(false), 500);
              showNotice(
                language === 'id'
                  ? 'GLITCH STONE MASUK! Petak dibekukan & terkunci di papan.'
                  : 'INCOMING GLITCH STONE! Tile frozen on your board.',
                3500
              );
            }
            setBoard((prev) => prev | snap.pendingInbox);
            setSabotageMask((prev) => prev | snap.pendingInbox);
          } else if (snap.pendingInbox === 0n) {
            lastInboxMaskRef.current = 0n;
          }
        }

        // 3. Sinkronkan daftar lawan dari PlayerState + Combat Inbox on-chain (hindari overwrite saat fireWeapon in-flight)
        const myLower = userAddress.toLowerCase();
        const liveRivals: OpponentState[] = snap.players
          .filter((addr) => addr.toLowerCase() !== myLower)
          .map((addr, idx) => {
            const lower = addr.toLowerCase();
            const st = snap.rivalStates[lower];
            const rivalInbox = snap.rivalInboxes[lower] ?? 0n;
            const rStatus = snap.rivalInboxStatuses?.[lower];
            const rivalBoard = st ? st.board : 0n;
            const effectiveRivalBoard = rivalBoard | rivalInbox;
            const fillPct = Math.min(100, Math.round((countBoardBits(effectiveRivalBoard) / 64) * 100));
            return {
              id: `rival-${idx + 1}`,
              name: `${addr.slice(0, 6)}...${addr.slice(-4)}`,
              walletAddress: addr,
              board: rivalBoard,
              pendingInbox: rivalInbox,
              pendingToxicCharges: rStatus?.toxicCharges ?? 0,
              pendingFrostActive: Boolean(rStatus?.frostActive),
              isAlive: st ? st.isAlive : true,
              boardFillPercent: fillPct,
              sabotaged:
                rivalInbox !== 0n ||
                (rStatus?.toxicCharges ?? 0) > 0 ||
                Boolean(rStatus?.frostActive),
              mana: st ? st.mana : 0,
              score: st ? st.score : 0,
              lastMoveTimestamp: st ? st.lastMoveTimestamp : 0,
              lastAttackTime: Date.now(),
            };
          });
        if (liveRivals.length > 0 && isCleanSnapshot) {
          setOpponents(liveRivals);
          // FE-H5: Auto-switch target jika rival yang terkunci baru saja tereliminasi (KO)
          setSelectedTargetId((currId) => {
            const curr = liveRivals.find((r) => r.id === currId);
            if (curr && curr.isAlive) return currId;
            const firstAlive = liveRivals.find((r) => r.isAlive);
            return firstAlive ? firstAlive.id : currId;
          });
        }

        // 4. Simpan seed ronde deterministik (immutabel) & rekonsiliasi state diri sendiri jika bebas mutasi in-flight
        if (snap.roundSeed && snap.roundSeed !== zeroHash) {
          roundSeedRef.current = snap.roundSeed;
        }
        if (isCleanSnapshot) {
          if (clearAnimTimerRef.current) {
            clearTimeout(clearAnimTimerRef.current);
            clearAnimTimerRef.current = null;
            setClearingRows([]);
            setClearingCols([]);
            setIsShaking(false);
          }
          const effectiveBoard = snap.selfState.board | snap.pendingInbox;
          setBoard(effectiveBoard);
          setSabotageMask((prev) => (prev & effectiveBoard) | snap.pendingInbox);
          setScore(snap.selfState.score);
          setMana(snap.selfState.mana);
          setComboStreak(snap.selfState.comboStreak);
          handCycleRef.current = snap.selfState.handCycle;
          setToxicSlots([0, 1, 2].map((i) => ((snap.effectiveToxicMask >> i) & 1) !== 0));
          if (snap.selfHand.pieces.length === 3) {
            setPieces(snap.selfHand.pieces);
            setUsed(snap.selfHand.used);
            setIsHandSyncing(false);
            setSelectedSlot((curr) => {
              if (curr !== null && !snap.selfHand.used[curr]) return curr;
              const firstUnused = snap.selfHand.used.findIndex((u) => !u);
              return firstUnused === -1 ? 0 : firstUnused;
            });
          }

          // FE-C2: Battleground (>2P) — jika pemain sendiri tereliminasi saat ronde masih ACTIVE, masuk mode Spectating!
          if (snap.status === 2 && !snap.selfState.isAlive) {
            setIsSelfEliminated(true);
            setSelfFinishRank(snap.selfState.finishRank || 0);
          }
        }

        // 5. Deteksi finalisasi ronde on-chain (COMPLETED = 3)
        if (snap.status === 3) {
          setScore(snap.selfState.score);
          const iWon = snap.champion.toLowerCase() === myLower;
          const finalRank = snap.selfState.finishRank || (iWon ? 1 : 2);
          await refreshOnChainBalances();
          if (cancelled) return;
          handleGameOver(iWon, finalRank);
        }
      } catch (err) {
        console.info('Live on-chain PvP poll note:', err);
      }
    };

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleLoop = async () => {
      await pollLiveMatch();
      if (!cancelled) {
        timer = setTimeout(scheduleLoop, 1600);
      }
    };
    scheduleLoop();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [currentView, isGameOver, activeRoundId, userAddress, language, refreshOnChainBalances, showNotice]);

  // Simulated Battle Royale Opponent Activity (HANYA untuk offline Stage Demo — mati total saat ronde on-chain aktif!)
  useEffect(() => {
    if (currentView !== 'game' || isGameOver || isPaused || !activeArenaConfig || activeRoundId !== null) return;
    const interval = setInterval(() => {
      setOpponents((prev) => {
        // 1. Natural board fill fluctuation
        const updated = prev.map((opp) => {
          if (!opp.isAlive) return opp;
          const delta = Math.floor(Math.random() * 8) - 2;
          let newFill = opp.boardFillPercent + delta;
          if (newFill >= 95) {
            return { ...opp, isAlive: false, boardFillPercent: 100 };
          }
          newFill = Math.max(10, Math.min(94, newFill));
          return { ...opp, boardFillPercent: newFill, sabotaged: false };
        });

        // 2. Evaluasi AI Bot Attack (offline demo only)
        return evaluateBotCombat(
          updated,
          timeLeft,
          (attack) => {
            sounds.playSabotage();
            setIsShaking(true);
            setTimeout(() => setIsShaking(false), 500);
            setIsAttackedFlash(true);
            setTimeout(() => setIsAttackedFlash(false), 500);

            const emptySlot = findRandomEmptyCell(board, sabotageMask);
            if (emptySlot !== null) {
              const bit = 1n << BigInt(emptySlot);
              setSabotageMask((m) => m | bit);
              setBoard((b) => b | bit);
            }

            showNotice(
              language === 'id'
                ? `🚨 SERANGAN DARI ${attack.senderName || 'LAWAN'}! 1 Petak Papanmu Dibekukan Batu Sabotase!`
                : `🚨 ATTACK FROM ${attack.senderName || 'RIVAL'}! 1 Grid Tile Frozen by Glitch Stone!`,
              3500
            );

            if (typeof navigator !== 'undefined' && navigator.vibrate) {
              navigator.vibrate([60, 50, 60]);
            }
          },
          (attack) => {
            setOpponents((curr) =>
              curr.map((b) =>
                b.id === attack.targetId
                  ? {
                      ...b,
                      boardFillPercent: Math.min(94, b.boardFillPercent + 14),
                      sabotaged: true,
                    }
                  : b
              )
            );
          }
        );
      });
    }, 2000);
    return () => clearInterval(interval);
  }, [currentView, isGameOver, isPaused, activeArenaConfig, activeRoundId, timeLeft, board, sabotageMask, language, showNotice]);

  // Cek ketersediaan ruang untuk setiap bidak di tangan pemain (selalu gabungkan board | sabotageMask)
  const effectiveCollisionBoard = board | sabotageMask;
  const piecesCanFit = pieces.map((pieceId, idx) => {
    if (used[idx]) return false;
    return canPlaceSinglePiece(effectiveCollisionBoard, pieceId);
  });

  // Jika semua bidak tersisa di tangan tidak ada yang bisa ditaruh di papan:
  // - Offline mode -> langsung Game Over lokal.
  // - On-chain PvP -> tampilkan peringatan terkunci tanpa mematikan poller (finalisasi kanonis via claimTimeout / endRoundByTimer).
  useEffect(() => {
    if (
      currentView !== 'game' ||
      isGameOver ||
      isSelfEliminated ||
      clearingRows.length > 0 ||
      clearingCols.length > 0
    ) {
      return;
    }
    const remainingSlots = [0, 1, 2].filter((i) => !used[i]);
    if (remainingSlots.length > 0) {
      const anyCanFit = remainingSlots.some((slot) => piecesCanFit[slot]);
      if (!anyCanFit) {
        if (activeRoundId === null) {
          handleGameOver(false);
        } else {
          showNotice(
            language === 'id'
              ? 'Papan terkunci. Tidak ada bidak yang muat, menunggu finalisasi ronde on-chain (8d AFK / Timer).'
              : 'Board locked. No pieces fit, awaiting on-chain round finalization (8s AFK / Timer).',
            0
          );
        }
      }
    }
  }, [
    currentView,
    piecesCanFit,
    used,
    isGameOver,
    isSelfEliminated,
    clearingRows.length,
    clearingCols.length,
    activeRoundId,
    language,
    showNotice,
  ]);

  // Compute active slot for ghost calculation
  const activeSlot = draggedSlot !== null ? draggedSlot : selectedSlot;

  // Compute ghost piece mask with smart fitting
  let ghostMask: bigint | null = null;
  let isGhostValid = false;

  if (activeSlot !== null && !used[activeSlot] && !isSelfEliminated && hoverCoords) {
    const pieceId = pieces[activeSlot];
    const placement = findBestPlacement(effectiveCollisionBoard, pieceId, hoverCoords.x, hoverCoords.y);
    if (placement) {
      ghostMask = placement.mask;
      isGhostValid = true;
    } else {
      // Show centered ghost in red to indicate collision / invalid fit
      const piece = PIECES[pieceId];
      if (piece) {
        const cx = Math.max(0, Math.min(8 - piece.width, hoverCoords.x - Math.floor((piece.width - 1) / 2)));
        const cy = Math.max(0, Math.min(8 - piece.height, hoverCoords.y - Math.floor((piece.height - 1) / 2)));
        ghostMask = getMaskAt(pieceId, cx, cy);
      }
      isGhostValid = false;
    }
  }

  // Handle piece placement (Drag-and-Drop centered smart fit OR exact top-left tap-to-place)
  const handleDropPiece = (x: number, y: number, slot: number, exactTopLeft = false) => {
    // FE-C2 & FE-C3: cegah drop saat game over, sudah tereliminasi/spectating, slot dipakai, atau animasi clear 420ms masih berjalan
    if (
      isGameOver ||
      isSelfEliminated ||
      used[slot] ||
      clearingRows.length > 0 ||
      clearingCols.length > 0
    ) {
      return;
    }

    // 0. Konsumsi Inbox Serangan Masuk (Asynchronous Combat Inbox Pattern)
    let currentBoard = board | sabotageMask;
    let currentSabotage = sabotageMask;
    let offlineFrostFreeze = false;

    if (pendingAttacks.length > 0) {
      const inboxResult = consumePlayerInbox(pendingAttacks, currentBoard, currentSabotage);
      currentBoard = inboxResult.newBoard;
      currentSabotage = inboxResult.newSabotageMask;
      offlineFrostFreeze = inboxResult.frostComboFreeze;
      setSabotageMask(currentSabotage);

      if (inboxResult.timePenaltySeconds > 0) {
        setTimeLeft((t) => Math.max(1, t - inboxResult.timePenaltySeconds));
      }

      if (inboxResult.hasToxicCurse) {
        // Kutukan Toxic: gantikan 1 balok tersisa di tangan dengan Square 3x3 raksasa (ID 10 di MonadianPieces)
        const unusedIdx = used.findIndex((u, idx) => !u && idx !== slot);
        if (unusedIdx !== -1) {
          setPieces((prev) => {
            const next = [...prev];
            next[unusedIdx] = 10; // 10 adalah Square 3x3 (sesuai MonadianPieces.SQR_3X3)
            return next;
          });
          setToxicSlots((prev) => {
            const next = [...prev];
            next[unusedIdx] = true;
            return next;
          });
        }
      }

      setPendingAttacks([]);
    }

    const pieceId = pieces[slot];
    let placement: { x: number; y: number; mask: bigint } | null = null;
    if (exactTopLeft) {
      const exactMask = getMaskAt(pieceId, x, y);
      if (exactMask !== null && (currentBoard & exactMask) === 0n) {
        placement = { x, y, mask: exactMask };
      }
    }
    if (!placement) {
      placement = findBestPlacement(currentBoard, pieceId, x, y);
    }

    if (!placement) {
      // Jika penempatan batal karena baru tertutup batu sabotase, simpan state batu
      setBoard(currentBoard);
      return;
    }

    const { mask, x: placedX, y: placedY } = placement;

    // 1. Place piece
    const placedBoard = placePiece(currentBoard, mask);
    sounds.playDrop();

    // Assign solid piece color to all placed bits of this block (1 Bidak = 1 Warna Solid)
    const themeIdx = getPieceThemeIndex(pieceId, slot);
    const nextCellColors = [...cellColors];
    for (let i = 0; i < 64; i++) {
      if (isBitSet(mask, i)) {
        nextCellColors[i] = themeIdx;
      }
    }

    // 2. Check line clears (1:1 parity rumus MonadianGame.sol termasuk efek Frost Lock)
    const isOnChainMatch = isLiveTestnet && activeRoundId !== null;
    const frostPenalty = (isOnChainMatch && isFrostLocked) || offlineFrostFreeze;
    if (isOnChainMatch && isFrostLocked) {
      setIsFrostLocked(false);
    }
    const { newBoard, linesCleared, clearedRowIndices, clearedColIndices } = clearLines(placedBoard);

    if (clearAnimTimerRef.current) {
      clearTimeout(clearAnimTimerRef.current);
      clearAnimTimerRef.current = null;
    }

    if (linesCleared > 0) {
      const baseStreak = frostPenalty ? 0 : comboStreak;
      const nextStreak = isOnChainMatch ? Math.min(25, baseStreak + 1) : baseStreak + 1;
      setComboStreak(nextStreak);
      setMaxCombo((prev) => Math.max(prev, nextStreak));

      const rawMana = calculateMana(linesCleared, nextStreak);
      const earnedMana = frostPenalty ? Math.floor(rawMana / 2) : rawMana;
      setMana((m) => (isOnChainMatch ? m + earnedMana : Math.min(100, m + earnedMana)));
      const scoreGain = isOnChainMatch
        ? linesCleared * 10 * nextStreak
        : linesCleared * 100 * nextStreak;
      setScore((s) => s + scoreGain);

      sounds.playLineClear(linesCleared);
      sounds.playCombo(nextStreak);

      // Arcade Explosion Banner & Haptic Juice
      let bannerTitle = language === 'id' ? 'GARIS BERSIH!' : 'LINE BLAST!';
      if (linesCleared === 2) {
        bannerTitle = language === 'id' ? 'DOUBLE MELEDAK!' : 'DOUBLE BLAST!';
      } else if (linesCleared === 3) {
        bannerTitle = language === 'id' ? 'TRIPLE MELEDAK!' : 'TRIPLE BLAST!';
      } else if (linesCleared >= 4) {
        bannerTitle = 'BLITZ ROYALE!';
      }

      const comboText = nextStreak > 1 ? `COMBO x${nextStreak} (+${scoreGain})` : `+${scoreGain} PTS`;
      setClearBanner({ text: bannerTitle, subtext: comboText });
      setComboNotification({ streak: nextStreak, bonus: scoreGain });
      setTimeout(() => setComboNotification(null), 2200);
      if (linesCleared >= 2) setIsShaking(true);

      // CRUCIAL: Keep placedBoard active during the 420ms explosion spectacle (cancelable via clearAnimTimerRef!)
      const consumedInboxAtMove = lastInboxMaskRef.current;
      setBoard(placedBoard);
      setCellColors(nextCellColors);
      setClearingRows(clearedRowIndices);
      setClearingCols(clearedColIndices);

      clearAnimTimerRef.current = setTimeout(() => {
        clearAnimTimerRef.current = null;
        // Hanya gabungkan batu sabotase BARU yang mendarat setelah langkah ini (jangan hidupkan ulang batu yang baru saja di-clear!)
        const newlyArrivedInbox = lastInboxMaskRef.current & ~consumedInboxAtMove;
        setBoard(newBoard | newlyArrivedInbox);
        setSabotageMask((currentSabotage & newBoard) | newlyArrivedInbox);

        const postExplosionColors = [...nextCellColors];
        for (const r of clearedRowIndices) {
          for (let c = 0; c < 8; c++) {
            postExplosionColors[r * 8 + c] = null;
          }
        }
        for (const c of clearedColIndices) {
          for (let r = 0; r < 8; r++) {
            postExplosionColors[r * 8 + c] = null;
          }
        }
        setCellColors(postExplosionColors);

        setClearingRows([]);
        setClearingCols([]);
        setIsShaking(false);
      }, 420);

      setTimeout(() => {
        setClearBanner(null);
      }, 1100);
    } else {
      setComboStreak(0);
      setScore((s) => s + (isOnChainMatch ? 5 : 25));
      if (!isOnChainMatch) {
        setMana((m) => Math.min(100, m + 10));
      }
      setBoard(placedBoard);
      setCellColors(nextCellColors);
      setSabotageMask(currentSabotage & placedBoard);
    }

    // 3. Mark piece as used & clear toxic curse badge on used slot
    const newUsed = [...used];
    newUsed[slot] = true;
    setUsed(newUsed);
    setToxicSlots((prev) => {
      const next = [...prev];
      next[slot] = false;
      return next;
    });

    // 4. Auto select next unused piece atau respawn 3 bidak baru dalam 0ms (1:1 deterministik dengan MonadianPieces.sol!)
    const nextSlot = newUsed.findIndex((u) => !u);
    if (nextSlot === -1) {
      if (!isOnChainMatch) {
        generateNewHand();
      } else if (roundSeedRef.current && roundSeedRef.current !== zeroHash && userAddress) {
        const nextCycle = (handCycleRef.current + 1) & 0xffff;
        handCycleRef.current = nextCycle;
        const nextPieces = deriveDeterministicHand(
          roundSeedRef.current,
          userAddress as Address,
          nextCycle
        );
        setPieces(nextPieces);
        setUsed([false, false, false]);
        setToxicSlots([false, false, false]);
        setSelectedSlot(0);
        setIsHandSyncing(false);
      } else if (activeRoundId !== null && userAddress) {
        setIsHandSyncing(true);
        syncOnChainHand(activeRoundId, userAddress as Address);
      }
    } else {
      setSelectedSlot(nextSlot);
      const availablePieceIds = pieces.filter((_, idx) => !newUsed[idx]);
      if (!canPlaceAnyPiece(newBoard, availablePieceIds) && !isOnChainMatch) {
        handleGameOver(false);
      }
    }

    // 5. Broadcast berurutan ke Monad Testnet via Scoped Session Key (0-Popup) & sinkronkan state/handCycle baru
    if (isOnChainMatch && activeRoundId !== null) {
      const moveRoundId = activeRoundId;
      const expectedAfterMove = newBoard;
      sessionEngine
        .makeMove(moveRoundId, slot, placedX, placedY)
        .then(async () => {
          const confirmedBlock = sessionEngine.getLastConfirmedBlock();
          if (confirmedBlock > 0) {
            lastAppliedBlockRef.current = Math.max(lastAppliedBlockRef.current, confirmedBlock);
          }
          // Jangan sentuh state bila user sudah pindah ke Lobi/Solo/ronde lain, atau masih ada langkah berikutnya di antrean
          if (
            activeRoundIdRef.current !== moveRoundId ||
            currentViewRef.current !== 'game' ||
            sessionEngine.hasPendingSessionTx()
          ) {
            return;
          }
          if (userAddress) {
            const addr = userAddress as Address;
            const seqBefore = sessionEngine.getMutationSeq();
            const snap = await sessionEngine.getRoundLiveSnapshot(moveRoundId, addr);
            if (snap.roundSeed && snap.roundSeed !== zeroHash) {
              roundSeedRef.current = snap.roundSeed;
            }
            if (
              activeRoundIdRef.current !== moveRoundId ||
              currentViewRef.current !== 'game' ||
              sessionEngine.hasPendingSessionTx() ||
              sessionEngine.getMutationSeq() !== seqBefore
            ) {
              return;
            }
            if (snap.blockNumber > 0 && snap.blockNumber < lastAppliedBlockRef.current) {
              return;
            }
            const onChainSt = snap.selfState;
            const inboxStones = snap.pendingInbox;
            const effectiveBoard = onChainSt.board | inboxStones;
            // Hanya anggap mid-tx Glitch Stone bila tidak ada morph toxic slot yang membesar dan bukan langkah lanjut
            const isSlotMorphedToxic = ((snap.effectiveToxicMask >> slot) & 1) !== 0;
            const midTxSabotageBits = isSlotMorphedToxic ? 0n : onChainSt.board & ~expectedAfterMove;

            if (midTxSabotageBits !== 0n) {
              sounds.playSabotage();
              setIsShaking(true);
              setTimeout(() => setIsShaking(false), 500);
              setIsAttackedFlash(true);
              setTimeout(() => setIsAttackedFlash(false), 500);
              showNotice(
                language === 'id'
                  ? 'GLITCH STONE MASUK SAAT LANGKAH! Petak baru terkunci di papan.'
                  : 'GLITCH STONE LANDED MID-MOVE! New tile locked on your board.',
                3500
              );
            } else if (snap.pendingFrostActive && !lastFrostActiveRef.current) {
              sounds.playSabotage();
              showNotice(
                language === 'id'
                  ? 'FROST LOCK MASUK! 3 Petak Beku + Kombo Dibekukan & Mana -50%.'
                  : 'INCOMING FROST LOCK! 3 Frozen Tiles + Combo Freeze & -50% Mana.',
                4000
              );
            } else if (snap.pendingToxicCharges > lastToxicCountRef.current) {
              sounds.playSabotage();
              showNotice(
                language === 'id'
                  ? 'TOXIC HAND MASUK! Slot bidakmu dikutuk jadi Square 3x3.'
                  : 'INCOMING TOXIC HAND! Your hand slot was cursed to 3x3 Square.',
                4000
              );
            }

            if (clearAnimTimerRef.current) {
              clearTimeout(clearAnimTimerRef.current);
              clearAnimTimerRef.current = null;
              setClearingRows([]);
              setClearingCols([]);
              setIsShaking(false);
            }
            if (snap.blockNumber > 0) {
              lastAppliedBlockRef.current = Math.max(lastAppliedBlockRef.current, snap.blockNumber);
            }
            setBoard(effectiveBoard);
            setSabotageMask((prev) => (prev & effectiveBoard) | midTxSabotageBits | inboxStones);
            lastInboxMaskRef.current = inboxStones;
            lastToxicCountRef.current = snap.pendingToxicCharges;
            lastFrostActiveRef.current = snap.pendingFrostActive;
            setIsFrostLocked(snap.pendingFrostActive);
            setScore(onChainSt.score);
            setMana(onChainSt.mana);
            setComboStreak(onChainSt.comboStreak);
            handCycleRef.current = onChainSt.handCycle;
            setToxicSlots([0, 1, 2].map((i) => ((snap.effectiveToxicMask >> i) & 1) !== 0));
            if (snap.selfHand.pieces.length === 3) {
              setPieces(snap.selfHand.pieces);
              setUsed(snap.selfHand.used);
              setIsHandSyncing(false);
              const firstUnused = snap.selfHand.used.findIndex((u) => !u);
              setSelectedSlot(firstUnused === -1 ? 0 : firstUnused);
            }
          }
          await refreshOnChainBalances();
        })
        .catch(async (err) => {
          console.info('On-Chain makeMove broadcast:', err.message);
          if (activeRoundIdRef.current !== moveRoundId || currentViewRef.current !== 'game') {
            return;
          }
          showNotice(`On-chain move: ${err?.shortMessage || err?.message}`, 4000);
          // FE-C3: batalkan timer animasi clear sebelum recovery agar board kanonis tidak ditimpa!
          if (clearAnimTimerRef.current) {
            clearTimeout(clearAnimTimerRef.current);
            clearAnimTimerRef.current = null;
            setClearingRows([]);
            setClearingCols([]);
            setIsShaking(false);
          }
          // Jangan overwrite state dengan snapshot lama bila masih ada langkah berikutnya di antrean
          if (sessionEngine.hasPendingSessionTx()) {
            return;
          }
          // Jika revert (misal tertabrak Glitch Stone masuk!), tarik ulang state kanonis on-chain segera
          if (userAddress) {
            try {
              const addr = userAddress as Address;
              const seqBefore = sessionEngine.getMutationSeq();
              const snap = await sessionEngine.getRoundLiveSnapshot(moveRoundId, addr);
              if (snap.roundSeed && snap.roundSeed !== zeroHash) {
                roundSeedRef.current = snap.roundSeed;
              }
              if (
                activeRoundIdRef.current !== moveRoundId ||
                currentViewRef.current !== 'game' ||
                sessionEngine.hasPendingSessionTx() ||
                sessionEngine.getMutationSeq() !== seqBefore
              ) {
                return;
              }
              if (snap.blockNumber > 0 && snap.blockNumber < lastAppliedBlockRef.current) {
                return;
              }
              if (snap.blockNumber > 0) {
                lastAppliedBlockRef.current = Math.max(lastAppliedBlockRef.current, snap.blockNumber);
              }
              const onChainSt = snap.selfState;
              const effectiveBoard = onChainSt.board | snap.pendingInbox;
              setBoard(effectiveBoard);
              setSabotageMask((prev) => (prev & effectiveBoard) | snap.pendingInbox);
              lastInboxMaskRef.current = snap.pendingInbox;
              lastToxicCountRef.current = snap.pendingToxicCharges;
              lastFrostActiveRef.current = snap.pendingFrostActive;
              setIsFrostLocked(snap.pendingFrostActive);
              setScore(onChainSt.score);
              setMana(onChainSt.mana);
              setComboStreak(onChainSt.comboStreak);
              handCycleRef.current = onChainSt.handCycle;
              setToxicSlots([0, 1, 2].map((i) => ((snap.effectiveToxicMask >> i) & 1) !== 0));
              if (snap.selfHand.pieces.length === 3) {
                setPieces(snap.selfHand.pieces);
                setUsed(snap.selfHand.used);
                setIsHandSyncing(false);
                const firstUnused = snap.selfHand.used.findIndex((u) => !u);
                setSelectedSlot(firstUnused === -1 ? 0 : firstUnused);
              }
            } catch {}
          }
        });
    }
  };

  // Tap-to-Place alternative to Drag & Drop (exact top-left placement at clicked cell)
  const handleCellClick = (x: number, y: number) => {
    if (
      selectedSlot !== null &&
      !used[selectedSlot] &&
      !isGameOver &&
      !isSelfEliminated &&
      clearingRows.length === 0 &&
      clearingCols.length === 0
    ) {
      const pieceId = pieces[selectedSlot];
      if (canPlaceSinglePiece(effectiveCollisionBoard, pieceId)) {
        const mask = getMaskAt(pieceId, x, y);
        if (mask !== null && (effectiveCollisionBoard & mask) === 0n) {
          handleDropPiece(x, y, selectedSlot, true);
        }
      }
    }
  };

  // Drag and Drop Handler from HandTray (with 8px movement threshold so tapping a slot never accidentally drops on Row 7!)
  const handleDragStart = (slot: number, clientX: number, clientY: number, pointerId?: number) => {
    if (
      used[slot] ||
      isGameOver ||
      isSelfEliminated ||
      clearingRows.length > 0 ||
      clearingCols.length > 0 ||
      !piecesCanFit[slot]
    ) {
      return;
    }

    // Measure exact socket cell size in pixels for 1:1 tactile dragging
    const detectedCellSize = board3DRef.current?.getCellSizePx();
    if (detectedCellSize && detectedCellSize > 20) {
      setBoardCellSize(detectedCellSize);
    }

    dragStartRef.current = { x: clientX, y: clientY, pointerId: pointerId ?? null };
    hasDraggedRef.current = false;
    setSelectedSlot(slot);
    setDraggedSlot(slot);
    setIsDragging(true);
    setDragCoords({ x: clientX, y: clientY });
    // Jangan langsung raycast hoverCoords di pointerdown agar ketukan pilih bidak di HP tidak otomatis jatuh ke Baris 7
    setHoverCoords(null);
  };

  // Global Pointer Listeners for Seamless Dragging (pointerId-safe + pointercancel + game-over safe)
  useEffect(() => {
    if (!isDragging) return;

    const cancelDrag = () => {
      hasDraggedRef.current = false;
      dragStartRef.current.pointerId = null;
      setIsDragging(false);
      setDraggedSlot(null);
      setDragCoords(null);
      setHoverCoords(null);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (dragStartRef.current.pointerId !== null && e.pointerId !== dragStartRef.current.pointerId) {
        return;
      }
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      if (!hasDraggedRef.current && Math.hypot(dx, dy) < 8) {
        return;
      }
      hasDraggedRef.current = true;
      setDragCoords({ x: e.clientX, y: e.clientY });
      const isTouch = window.matchMedia('(pointer: coarse)').matches;
      const dragOffsetY = isTouch ? 85 : 45;
      const targetY = e.clientY - dragOffsetY;
      const coords = board3DRef.current?.getGridCoordsAt(e.clientX, targetY);
      setHoverCoords(coords || null);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (dragStartRef.current.pointerId !== null && e.pointerId !== dragStartRef.current.pointerId) {
        return;
      }
      if (
        hasDraggedRef.current &&
        !isGameOver &&
        !isSelfEliminated &&
        draggedSlot !== null &&
        hoverCoords &&
        isGhostValid
      ) {
        handleDropPiece(hoverCoords.x, hoverCoords.y, draggedSlot);
      }
      cancelDrag();
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', cancelDrag);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', cancelDrag);
    };
  }, [
    isDragging,
    draggedSlot,
    hoverCoords,
    isGhostValid,
    isGameOver,
    isSelfEliminated,
    board,
    sabotageMask,
    isFrostLocked,
    pieces,
    used,
  ]);

  // Helper to calculate player's board fill %
  const getPlayerFillPercent = (b: bigint): number => {
    let count = 0;
    for (let i = 0; i < 64; i++) {
      if ((b & (1n << BigInt(i))) !== 0n) count++;
    }
    return Math.min(100, Math.round((count / 64) * 100));
  };

  // Visual Projectile Laser Beam Trigger
  const triggerLaserBeam = (type: WeaponType, targetId: string) => {
    let startX = window.innerWidth / 2;
    let startY = window.innerHeight - 100;
    let endX = window.innerWidth / 2;
    let endY = 80;

    // Prioritaskan tombol spesifik senjata (toxic/frost/blossom) sebelum fallback single attack button
    const dockEl =
      document.querySelector(`[data-weapon-type="${type}"]`) ||
      document.querySelector('[data-single-attack-btn]');
    const targetEl = document.querySelector(`[data-opponent-id="${targetId}"]`);

    if (dockEl) {
      const rect = dockEl.getBoundingClientRect();
      startX = rect.left + rect.width / 2;
      startY = rect.top;
    }
    if (targetEl) {
      const rect = targetEl.getBoundingClientRect();
      endX = rect.left + rect.width / 2;
      endY = rect.bottom;
    }

    const newBeam: BeamInstance = {
      id: `beam-${Date.now()}-${Math.random()}`,
      startX,
      startY,
      endX,
      endY,
      type,
      color: type === 'blossom' ? '#FF3366' : type === 'toxic' ? '#10b981' : type === 'frost' ? '#67e8f9' : '#38bdf8',
    };

    setActiveBeams((prev) => [...prev, newBeam]);
  };

  // MULTI-WEAPON ON-CHAIN COMBAT: GLITCH STONE (30), TOXIC HAND (60), FROST LOCK (100)
  const handleFireWeapon = (weapon: 'glitch' | 'toxic' | 'frost') => {
    if (isGameOver || isSelfEliminated || !roundWeaponsEnabled) return;
    const manaCost = weapon === 'glitch' ? 30 : weapon === 'toxic' ? 60 : 100;
    if (mana < manaCost) return;

    // Resolve target: selected or first alive opponent
    let target = opponents.find((o) => o.id === selectedTargetId && o.isAlive);
    if (!target) {
      target = opponents.find((o) => o.isAlive);
      if (target) setSelectedTargetId(target.id);
    }
    if (!target) return;

    const targetId = target.id;
    const targetName = target.name || 'Opponent';
    const prevTargetSnapshot = { ...target };
    const isOnChainMatch =
      isLiveTestnet &&
      activeRoundId !== null &&
      Boolean(target.walletAddress) &&
      /^0x[0-9a-fA-F]{40}$/.test(target.walletAddress || '');

    if (isOnChainMatch && activeRoundId !== null && target.walletAddress) {
      if (weapon === 'toxic' && (target.pendingToxicCharges ?? 0) >= 3) {
        showNotice(
          language === 'id'
            ? `Inbox Toxic ${targetName} sudah penuh (3/3). Gunakan Glitch Stone atau Frost Lock.`
            : `${targetName}'s Toxic inbox is already full (3/3). Use Glitch Stone or Frost Lock.`,
          3200
        );
        return;
      }

      let targetBit = 0;
      if (weapon !== 'toxic') {
        // Untuk FROST_LOCK, evaluasi seluruh klaster 3-bit L-shape agar tidak membantu lawan clear garis
        const smartBit = pickSmartSabotageBit(
          target.board ?? 0n,
          target.pendingInbox ?? 0n,
          weapon === 'frost'
        );
        if (smartBit === null) {
          showNotice(
            language === 'id'
              ? `Papan ${targetName} sudah 100% penuh. Tunggu 8 detik untuk Klaim AFK Timeout.`
              : `${targetName}'s board is 100% full. Wait 8s to Claim AFK Timeout.`,
            3500
          );
          return;
        }
        targetBit = smartBit;
      }

      const moveRoundId = activeRoundId;
      const targetCol = targetBit % 8;
      const targetRow = Math.floor(targetBit / 8);
      const weaponCode: AttackTypeValue =
        weapon === 'glitch'
          ? AttackTypeCode.GLITCH_STONE
          : weapon === 'toxic'
          ? AttackTypeCode.TOXIC_HAND
          : AttackTypeCode.FROST_LOCK;
      const beamType: WeaponType = weapon === 'glitch' ? 'blossom' : weapon;

      setMana((m) => Math.max(0, m - manaCost));
      sounds.playSabotage();
      triggerLaserBeam(beamType, target.id);
      setSabotageSentCount((c) => c + 1);

      // Update optimistik inbox lawan (1:1 dengan MonadianCombat.fireWeapon — TANPA +25% palsu & TANPA fake win!)
      if (weapon !== 'toxic') {
        let addedMask = 1n << BigInt(targetBit);
        if (weapon === 'frost') {
          const x = targetBit & 7;
          const rowBase = targetBit & 0x38;
          const b1 = x < 7 ? targetBit + 1 : targetBit - 1;
          const b2 = rowBase < 56 ? targetBit + 8 : targetBit - 8;
          addedMask |= (1n << BigInt(b1)) | (1n << BigInt(b2));
        }
        setOpponents((prev) =>
          prev.map((opp) => {
            if (opp.id !== targetId) return opp;
            const nextInbox = (opp.pendingInbox ?? 0n) | addedMask;
            const nextEffective = (opp.board ?? 0n) | nextInbox;
            return {
              ...opp,
              pendingInbox: nextInbox,
              pendingFrostActive: weapon === 'frost' ? true : opp.pendingFrostActive,
              boardFillPercent: Math.min(100, Math.round((countBoardBits(nextEffective) / 64) * 100)),
              sabotaged: true,
            };
          })
        );
      } else {
        setOpponents((prev) =>
          prev.map((opp) =>
            opp.id === targetId
              ? {
                  ...opp,
                  pendingToxicCharges: Math.min(3, (opp.pendingToxicCharges ?? 0) + 1),
                  sabotaged: true,
                }
              : opp
          )
        );
      }

      const noticeMsg =
        weapon === 'glitch'
          ? language === 'id'
            ? `GLITCH STONE ditembakkan ke (${targetCol},${targetRow}) papan ${targetName}.`
            : `GLITCH STONE fired to (${targetCol},${targetRow}) on ${targetName}'s board.`
          : weapon === 'toxic'
          ? language === 'id'
            ? `TOXIC HAND ditembakkan ke ${targetName}. Slot tangannya dikutuk jadi 3x3.`
            : `TOXIC HAND fired at ${targetName}. Cursed rival hand slot to 3x3 Square.`
          : language === 'id'
          ? `FROST LOCK ditembakkan ke (${targetCol},${targetRow}) ${targetName}. 3 Petak Beku + Beku Kombo.`
          : `FROST LOCK fired at (${targetCol},${targetRow}) on ${targetName}. 3 Frost Stones + Combo Freeze.`;

      showNotice(noticeMsg, 3500);

      sessionEngine
        .fireWeapon(moveRoundId, target.walletAddress as Address, weaponCode, targetBit)
        .then(async () => {
          await refreshOnChainBalances();
        })
        .catch(async (e: any) => {
          console.warn('Multi-weapon on-chain error:', e);
          if (activeRoundIdRef.current !== moveRoundId || currentViewRef.current !== 'game') {
            return;
          }
          showNotice(
            language === 'id'
              ? `Tembakan gagal on-chain: ${e?.shortMessage || e?.message || 'Cek mana / gas session key'}`
              : `On-chain weapon failed: ${e?.shortMessage || e?.message || 'Check mana / session gas'}`,
            4000
          );
          // Roll back rival optimistic state, sabotageSentCount & sync canonical mana on revert
          setSabotageSentCount((c) => Math.max(0, c - 1));
          setOpponents((prev) =>
            prev.map((opp) => (opp.id === targetId ? { ...opp, ...prevTargetSnapshot } : opp))
          );
          if (userAddress) {
            try {
              const st = await sessionEngine.getPlayerStateTyped(moveRoundId, userAddress as Address);
              if (activeRoundIdRef.current === moveRoundId && currentViewRef.current === 'game') {
                setMana(st.mana);
              }
            } catch {}
          }
        });
      return;
    }

    // OFFLINE DEMO MODE ONLY: arcade pressure & local Victory Royale
    const demoPressure = weapon === 'frost' ? 40 : weapon === 'toxic' ? 30 : 25;
    setMana((m) => Math.max(0, m - manaCost));
    sounds.playSabotage();
    triggerLaserBeam(weapon === 'glitch' ? 'blossom' : weapon, target.id);
    setSabotageSentCount((c) => c + 1);

    setOpponents((prev) => {
      const next = prev.map((opp) => {
        if (opp.id === targetId) {
          const newFill = Math.min(100, opp.boardFillPercent + demoPressure);
          const isAlive = newFill < 95;
          return {
            ...opp,
            boardFillPercent: newFill,
            isAlive,
            sabotaged: true,
          };
        }
        return opp;
      });
      const allEliminated = next.length > 0 && next.every((o) => !o.isAlive);
      if (allEliminated) {
        setTimeout(() => handleGameOver(true), 400);
      } else {
        const currentTarget = next.find((o) => o.id === targetId);
        if (currentTarget && !currentTarget.isAlive) {
          const nextAlive = next.find((o) => o.isAlive);
          if (nextAlive) setSelectedTargetId(nextAlive.id);
        }
      }
      return next;
    });

    showNotice(
      language === 'id'
        ? `${weapon.toUpperCase()} dikirim ke ${targetName} (+${demoPressure}% beban demo).`
        : `${weapon.toUpperCase()} fired to ${targetName} (+${demoPressure}% demo pressure).`,
      3200
    );
  };

  // End Game Lifecycle (tutup Pause modal & bersihkan drag proxy agar tidak membeku di atas GameOverModal)
  const handleGameOver = (won: boolean, overrideRank?: number) => {
    setIsPaused(false);
    setIsDragging(false);
    setDraggedSlot(null);
    setDragCoords(null);
    setHoverCoords(null);
    hasDraggedRef.current = false;
    setIsShaking(false);
    setIsGameOver(true);
    setIsWinner(won);
    const alive = opponents.filter((o) => o.isAlive).length;
    setRank(overrideRank ?? (won ? 1 : alive + 1));
    won ? sounds.playVictory() : sounds.playDefeat();
  };

  // Helper reset papan lokal murni (tanpa memicu sync ronde on-chain lama)
  const resetLocalBoardState = (drawOfflineHand: boolean) => {
    if (clearAnimTimerRef.current) {
      clearTimeout(clearAnimTimerRef.current);
      clearAnimTimerRef.current = null;
    }
    setIsPaused(false);
    setIsDragging(false);
    setDraggedSlot(null);
    setDragCoords(null);
    setHoverCoords(null);
    hasDraggedRef.current = false;
    setIsShaking(false);
    setIsAttackedFlash(false);
    setClearBanner(null);
    setComboNotification(null);
    setOnChainTimestamp(0);
    showNotice(null);
    setClearingRows([]);
    setClearingCols([]);
    lastInboxMaskRef.current = 0n;
    lastToxicCountRef.current = 0;
    lastFrostActiveRef.current = false;
    lastAppliedBlockRef.current = 0;
    roundSeedRef.current = null;
    handCycleRef.current = 0;
    setIsHandSyncing(false);
    setBoard(0n);
    setSabotageMask(0n);
    setCellColors(Array(64).fill(null));
    setScore(0);
    setMana(0);
    setComboStreak(0);
    setMaxCombo(1);
    setSabotageSentCount(0);
    setPendingAttacks([]);
    setActiveBeams([]);
    setIsFrostLocked(false);
    setIsSelfEliminated(false);
    setSelfFinishRank(0);
    setToxicSlots([false, false, false]);
    setRoundWeaponsEnabled(true);
    setHasClaimedCurrentPrize(false);
    setRoundStartTime(0);
    setRoundDurationSec(60);
    setTimeLeft(60);
    setIsGameOver(false);
    setIsWinner(false);
    setOpponents(INITIAL_OPPONENTS);
    setSelectedTargetId(INITIAL_OPPONENTS[0].id);
    if (drawOfflineHand) {
      setPieces([
        Math.floor(Math.random() * PIECES.length),
        Math.floor(Math.random() * PIECES.length),
        Math.floor(Math.random() * PIECES.length),
      ]);
      setUsed([false, false, false]);
      setSelectedSlot(0);
    }
  };

  // Restart Game (offline Solo/Demo)
  const handleRestart = () => {
    resetLocalBoardState(false);
    generateNewHand();
  };

  // Poll real on-chain players & status (1.6s) while waiting in Host Arena lobby
  // Jika status menjadi ACTIVE (2) (mis. pemain ke-2 baru bergabung di 1v1!), OTOMATIS masuk arena game agar bebas AFK_TIMEOUT 8s!
  useEffect(() => {
    if (currentView !== 'host' || activeRoundId === null) return;
    let cancelled = false;
    let hasTransitioned = false;

    const pollPlayers = async () => {
      try {
        const info = await sessionEngine.getRoundOnChainInfo(activeRoundId);
        if (cancelled || hasTransitioned) return;
        setRoundCreatorAddress(info.creator);
        setRoundWeaponsEnabled(info.weaponsEnabled);
        setJoinedPlayers(info.players.map((addr) => `${addr.slice(0, 6)}...${addr.slice(-4)}`));
        const myLower = (userAddress || sessionEngine.getUserAddress())?.toLowerCase();
        const isParticipant = Boolean(myLower) && info.players.some((a) => a.toLowerCase() === myLower);
        if (info.status === 2 && isParticipant) {
          hasTransitioned = true;
          sounds.playPickup();
          await enterOnChainMatch(activeRoundId, info.players, undefined, {
            weaponsEnabled: info.weaponsEnabled,
            durationSeconds: info.durationSeconds,
          });
          if (!cancelled && currentViewRef.current === 'game') {
            showNotice(
              language === 'id'
                ? `Lawan bergabung. Ronde #${activeRoundId.toString()} dimulai on-chain.`
                : `Challenger joined. Round #${activeRoundId.toString()} live on-chain.`,
              4000
            );
          }
        } else if (info.status === 4) {
          hasTransitioned = true;
          const cancelledId = activeRoundId;
          enteredRoundIdRef.current = null;
          activeRoundIdRef.current = null;
          setActiveRoundId(null);
          setRoundCreatorAddress(null);
          setActiveArenaConfig(null);
          setCurrentView('lobby');
          await refreshOnChainBalances();
          const dep = await sessionEngine
            .getSponsorDeposit(cancelledId, (userAddress || sessionEngine.getUserAddress()) as Address | undefined)
            .catch(() => 0n);
          if (dep > 0n) {
            setSponsorRefundInfo({ roundId: cancelledId.toString(), amountMon: formatEther(dep) });
          }
        }
      } catch {}
    };

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleLoop = async () => {
      await pollPlayers();
      if (!cancelled && !hasTransitioned) {
        timer = setTimeout(scheduleLoop, 1600);
      }
    };
    scheduleLoop();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [currentView, activeRoundId, enterOnChainMatch, language, refreshOnChainBalances, userAddress, showNotice]);

  // Tournament Arena Creation & Match Flow (Mendukung P2P Buy-In DAN Sponsored Bounty Gratis!)
  const handleCreateArena = async (config: ArenaConfig) => {
    if (creatingArenaRef.current) return;
    creatingArenaRef.current = true;
    setIsCreateArenaOpen(false);

    const isSponsored = config.poolType === 'sponsored';
    const entryFeeStr = isSponsored ? '0' : config.entryFeeMon || '0.05';
    const sponsorPotNum = isSponsored ? Number(config.sponsorPotMon || '0') : 0;
    const entryFeeNum = isSponsored ? 0 : Number(entryFeeStr || '0');
    let createdRoundId: bigint | null = null;

    const isGoogleWallet =
      authMethod === 'google' || sessionEngine.getAuthMethod() === 'google';

    const setStepStatus = (
      stepId: string,
      status: 'done' | 'active' | 'pending'
    ) => {
      setArenaSetupState((prev) =>
        prev
          ? {
              ...prev,
              steps: prev.steps.map((s) =>
                s.id === stepId ? { ...s, status } : s
              ),
            }
          : prev
      );
    };

    try {
      let hostAddr = sessionEngine.getUserAddress();
      if (!hostAddr) {
        hostAddr = await sessionEngine.connectWallet();
        setUserAddress(hostAddr);
        setAuthMethod('wallet');
      }

      // Cek dulu apakah Session Key sudah punya cukup gas (>= 0.06 MON) agar tidak tampilkan langkah top-up sia-sia
      const [sessPreBal, mainPreBal] = await Promise.all([
        sessionEngine.getSessionBalance().catch(() => ({ wei: 0n, mon: '0' })),
        sessionEngine.getMainWalletBalance(hostAddr).catch(() => ({ wei: 0n, mon: '0' })),
      ]);
      const needsGasTopUp =
        Number(sessPreBal.mon) < 0.06 &&
        Number(mainPreBal.mon) >= entryFeeNum + sponsorPotNum + 0.35;

      const steps: { id: string; label: string; status: 'done' | 'active' | 'pending' }[] = [];
      if (needsGasTopUp) {
        steps.push({
          id: 'gas',
          label:
            language === 'id'
              ? 'Menyiapkan gas Session Key (+0.25 MON)'
              : 'Funding Session Key gas (+0.25 MON)',
          status: 'active',
        });
      }
      steps.push({
        id: 'create',
        label:
          language === 'id'
            ? 'Mendaftarkan arena di Monad'
            : 'Creating arena on Monad',
        status: needsGasTopUp ? 'pending' : 'active',
      });
      if (isSponsored && sponsorPotNum > 0) {
        steps.push({
          id: 'bounty',
          label:
            language === 'id'
              ? `Menyetor Sponsor Bounty (${config.sponsorPotMon} MON)`
              : `Depositing Sponsor Bounty (${config.sponsorPotMon} MON)`,
          status: 'pending',
        });
      }
      steps.push({
        id: 'join',
        label:
          language === 'id'
            ? 'Mengaktifkan Host & Session Key'
            : 'Joining as Host & activating Session Key',
        status: 'pending',
      });

      setArenaSetupState({
        title:
          language === 'id' ? 'Menyiapkan Arena On-Chain' : 'Preparing On-Chain Arena',
        subtitle: isGoogleWallet
          ? language === 'id'
            ? 'Transaksi dijalankan otomatis lewat wallet Google kamu. Mohon tunggu sebentar.'
            : 'Transactions are signing automatically with your Google wallet. One moment.'
          : language === 'id'
          ? `Konfirmasi ${steps.length} langkah berurutan di wallet — saat main nanti semua gerak 0-popup.`
          : `Approve ${steps.length} sequential steps in your wallet — gameplay moves are 0-popup.`,
        steps,
      });

      // FE-H8: Isi gas Session Key host SEBELUM membuka ronde agar 100% siap bila lawan langsung join 1v1
      let hostGasReady = Number(sessPreBal.mon) >= 0.06;
      if (needsGasTopUp) {
        hostGasReady = await ensureSessionKeyGas(hostAddr, entryFeeNum + sponsorPotNum, true);
        setStepStatus('gas', 'done');
        setStepStatus('create', 'active');
      }

      const { hash, roundId } = await sessionEngine.createRound(
        entryFeeStr,
        config.maxPlayers,
        60,
        true,
        config.prizeScheme === 'winnerTakesAll'
      );
      createdRoundId = roundId;
      setStepStatus('create', 'done');

      const connectedAddr = sessionEngine.getUserAddress() || hostAddr;
      if (connectedAddr) {
        setUserAddress(connectedAddr);
        setRoundCreatorAddress(connectedAddr);
      }
      setIsLiveTestnet(true);
      setRoundWeaponsEnabled(true);

      activeRoundIdRef.current = roundId;
      setActiveRoundId(roundId);
      setActiveArenaConfig({
        ...config,
        entryFeeMon: entryFeeStr,
        roomCode: roundId.toString(),
        onChainRoundId: roundId.toString(),
        roomName: `Monadian Arena #${roundId.toString()}`,
      });
      setJoinedPlayers([]);

      if (isSponsored && sponsorPotNum > 0) {
        setStepStatus('bounty', 'active');
        await sessionEngine.depositSponsorBounty(roundId, config.sponsorPotMon);
        setStepStatus('bounty', 'done');
      }

      setStepStatus('join', 'active');
      await sessionEngine.joinRound(roundId);
      setStepStatus('join', 'done');

      const info = await sessionEngine.getRoundOnChainInfo(roundId);
      setJoinedPlayers(info.players.map((addr) => `${addr.slice(0, 6)}...${addr.slice(-4)}`));
      await refreshOnChainBalances(connectedAddr);

      // Pindah ke layar HostArenaView SEKALI setelah seluruh langkah (create + bounty + join) beres!
      setCurrentView('host');

      showNotice(
        language === 'id'
          ? isSponsored
            ? `Arena Sponsor #${roundId.toString()} siap (Pot ${config.sponsorPotMon} MON, Tiket Gratis) · Tx ${hash.slice(0, 8)}`
            : hostGasReady
            ? `Arena #${roundId.toString()} siap. Bagikan QR atau tautan ke lawan · Tx ${hash.slice(0, 8)}`
            : `Arena #${roundId.toString()} siap. Isi gas Session Key & bagikan QR · Tx ${hash.slice(0, 8)}`
          : isSponsored
          ? `Sponsored Arena #${roundId.toString()} live (${config.sponsorPotMon} MON Pot, Free Entry) · Tx ${hash.slice(0, 8)}`
          : hostGasReady
          ? `Arena #${roundId.toString()} ready. Share QR or link with rivals · Tx ${hash.slice(0, 8)}`
          : `Arena #${roundId.toString()} ready. Fund Session Key & share QR · Tx ${hash.slice(0, 8)}`,
        4500
      );
    } catch (err: any) {
      console.warn('Create arena wallet prompt note:', err);
      // FE-H8: Jika roundId sudah terbuat (dan mungkin sudah berisi Sponsor Bounty), tetap buka HostArenaView agar host bisa klik Batalkan & Refund!
      if (createdRoundId === null) {
        activeRoundIdRef.current = null;
        setActiveRoundId(null);
        setRoundCreatorAddress(null);
      } else {
        setCurrentView('host');
      }
      showNotice(
        language === 'id'
          ? `Gagal menyiapkan arena on-chain: ${err?.shortMessage || err?.message || 'Transaksi dibatalkan'}`
          : `On-chain arena setup failed: ${err?.shortMessage || err?.message || 'Transaction cancelled'}`,
        4500
      );
    } finally {
      setArenaSetupState(null);
      creatingArenaRef.current = false;
    }
  };

  const handleStartGameFromHost = async () => {
    if (startingRoundRef.current) return;
    sounds.playPickup();

    // FE-H6: Jika ronde on-chain aktif, HANYA boleh dimulai on-chain oleh creator — JANGAN fallback ke demo offline dengan activeRoundId aktif!
    if (activeRoundId !== null) {
      startingRoundRef.current = true;
      setIsStartingRound(true);
      try {
        let info = await sessionEngine.getRoundOnChainInfo(activeRoundId);
        const myLower = (userAddress || sessionEngine.getUserAddress())?.toLowerCase();
        if (info.status === 1) {
          if (info.players.length < 2) {
            showNotice(
              language === 'id'
                ? 'Butuh minimal 2 pemain untuk memulai pertandingan on-chain.'
                : 'At least 2 players are required to start an on-chain round.',
              3500
            );
            return;
          }
          if (info.creator && myLower && info.creator.toLowerCase() !== myLower) {
            showNotice(
              language === 'id'
                ? 'Hanya Host pembuat arena yang dapat memulai ronde lebih awal.'
                : 'Only the arena creator can start the round early.',
              3500
            );
            return;
          }
          await sessionEngine.startRound(activeRoundId);
          info = await sessionEngine.getRoundOnChainInfo(activeRoundId);
        }
        if (info.status === 2) {
          await enterOnChainMatch(activeRoundId, info.players, undefined, {
            weaponsEnabled: info.weaponsEnabled,
            durationSeconds: info.durationSeconds,
          });
        }
      } catch (err: any) {
        console.warn('startRound note:', err?.shortMessage || err?.message || err);
        showNotice(
          `${err?.shortMessage || err?.message || (language === 'id' ? 'Gagal memulai ronde on-chain' : 'Failed to start on-chain round')}`,
          4000
        );
      } finally {
        startingRoundRef.current = false;
        setIsStartingRound(false);
      }
      return;
    }

    // Fallback offline demo mode (HANYA jika activeRoundId === null)
    const rivals = joinedPlayers.slice(1);
    const opponentsList: OpponentState[] = rivals.map((name, idx) => ({
      id: `rival-${idx + 1}`,
      name,
      isAlive: true,
      boardFillPercent: 0,
      sabotaged: false,
      mana: 0,
      lastAttackTime: Date.now(),
    }));

    setBoard(0n);
    setSabotageMask(0n);
    setCellColors(Array(64).fill(null));
    setScore(0);
    setMana(0);
    setComboStreak(0);
    setMaxCombo(1);
    setSabotageSentCount(0);
    setPendingAttacks([]);
    setActiveBeams([]);
    setTimeLeft(60);
    setIsGameOver(false);
    setIsWinner(false);
    setOpponents(opponentsList);
    if (opponentsList.length > 0) {
      setSelectedTargetId(opponentsList[0].id);
    }
    generateNewHand();
    setCurrentView('game');
  };

  // Switch between Lobby and Solo Arena (selalu bersihkan activeRoundId & activeArenaConfig agar bebas state PvP lama)
  const handleEnterArena = () => {
    sounds.playPickup();
    enteredRoundIdRef.current = null;
    activeRoundIdRef.current = null;
    setActiveRoundId(null);
    setRoundCreatorAddress(null);
    setActiveArenaConfig(null);
    resetLocalBoardState(true);
    setCurrentView('game');
  };

  const handleBackToLobby = () => {
    enteredRoundIdRef.current = null;
    activeRoundIdRef.current = null;
    setActiveRoundId(null);
    setRoundCreatorAddress(null);
    setActiveArenaConfig(null);
    resetLocalBoardState(true);
    setCurrentView('lobby');
  };

  // Expose developer automation tools ONLY in local DEV builds (never in production)
  useEffect(() => {
    if (import.meta.env.DEV && typeof window !== 'undefined') {
      const api = {
        setMana: (m: number) => setMana(m),
        simulateAttack: (_type: WeaponType, senderName: string) => {
          sounds.playSabotage();
          setIsShaking(true);
          setTimeout(() => setIsShaking(false), 500);
          setIsAttackedFlash(true);
          setTimeout(() => setIsAttackedFlash(false), 500);

          const emptySlot = findRandomEmptyCell(board, sabotageMask);
          if (emptySlot !== null) {
            const bit = 1n << BigInt(emptySlot);
            setSabotageMask((m) => m | bit);
            setBoard((b) => b | bit);
          }

          setTxNotice(
            language === 'id'
              ? `SERANGAN DARI ${senderName}! 1 Petak Papanmu Dibekukan Batu Sabotase.`
              : `ATTACK FROM ${senderName}! 1 Grid Tile Frozen by Glitch Stone.`
          );
          setTimeout(() => setTxNotice(null), 3500);
        },
        dropPiece: (x: number, y: number, slot: number) => handleDropPiece(x, y, slot),
      };
      (window as any).__monadian = api;
    }
  }, [board, sabotageMask, pendingAttacks, used, pieces]);

  // Escrow Pot & Prize calculation (1:1 parity MonadianVault.settleRound: 2P podium 75%/20%, 3+P podium 65%/20%/10%, WTA 95%)
  const currentMaxPlayers = activeArenaConfig?.maxPlayers || 16;
  const actualPlayerCount =
    activeRoundId !== null ? Math.max(2, opponents.length + 1) : currentMaxPlayers;
  const displayPot = activeArenaConfig
    ? activeArenaConfig.poolType === 'sponsored'
      ? Number(activeArenaConfig.sponsorPotMon)
      : actualPlayerCount * Number(activeArenaConfig.entryFeeMon)
    : 0;

  const isPodiumSelected = activeArenaConfig?.prizeScheme === 'podium';
  const isTwoPlayerPodium = isPodiumSelected && actualPlayerCount === 2;
  const isMultiPlayerPodium = isPodiumSelected && actualPlayerCount >= 3;
  const rankShare =
    rank === 1
      ? isMultiPlayerPodium
        ? 0.65
        : isTwoPlayerPodium
        ? 0.75
        : 0.95
      : (isMultiPlayerPodium || isTwoPlayerPodium) && rank === 2
      ? 0.20
      : isMultiPlayerPodium && rank === 3
      ? 0.10
      : 0;
  const estimatedPrize =
    displayPot > 0 && rankShare > 0
      ? Number((displayPot * rankShare).toFixed(4))
      : 0;
  const onChainClaimableVal = Number(claimableMon || '0');
  // Jangan bocorkan saldo claimable ronde lama ke layar kalah (rankShare === 0) dan pertahankan nominal pasca-klaim agar resi MonadVision tampil
  const calculatedPrize =
    rankShare <= 0
      ? 0
      : activeRoundId !== null
      ? hasClaimedCurrentPrize
        ? estimatedPrize
        : onChainClaimableVal > 0
        ? Number(onChainClaimableVal.toFixed(4))
        : estimatedPrize
      : estimatedPrize;

  const isRoundCreator =
    activeRoundId === null ||
    !roundCreatorAddress ||
    (userAddress !== null && roundCreatorAddress.toLowerCase() === userAddress.toLowerCase());

  const draggedPiece = draggedSlot !== null ? PIECES[pieces[draggedSlot]] : null;
  const draggedThemeIdx = draggedSlot !== null ? getPieceThemeIndex(pieces[draggedSlot], draggedSlot) : 0;
  const draggedTheme = CANDY_THEMES[draggedThemeIdx % CANDY_THEMES.length];

  const isFullStageView = currentView === 'lobby' || currentView === 'host';

  return (
    <div
      className={`h-[100dvh] max-h-[100dvh] w-full bg-gradient-to-br from-[#FFF6F8] via-[#FFE6EE] to-[#FFF4EC] text-[#2F121A] flex items-center justify-center select-none font-quicksand relative overflow-hidden ${
        isFullStageView ? 'p-0' : 'p-0 sm:p-4 lg:p-6'
      }`}
    >
      {/* Ambient Living Sakura Tile-Grid & Candy Stage behind Game Cabinet */}
      {!isFullStageView && <AmbientPlayStage />}

      {/* Floating Drag Proxy Follower (1:1 Board Socket Scale, Zero Finger Obstruction) */}
      {isDragging && draggedPiece && dragCoords && (
        <div
          className="fixed pointer-events-none z-50 -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${dragCoords.x}px`,
            top: `${dragCoords.y - (window.matchMedia('(pointer: coarse)').matches ? 85 : 45)}px`,
          }}
        >
          <div
            className="grid gap-1 filter drop-shadow-[0_16px_28px_rgba(0,0,0,0.7)]"
            style={{
              gridTemplateColumns: `repeat(${draggedPiece.width}, minmax(0, 1fr))`,
            }}
          >
            {draggedPiece.layout.map((row, rIdx) =>
              row.map((val, cIdx) => (
                <div
                  key={`${rIdx}-${cIdx}`}
                  style={{
                    width: `${boardCellSize}px`,
                    height: `${boardCellSize}px`,
                    boxShadow: val === 1 ? `0 0 16px ${draggedPiece.glowColor}` : undefined,
                  }}
                  className={`rounded-full transition-all relative flex items-center justify-center ${
                    val === 1
                      ? `${draggedTheme.bg} ${draggedTheme.glow} border-b-2 ${draggedTheme.borderBottom}`
                      : 'opacity-0'
                  }`}
                >
                  {val === 1 && (
                    <div className="w-2 h-2 rounded-full bg-white/90 absolute top-1 right-1 shadow-xs" />
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* App Main View Container: Full-Stage for Lobby & Host QR; Centered Plush Handheld Console for Game */}
      <div
        className={`w-full h-full min-h-[100dvh] flex items-center justify-center z-10 ${
          isFullStageView ? 'p-0' : 'p-0 sm:py-3'
        }`}
      >
        <div
          className={
            isFullStageView
              ? 'relative w-full h-[100dvh] max-h-[100dvh] flex flex-col overflow-hidden'
              : 'clay-console-shell relative w-full h-[100dvh] max-h-[100dvh] sm:h-[min(860px,96dvh)] sm:max-h-[880px] sm:w-[422px] text-[#241022] font-quicksand rounded-none sm:rounded-[44px] flex flex-col justify-between items-center overflow-hidden flex-shrink-0 transition-all duration-300 px-2.5 pt-1.5 pb-2 sm:px-3.5 sm:py-2.5'
          }
        >

          {currentView === 'lobby' ? (
            <LobbyLandingView
              playerName={playerName}
              onPlayerNameChange={setPlayerName}
              onEnterArena={handleEnterArena}
              onOpenCreateArena={() => setIsCreateArenaOpen(true)}
              isLiveTestnet={isLiveTestnet}
              onToggleNetwork={handleToggleNetwork}
              onOpenGuide={() => setIsHelpModalOpen(true)}
              onOpenPitchDeck={() => setIsPitchDeckOpen(true)}
              onOpenQr={() => setIsQrModalOpen(true)}
              onOpenQrScanner={() => setIsCameraScannerOpen(true)}
              onJoinRoom={handleScanQrSuccess}
              isJoiningRoom={isJoiningRoom}
              sessionAddress={sessionAddress}
              guestRoomInfo={guestRoomInfo}
              userAddress={userAddress}
              authMethod={authMethod}
              googleEmail={googleEmail}
              isPrivyConfigured={isPrivyConfigured}
              isGoogleAuthenticating={isGoogleAuthenticating}
              onLoginWithGoogle={handleLoginWithGoogle}
              onExportGoogleWallet={handleExportGoogleWallet}
              isConnectingWallet={isConnectingWallet}
              isDisconnecting={isDisconnecting}
              onConnectWallet={handleConnectWallet}
              onDisconnectWallet={handleDisconnectWallet}
              mainBalanceMon={mainBalanceMon}
              isTestnetFaucetAvailable={isTestnetFaucetAvailable}
              isFaucetEligible={isFaucetEligible}
              isClaimingFaucet={isClaimingFaucet}
              onClaimFaucet={() => handleClaimFaucet(false)}
              onOpenFaucetModal={() => setIsFaucetModalOpen(true)}
              claimableMon={claimableMon}
              isClaimingVault={isClaimingVault}
              onClaimVaultBalance={handleClaimVaultBalance}
              sponsorRefundInfo={sponsorRefundInfo}
              isClaimingSponsorRefund={isClaimingSponsorRefund}
              onClaimSponsorRefund={handleClaimSponsorRefund}
              sessionBalanceMon={sessionBalanceMon}
              isSweepingGas={isSweepingGas}
              onSweepSessionGas={handleSweepSessionGas}
            />
          ) : currentView === 'host' && activeArenaConfig ? (
            <HostArenaView
              config={activeArenaConfig}
              joinedPlayers={joinedPlayers}
              onStartGame={handleStartGameFromHost}
              onBackToLobby={handleBackToLobby}
              isOnChainRound={activeRoundId !== null}
              isRoundCreator={isRoundCreator}
              sessionBalanceMon={sessionBalanceMon}
              isFundingSession={isFundingSession}
              onFundSessionKey={handleFundSessionKey}
              isStartingRound={isStartingRound}
              isCancelling={isCancellingRound}
              onCancelRound={handleCancelRound}
            />
          ) : (
            <>
              {/* ============================================================ */}
              {/* 1. TOP BAR: Tactile Pause, Live PvP Telemetry / Solo Best, Audio */}
              {/* ============================================================ */}
              <div className="flex-shrink-0 w-full flex items-center justify-between gap-2 px-0.5 pt-0.5 pb-0.5">
                {/* Left: Plush 3D Pause Button */}
                <button
                  type="button"
                  onClick={() => setIsPaused(true)}
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-[18px] bg-white border border-[#FBCFE0] border-b-[3px] border-b-[#F7B6CA] shadow-xs flex items-center justify-center text-[#9B1D3D] hover:bg-pink-50 active:translate-y-0.5 active:border-b transition-all cursor-pointer flex-shrink-0"
                  title={language === 'id' ? 'Jeda Game' : 'Pause Game'}
                >
                  <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-[#9B1D3D]" />
                </button>

                {/* Center: Live PvP Telemetry Pill OR Solo Honey-Gold Best Medal */}
                {activeArenaConfig ? (
                  <div
                    data-pvp-telemetry-pill
                    className="h-10 sm:h-11 px-3 rounded-full bg-white/95 border border-[#FBCFE0] border-b-[3px] border-b-[#F7B6CA] shadow-xs flex items-center justify-center gap-2 select-none min-w-0"
                  >
                    <span className="font-mono text-[10px] sm:text-[11px] font-bold text-[#795B6B] bg-[#FFF0F4] px-2 py-0.5 rounded-full border border-[#FBCFE0] whitespace-nowrap">
                      #{activeArenaConfig.roomCode}
                    </span>

                    <span
                      data-pvp-timer
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-comfortaa font-black text-xs tracking-tight whitespace-nowrap ${
                        timeLeft <= 10
                          ? 'bg-rose-100 text-[#E11D48] border border-rose-300 animate-pulse'
                          : 'bg-[#FFF7FA] text-[#241022] border border-[#FBCFE0]'
                      }`}
                    >
                      <Timer className="w-3 h-3 flex-shrink-0 text-[#E11D48]" />
                      <span>{timeLeft}s</span>
                    </span>

                    {displayPot > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-comfortaa font-black text-[#92400E] bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full whitespace-nowrap">
                        <PrizeCoinIcon className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>{Number(displayPot.toFixed(3))}</span>
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="h-10 sm:h-11 px-4 sm:px-5 rounded-full bg-gradient-to-b from-[#FFFDF2] to-[#FEF3C7] border border-[#FDE047] border-b-[3px] border-b-[#F59E0B]/50 shadow-xs flex items-center gap-1.5 select-none">
                    <TrophyBadgeIcon className="w-4 h-4 flex-shrink-0" />
                    <span className="font-comfortaa font-extrabold text-[11px] uppercase tracking-wider text-[#92400E]">
                      BEST
                    </span>
                    <span className="font-comfortaa font-black text-sm sm:text-base text-[#D81B60] tracking-tight">
                      {Math.max(score, 14850).toLocaleString()}
                    </span>
                  </div>
                )}

                {/* Right: Plush 3D Sound / Mute Toggle (Reactive Icon) */}
                <button
                  type="button"
                  onClick={() => setIsMuted(sounds.toggleMute())}
                  className={`w-10 h-10 sm:w-11 sm:h-11 rounded-[18px] bg-white border border-b-[3px] shadow-xs flex items-center justify-center hover:bg-pink-50 active:translate-y-0.5 active:border-b transition-all cursor-pointer flex-shrink-0 ${
                    isMuted
                      ? 'border-[#E5D5DC] border-b-[#D5C0C9] text-[#9A7D8A]'
                      : 'border-[#FBCFE0] border-b-[#F7B6CA] text-[#E11D48]'
                  }`}
                  title={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted ? <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" /> : <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />}
                </button>
              </div>

              {/* ============================================================ */}
              {/* 2. SCORE STAGE WITH REACTIVE MINI MONA BUNNY BUDDY           */}
              {/* ============================================================ */}
              {(() => {
                const mascotMood = isSelfEliminated
                  ? 'sad'
                  : comboNotification || clearingRows.length > 0 || clearingCols.length > 0
                  ? 'happy'
                  : isAttackedFlash || isFrostLocked || pendingAttacks.length > 0 || (activeArenaConfig && mana >= 30)
                  ? 'battle'
                  : 'idle';
                return (
                  <div className="flex-shrink-0 w-full flex items-center justify-center gap-2.5 mt-0.5 mb-0.5 select-none">
                    <div className="flex-shrink-0 -my-1" aria-hidden="true">
                      <MonaBunnyMascot mood={mascotMood} size={44} showAura={false} />
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-fredoka font-bold text-[36px] sm:text-[42px] text-[#241022] tracking-tight leading-none">
                        {score.toLocaleString()}
                      </span>
                      {comboStreak > 1 && (
                        <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-[#FF5577] to-[#F59E0B] text-white font-comfortaa font-black text-[10px] tracking-wide shadow-xs animate-bounce">
                          x{comboStreak}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* ============================================================ */}
              {/* 3. SUB-HEADER: BLOSSOM COMBO PILL (Solo) or PLAYER CHIPS (PVP) */}
              {/* ============================================================ */}
              {!activeArenaConfig ? (
                /* SOLO MODE: Dynamic Blossom Combo Toast */
                <div className="flex-shrink-0 w-full h-9 sm:h-10 flex items-center justify-center mb-0.5 select-none">
                  {comboNotification ? (
                    <div className="h-9 sm:h-10 px-4 rounded-full bg-gradient-to-r from-[#FF5C7A] via-[#FF758F] to-[#FBBF24] shadow-[0_4px_16px_rgba(255,92,122,0.35)] flex items-center justify-between gap-3 text-white animate-bounce border border-white/60">
                      <span className="font-comfortaa font-black text-xs sm:text-sm tracking-wide flex items-center gap-1.5 drop-shadow-xs">
                        <BlossomPetalIcon className="w-4 h-4 text-white" />
                        <span>
                          {comboNotification.streak > 1
                            ? `BLOSSOM COMBO X${comboNotification.streak}!`
                            : 'BLOSSOM BLAST!'}
                        </span>
                      </span>
                      <span className="bg-[#FEF08A] text-[#854D0E] font-comfortaa font-bold text-[11px] sm:text-xs px-2.5 py-0.5 rounded-full shadow-xs">
                        +{comboNotification.bonus}
                      </span>
                    </div>
                  ) : (
                    <div className="px-3 py-1 rounded-full bg-white/75 border border-[#FBCFE0] text-[10px] font-comfortaa font-bold text-[#885167]">
                      {language === 'id'
                        ? 'Tarik atau ketuk balok untuk menyusun garis 8×8'
                        : 'Drag or tap pieces to clear 8×8 lines'}
                    </div>
                  )}
                </div>
              ) : (
                /* PVP BATTLE MODE: Tactile Rival Progress Chips + Multi-Weapon Dock */
                <div className="flex-shrink-0 w-full flex flex-col items-center mb-1">
                  <div className="w-full overflow-x-auto scrollbar-none py-1 px-1">
                    <div className="flex items-center gap-1.5 sm:gap-2 w-max mx-auto px-1">
                      {/* P1 (Me / Host) */}
                      {(() => {
                        const selfFill = getPlayerFillPercent(effectiveCollisionBoard);
                        return (
                          <div
                            data-self-chip="true"
                            className={`min-w-[60px] px-2.5 py-1 rounded-[16px] flex flex-col items-center justify-center font-comfortaa flex-shrink-0 border-2 border-b-[3px] shadow-xs select-none ${
                              isSelfEliminated
                                ? 'bg-gray-100 border-gray-300 text-gray-500 opacity-75'
                                : 'bg-gradient-to-b from-white to-[#FFF3F7] border-[#FFAEC0] border-b-[#F48AA4] text-[#D81B60]'
                            }`}
                            title={playerName || 'Pemain_1 (Anda)'}
                          >
                            <span className="font-black text-[11px] leading-none flex items-center gap-1">
                              <span>P1</span>
                              {!isSelfEliminated && (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              )}
                            </span>
                            <span
                              className={`text-[9px] font-extrabold leading-none mt-0.5 inline-flex items-center gap-0.5 ${
                                isSelfEliminated ? 'text-rose-500' : 'text-emerald-700'
                              }`}
                            >
                              {isSelfEliminated ? (
                                <>
                                  <KoSkullIcon className="w-2.5 h-2.5" />
                                  <span>KO</span>
                                </>
                              ) : (
                                `${selfFill}%`
                              )}
                            </span>
                            {!isSelfEliminated && (
                              <div className="w-full h-1 rounded-full bg-pink-100 overflow-hidden mt-1">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    selfFill >= 80
                                      ? 'bg-rose-500'
                                      : selfFill >= 50
                                      ? 'bg-amber-400'
                                      : 'bg-emerald-400'
                                  }`}
                                  style={{ width: `${Math.max(8, selfFill)}%` }}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* Opponents P2, P3, P4... */}
                      {opponents.slice(0, currentMaxPlayers - 1).map((opp, idx) => {
                        const isSelected = selectedTargetId === opp.id;
                        const isAlive = opp.isAlive;
                        return (
                          <button
                            key={opp.id}
                            data-opponent-id={opp.id}
                            data-opponent-alive={isAlive ? 'true' : 'false'}
                            type="button"
                            disabled={!isAlive}
                            onClick={() => {
                              if (!isAlive) return;
                              setSelectedTargetId(opp.id);
                              sounds.playPickup();
                            }}
                            className={`min-w-[68px] px-2.5 py-1 rounded-[16px] flex flex-col items-center justify-center font-comfortaa flex-shrink-0 transition-all relative ${
                              !isAlive
                                ? 'opacity-40 line-through bg-gray-100 border-2 border-gray-300 text-gray-400 cursor-not-allowed'
                                : isSelected
                                ? 'bg-gradient-to-b from-[#FFF0F5] to-[#FFE0EC] border-2 border-[#FF3366] border-b-[3px] border-b-[#BE123C] ring-2 ring-[#FF3366]/35 text-[#D81B60] font-extrabold scale-105 shadow-sm cursor-pointer'
                                : 'bg-white border-2 border-[#FFD2DF] border-b-[3px] border-b-[#F7B6CA] text-[#241022] shadow-xs hover:border-[#FF5C7A] cursor-pointer'
                            }`}
                            title={`${opp.name || `P${idx + 2}`} • Skor ${opp.score ?? 0} • ${opp.boardFillPercent}% isi`}
                          >
                            <span className="font-black text-[11px] leading-none flex items-center gap-0.5">
                              {isAlive && isSelected && (
                                <Crosshair className="w-2.5 h-2.5 text-[#E11D48] flex-shrink-0" />
                              )}
                              <span>P{idx + 2}</span>
                              {isAlive && opp.sabotaged && (
                                <span
                                  data-rival-sabotaged="true"
                                  className="inline-flex items-center"
                                >
                                  {opp.pendingFrostActive ? (
                                    <FrostShardIcon className="w-2.5 h-2.5 text-sky-600" />
                                  ) : (opp.pendingToxicCharges ?? 0) > 0 ? (
                                    <ToxicCubeIcon className="w-2.5 h-2.5 text-fuchsia-600" />
                                  ) : (
                                    <ManaBoltIcon className="w-2.5 h-2.5 text-amber-500" />
                                  )}
                                </span>
                              )}
                            </span>
                            <span
                              className={`text-[9px] font-extrabold leading-none mt-0.5 inline-flex items-center gap-0.5 ${
                                !isAlive
                                  ? 'text-gray-400'
                                  : opp.boardFillPercent >= 80
                                  ? 'text-rose-600 animate-pulse font-black'
                                  : 'text-[#6D4759]'
                              }`}
                            >
                              {isAlive ? (
                                <>
                                  <span>{opp.boardFillPercent}%</span>
                                  <span>·</span>
                                  <StarScoreIcon className="w-2.5 h-2.5" />
                                  <span>{opp.score ?? 0}</span>
                                </>
                              ) : (
                                <>
                                  <KoSkullIcon className="w-2.5 h-2.5" />
                                  <span>KO</span>
                                </>
                              )}
                            </span>
                            {isAlive && (
                              <div className="w-full h-1 rounded-full bg-pink-100 overflow-hidden mt-1">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    opp.boardFillPercent >= 80
                                      ? 'bg-rose-500'
                                      : opp.boardFillPercent >= 50
                                      ? 'bg-amber-400'
                                      : 'bg-sky-400'
                                  }`}
                                  style={{ width: `${Math.max(8, opp.boardFillPercent)}%` }}
                                />
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Battleground Spectating Banner when eliminated mid-match while round still ACTIVE */}
                  {isSelfEliminated && (
                    <div
                      data-spectating-banner="true"
                      className="w-full max-w-[368px] px-3 py-1.5 mt-0.5 rounded-2xl bg-[#241022] text-white border border-pink-400/35 text-[10px] font-comfortaa font-bold flex items-center justify-center gap-1.5 shadow-sm"
                    >
                      <SpectateEyeIcon className="w-3.5 h-3.5 text-sky-300 flex-shrink-0" />
                      <span>
                        {language === 'id'
                          ? `TERELIMINASI${selfFinishRank > 0 ? ` (Peringkat #${selfFinishRank})` : ''} • Menonton sisa pertarungan on-chain...`
                          : `ELIMINATED${selfFinishRank > 0 ? ` (Rank #${selfFinishRank})` : ''} • Spectating remaining on-chain battle...`}
                      </span>
                    </div>
                  )}

                  {/* 3-WEAPON MULTI-WEAPON TACTICAL DOCK */}
                  <div className="w-full px-1 mt-0.5 flex flex-col items-center gap-1">
                    {!roundWeaponsEnabled ? (
                      <div
                        data-zen-mode-pill="true"
                        className="w-full max-w-[368px] h-8 rounded-[16px] bg-emerald-50 border border-emerald-200 px-3 flex items-center justify-center gap-1.5 text-[10px] font-comfortaa font-extrabold text-emerald-700 select-none"
                      >
                        <ZenRingIcon className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>
                          {language === 'id'
                            ? 'MODE ZEN AKTIF • Tanpa Senjata Sabotase'
                            : 'ZEN MODE ACTIVE • Weapons Disabled'}
                        </span>
                      </div>
                    ) : mana >= 30 ? (
                      <div className="w-full max-w-[368px] grid grid-cols-3 gap-1.5 select-none">
                        <button
                          data-single-attack-btn
                          data-weapon-btn="glitch"
                          data-weapon-type="blossom"
                          type="button"
                          disabled={isSelfEliminated || mana < 30}
                          onClick={() => handleFireWeapon('glitch')}
                          className={`h-10 sm:h-11 rounded-[18px] border-b-[4px] transition-all flex flex-col items-center justify-center leading-tight font-comfortaa font-black text-[10px] sm:text-[11px] uppercase ${
                            !isSelfEliminated && mana >= 30
                              ? 'shine-sweep bg-gradient-to-b from-[#FF6584] to-[#E11D48] text-white border-[#9F1239] shadow-[0_6px_16px_rgba(225,29,72,0.36)] hover:brightness-105 active:translate-y-0.5 active:border-b-[1px] cursor-pointer'
                              : 'bg-[#F8FAFC] text-[#94A3B8] border-[#CBD5E1] opacity-75 cursor-not-allowed'
                          }`}
                          title={language === 'id' ? 'Glitch Stone: 1 Batu Sabotase (30 Mana)' : 'Glitch Stone: 1 Stone (30 Mana)'}
                        >
                          <span className="inline-flex items-center gap-1">
                            <GlitchGemIcon className="w-3 h-3" />
                            <span>GLITCH</span>
                          </span>
                          <span className="text-[9px] text-pink-100 font-bold">30 MANA</span>
                        </button>

                        <button
                          data-weapon-btn="toxic"
                          data-weapon-type="toxic"
                          type="button"
                          disabled={isSelfEliminated || mana < 60}
                          onClick={() => handleFireWeapon('toxic')}
                          className={`h-10 sm:h-11 rounded-[18px] border-b-[4px] transition-all flex flex-col items-center justify-center leading-tight font-comfortaa font-black text-[10px] sm:text-[11px] uppercase ${
                            !isSelfEliminated && mana >= 60
                              ? 'shine-sweep bg-gradient-to-b from-fuchsia-500 to-purple-700 text-white border-purple-900 shadow-[0_6px_16px_rgba(168,85,247,0.38)] hover:brightness-105 active:translate-y-0.5 active:border-b-[1px] cursor-pointer'
                              : 'bg-[#F8FAFC] text-[#94A3B8] border-[#CBD5E1] opacity-75 cursor-not-allowed'
                          }`}
                          title={language === 'id' ? 'Toxic Hand: Kutuk slot lawan jadi 3×3 (60 Mana)' : 'Toxic Hand: Curse rival slot to 3×3 (60 Mana)'}
                        >
                          <span className="inline-flex items-center gap-1">
                            <ToxicCubeIcon className="w-3 h-3" />
                            <span>TOXIC</span>
                          </span>
                          <span className={`text-[9px] font-bold ${!isSelfEliminated && mana >= 60 ? 'text-fuchsia-100' : 'text-slate-400'}`}>
                            {mana >= 60 ? '60 MANA' : `${mana}/60`}
                          </span>
                        </button>

                        <button
                          data-weapon-btn="frost"
                          data-weapon-type="frost"
                          type="button"
                          disabled={isSelfEliminated || mana < 100}
                          onClick={() => handleFireWeapon('frost')}
                          className={`h-10 sm:h-11 rounded-[18px] border-b-[4px] transition-all flex flex-col items-center justify-center leading-tight font-comfortaa font-black text-[10px] sm:text-[11px] uppercase ${
                            !isSelfEliminated && mana >= 100
                              ? 'shine-sweep bg-gradient-to-b from-sky-400 to-blue-600 text-white border-blue-800 shadow-[0_6px_16px_rgba(56,189,248,0.42)] hover:brightness-105 active:translate-y-0.5 active:border-b-[1px] cursor-pointer'
                              : 'bg-[#F8FAFC] text-[#94A3B8] border-[#CBD5E1] opacity-75 cursor-not-allowed'
                          }`}
                          title={language === 'id' ? 'Frost Lock: 3 Batu Frost + Beku Kombo & -50% Mana (100 Mana)' : 'Frost Lock: 3 Frost Stones + Combo Freeze (100 Mana)'}
                        >
                          <span className="inline-flex items-center gap-1">
                            <FrostShardIcon className="w-3 h-3" />
                            <span>FROST</span>
                          </span>
                          <span className={`text-[9px] font-bold ${!isSelfEliminated && mana >= 100 ? 'text-sky-100' : 'text-slate-400'}`}>
                            {mana >= 100 ? '100 MANA' : `${mana}/100`}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <div className="w-full max-w-[368px] h-9 sm:h-10 rounded-[18px] bg-white border border-[#FBCFE0] border-b-[3px] border-b-[#F7B6CA] shadow-xs px-3 flex items-center justify-between relative overflow-hidden select-none">
                        <div
                          className="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-[#FF9EB5]/45 via-[#FF6584]/55 to-[#FF3366]/65 transition-all duration-300"
                          style={{ width: `${Math.min(100, (mana / 30) * 100)}%` }}
                        />
                        <div className="relative z-10 flex items-center gap-1.5 font-comfortaa font-bold text-[11px] text-[#241022]">
                          <ManaBoltIcon className="w-3.5 h-3.5 text-[#E11D48]" />
                          <span className="font-extrabold text-[#D81B60]">
                            MANA {mana}/30
                          </span>
                        </div>
                        <div className="relative z-10 flex items-center gap-1 text-[9.5px] font-comfortaa font-bold text-[#6D4759]">
                          <span className="px-1.5 py-0.5 rounded-full bg-pink-50 border border-pink-200/80 text-[#BE123C]">30</span>
                          <span className="px-1.5 py-0.5 rounded-full bg-purple-50 border border-purple-200/80 text-purple-700">60</span>
                          <span className="px-1.5 py-0.5 rounded-full bg-sky-50 border border-sky-200/80 text-sky-700">100</span>
                        </div>
                      </div>
                    )}

                    {isFrostLocked && (
                      <div
                        data-frost-lock-badge="true"
                        className="px-3 py-0.5 rounded-full bg-sky-100 border border-sky-400 text-[10px] font-comfortaa font-extrabold text-sky-800 inline-flex items-center gap-1"
                      >
                        <FrostShardIcon className="w-3 h-3 flex-shrink-0" />
                        <span>
                          {language === 'id'
                            ? 'FROST LOCK AKTIF: Kombo Beku & Mana -50% Langkah Ini'
                            : 'FROST LOCK ACTIVE: Combo Frozen & -50% Mana Next Move'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* On-Chain PvP Controls */}
                  {activeRoundId !== null && (() => {
                    const isTimerExpiredOnChain =
                      roundStartTime > 0 && onChainTimestamp > 0
                        ? onChainTimestamp > roundStartTime + roundDurationSec
                        : timeLeft === 0;
                    const afkRivals = !isTimerExpiredOnChain
                      ? opponents.filter(
                          (o) =>
                            o.isAlive &&
                            o.walletAddress &&
                            o.lastMoveTimestamp &&
                            onChainTimestamp > 0 &&
                            onChainTimestamp > o.lastMoveTimestamp + 8
                        )
                      : [];
                    const needsSessionGas = !isSelfEliminated && Number(sessionBalanceMon || '0') < 0.06;
                    if (!needsSessionGas && afkRivals.length === 0 && !isTimerExpiredOnChain) return null;
                    return (
                      <div className="w-full px-2 mt-1 flex items-center justify-center gap-1.5 flex-wrap">
                        {needsSessionGas && (
                          <button
                            type="button"
                            data-ingame-fund-session-btn
                            disabled={isFundingSession}
                            onClick={handleFundSessionKey}
                            className="px-3 py-1 rounded-full bg-[#FFEBF1] hover:bg-pink-100 border border-[#F43F5E] text-[10px] font-comfortaa font-extrabold text-[#BE123C] cursor-pointer active:scale-95 disabled:opacity-60 inline-flex items-center gap-1"
                          >
                            <ManaBoltIcon className="w-3 h-3" />
                            <span>
                              {isFundingSession
                                ? (language === 'id' ? 'Mengisi Gas...' : 'Funding Gas...')
                                : (language === 'id' ? 'Isi Gas Session (+0.25 MON)' : 'Fund Session Gas (+0.25 MON)')}
                            </span>
                          </button>
                        )}
                        {afkRivals.map((afkRival) => (
                          <button
                            key={afkRival.id}
                            type="button"
                            data-claim-afk-btn
                            data-claim-afk-target={afkRival.walletAddress}
                            disabled={isFinalizingOnChain}
                            onClick={() => handleClaimOpponentTimeout(afkRival.walletAddress as Address)}
                            className="px-3 py-1 rounded-full bg-amber-100 hover:bg-amber-200 border border-amber-400 text-[10px] font-comfortaa font-extrabold text-amber-900 cursor-pointer active:scale-95 disabled:opacity-60 inline-flex items-center gap-1"
                          >
                            <ManaBoltIcon className="w-3 h-3" />
                            <span>{language === 'id' ? `Klaim AFK (${afkRival.name})` : `Claim AFK (${afkRival.name})`}</span>
                          </button>
                        ))}
                        {isTimerExpiredOnChain && (
                          <button
                            type="button"
                            data-finalize-round-btn
                            disabled={isFinalizingOnChain}
                            onClick={handleEndRoundByTimer}
                            className="px-3 py-1 rounded-full bg-emerald-100 hover:bg-emerald-200 border border-emerald-400 text-[10px] font-comfortaa font-extrabold text-emerald-900 cursor-pointer active:scale-95 disabled:opacity-60 inline-flex items-center gap-1"
                          >
                            <FinishFlagIcon className="w-3 h-3" />
                            <span>{language === 'id' ? 'Finalisasi Ronde On-Chain' : 'Finalize On-Chain Round'}</span>
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* ============================================================ */}
              {/* 4. MAIN 8x8 BOARD (Calendar/Pop-it Notepad Style)             */}
              {/* ============================================================ */}
              <main
                ref={mainBoardContainerRef}
                className="flex-1 min-h-0 w-full flex items-center justify-center my-0.5 relative pt-3 pb-1"
              >
                {/* HUD Peringatan Serangan Masuk dari Combat Inbox */}
                <IncomingAttackBanner pendingAttacks={pendingAttacks} />

                <div
                  style={{
                    width: `${boardBoxSize}px`,
                    height: `${boardBoxSize}px`,
                    maxWidth: '100%',
                    maxHeight: 'calc(100% - 20px)',
                  }}
                  className="relative aspect-square flex items-center justify-center mt-1"
                >
                  <Board3D
                    ref={board3DRef}
                    board={board}
                    sabotageMask={sabotageMask}
                    ghostMask={ghostMask}
                    isGhostValid={isGhostValid}
                    clearingRows={clearingRows}
                    clearingCols={clearingCols}
                    cellColors={cellColors}
                    clearBanner={clearBanner}
                    isShaking={isShaking}
                    onCellClick={handleCellClick}
                  />
                </div>
              </main>

              {/* ============================================================ */}
              {/* 5. HAND TRAY (3 Piece Slots Spawner Dock)                     */}
              {/* ============================================================ */}
              <footer className="flex-shrink-0 w-full pb-1 flex flex-col items-center">
                <HandTray
                  pieces={pieces}
                  used={used}
                  canFit={piecesCanFit}
                  toxicSlots={toxicSlots}
                  disabled={isSelfEliminated}
                  isRespawning={isHandSyncing}
                  selectedSlot={selectedSlot}
                  draggedSlot={isDragging ? draggedSlot : null}
                  onSelectSlot={(slot) => setSelectedSlot(slot)}
                  onDragStart={handleDragStart}
                />
              </footer>
            </>
          )}

          {/* Game Pause Modal */}
          <GamePauseModal
            isOpen={isPaused}
            score={score}
            isMuted={isMuted}
            onResume={() => setIsPaused(false)}
            onRestart={() => {
              setIsPaused(false);
              if (activeRoundId !== null) {
                handleBackToLobby();
              } else {
                handleRestart();
              }
            }}
            onBackToLobby={() => {
              setIsPaused(false);
              handleBackToLobby();
            }}
            onToggleMute={() => setIsMuted(sounds.toggleMute())}
          />

          {/* Game Over Modal */}
          {isGameOver && (
            <GameOverModal
              isWinner={isWinner}
              rank={rank}
              score={score}
              prizeMon={calculatedPrize}
              maxCombo={maxCombo}
              sabotageCount={sabotageSentCount}
              playerName={playerName}
              maxPlayers={actualPlayerCount}
              onRestart={activeRoundId !== null ? handleBackToLobby : handleRestart}
              onBackToLobby={handleBackToLobby}
              onClaimPrize={
                activeRoundId !== null
                  ? async () => {
                      const hash = await sessionEngine.claimPrize();
                      setHasClaimedCurrentPrize(true);
                      await refreshOnChainBalances();
                      showNotice(
                        language === 'id'
                          ? `Hadiah berhasil diklaim ke dompet · Tx ${hash.slice(0, 10)}`
                          : `Prize successfully claimed to wallet · Tx ${hash.slice(0, 10)}`,
                        5000
                      );
                      return hash;
                    }
                  : undefined
              }
              sessionBalanceMon={sessionBalanceMon}
              isSweepingGas={isSweepingGas}
              onSweepSessionGas={handleSweepSessionGas}
            />
          )}
        </div>
      </div>

      {/* Global Toast Notice (terlihat di Lobi, Halaman QR Host, dan Gameplay) */}
      {txNotice && !arenaSetupState && (
        <div
          data-global-toast
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] max-w-[92vw] sm:max-w-[460px] px-4 py-2 rounded-full bg-[#241022]/95 text-white border border-[#FF4D79]/40 shadow-[0_12px_32px_rgba(36,16,34,0.28)] text-center text-[11px] sm:text-xs font-comfortaa font-bold pointer-events-none"
        >
          {txNotice}
        </div>
      )}

      {/* Visual Projectile Laser Beams (Sabotage VFX) */}
      <LaserBeams
        beams={activeBeams}
        onBeamComplete={(id) => setActiveBeams((prev) => prev.filter((b) => b.id !== id))}
      />

      {/* Screen Red Flash Vignette on Incoming Sabotage Hit */}
      {isAttackedFlash && (
        <div className="fixed inset-0 pointer-events-none z-50 border-[8px] border-rose-500/70 bg-rose-500/15 animate-ping transition-all" />
      )}

      {/* Stage Presentation QR Code Modal */}
      <LobbyQRModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
      />

      {/* 15-Second Quick Guide Modal for Judges */}
      <HowToPlayModal
        isOpen={isHelpModalOpen}
        onClose={() => setIsHelpModalOpen(false)}
        onOpenPitchDeck={() => setIsPitchDeckOpen(true)}
        onOpenQr={() => setIsQrModalOpen(true)}
      />

      {/* 10-Slide Interactive Stage Pitch Deck Modal */}
      <PitchDeckModal
        isOpen={isPitchDeckOpen}
        onClose={() => setIsPitchDeckOpen(false)}
      />

      {/* Host Tournament Arena Creation Modal (P2P Buy-in vs Sponsored Bounty) */}
      <CreateArenaModal
        isOpen={isCreateArenaOpen}
        onClose={() => setIsCreateArenaOpen(false)}
        hostName={playerName}
        onCreateArena={handleCreateArena}
      />

      {/* Live Camera QR Scanner Modal (Mobile / MetaMask in-app / Desktop) */}
      <CameraQrScannerModal
        isOpen={isCameraScannerOpen}
        onClose={() => setIsCameraScannerOpen(false)}
        onScanSuccess={handleScanQrSuccess}
      />

      {/* Hybrid Monad Testnet Faucet Modal (Auto-Claim + 4 Official Backup Faucets) */}
      <FaucetModal
        isOpen={isFaucetModalOpen}
        onClose={() => setIsFaucetModalOpen(false)}
        userAddress={userAddress}
        mainBalanceMon={mainBalanceMon}
        isClaiming={isClaimingFaucet}
        lastResult={faucetResult}
        onClaimAuto={() => handleClaimFaucet(false)}
        onRefreshBalance={() => refreshOnChainBalances(userAddress)}
      />

      {/* In-App On-Chain Join Confirmation Modal (replaces blocked window.confirm on mobile WebViews) */}
      {pendingJoinConfirm && (
        <div
          data-join-confirm-modal
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#241022]/52 backdrop-blur-sm animate-fadeIn select-none font-quicksand text-[#241022]"
        >
          <div className="relative w-full max-w-[396px] flex flex-col items-center animate-modal-pop">
            <div className="absolute -top-6 left-0 right-0 flex items-center justify-center gap-7 pointer-events-none z-0">
              <div className="w-8 h-11 rounded-t-full bg-white border-2 border-[#FF758F] shadow-xs flex items-center justify-center pt-2 animate-ear-left origin-bottom">
                <div className="w-4 h-6 rounded-t-full bg-[#FF8DA1]/60" />
              </div>
              <div className="w-8 h-11 rounded-t-full bg-white border-2 border-[#FF758F] shadow-xs flex items-center justify-center pt-2 animate-ear-right origin-bottom">
                <div className="w-4 h-6 rounded-t-full bg-[#FF8DA1]/60" />
              </div>
            </div>

            <div className="clay-card relative z-10 w-full rounded-[32px] p-6 ring-2 ring-white/80">
              <div className="flex items-center gap-3 mb-4">
                <MonadianLogoMark size={38} />
                <div className="min-w-0">
                  <h3 className="font-fredoka font-bold text-xl text-[#241022] leading-tight">
                    {language === 'id'
                      ? `Gabung Arena #${pendingJoinConfirm.roundId.toString()}`
                      : `Join Arena #${pendingJoinConfirm.roundId.toString()}`}
                  </h3>
                  <p className="text-xs font-medium text-[#6D4759] mt-0.5">
                    {language === 'id'
                      ? 'Data tiket diverifikasi langsung dari blockchain Monad.'
                      : 'Entry fee verified directly from Monad blockchain.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 mb-4">
                <div className="rounded-2xl bg-[#FFF7FA] border border-[#FBCFE0] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C6477] block">
                    {language === 'id' ? 'Tiket Masuk' : 'Entry Fee'}
                  </span>
                  <span
                    className={`mt-1 block font-fredoka font-bold text-base ${
                      pendingJoinConfirm.entryFeeWei === 0n ? 'text-emerald-700' : 'text-[#241022]'
                    }`}
                  >
                    {pendingJoinConfirm.entryFeeWei === 0n
                      ? language === 'id'
                        ? 'Gratis'
                        : 'Free'
                      : `${pendingJoinConfirm.entryFeeMon} MON`}
                  </span>
                </div>

                <div className="rounded-2xl bg-gradient-to-b from-[#FFFDF2] to-[#FEF9C3]/70 border border-[#FDE047] p-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#92400E] block">
                    {language === 'id' ? 'Pot Saat Ini' : 'Current Pool'}
                  </span>
                  <span className="mt-1 block font-fredoka font-bold text-base text-[#241022]">
                    {pendingJoinConfirm.prizePoolMon} MON
                  </span>
                </div>

                <div className="rounded-2xl bg-[#FFF7FA] border border-[#FBCFE0] p-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C6477] block">
                    {language === 'id' ? 'Peserta' : 'Players'}
                  </span>
                  <span className="mt-1 block font-fredoka font-bold text-sm text-[#241022]">
                    {pendingJoinConfirm.playerCount} / {pendingJoinConfirm.maxPlayers}
                  </span>
                </div>

                <div className="rounded-2xl bg-[#FFF7FA] border border-[#FBCFE0] p-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C6477] block">
                    {language === 'id' ? 'Mode' : 'Mode'}
                  </span>
                  <span className="mt-1 block font-fredoka font-bold text-sm text-[#241022]">
                    {pendingJoinConfirm.durationSeconds}s ·{' '}
                    {pendingJoinConfirm.weaponsEnabled
                      ? language === 'id'
                        ? 'Senjata'
                        : 'Weapons'
                      : 'Zen'}
                  </span>
                </div>
              </div>

              <p className="text-[11px] font-medium text-[#6D4759] bg-[#FFF8FA] border border-[#F3DCE5] rounded-2xl px-3.5 py-2.5 mb-4 leading-relaxed">
                {language === 'id'
                  ? 'Jika saldo gas Session Key rendah, +0.25 MON dapat diisi otomatis agar gerak 0-popup dan sisa gas 100% bisa ditarik kembali.'
                  : 'If Session Key gas is low, +0.25 MON may auto-fund for 0-popup moves and is 100% sweepable back anytime.'}
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPendingJoinConfirm(null)}
                  className="h-11 rounded-full bg-white hover:bg-[#FFF5F7] border border-[#E8CFD9] border-b-2 text-xs font-comfortaa font-bold text-[#6D4759] cursor-pointer active:translate-y-0.5 transition-all"
                >
                  {language === 'id' ? 'Batal' : 'Cancel'}
                </button>
                <button
                  type="button"
                  data-confirm-join-btn
                  disabled={isJoiningRoom}
                  onClick={() => executeConfirmedJoin(pendingJoinConfirm.roundId)}
                  className="shine-sweep h-11 rounded-full bg-gradient-to-r from-[#FF5577] via-[#FF3B66] to-[#E11D48] text-white border-b-[4px] border-[#A81136] text-xs font-comfortaa font-black shadow-[0_8px_20px_rgba(225,29,72,0.3)] hover:brightness-105 cursor-pointer active:translate-y-0.5 active:border-b-[2px] transition-all disabled:opacity-60"
                >
                  {language === 'id' ? 'Konfirmasi & Gabung' : 'Confirm & Join'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* On-Chain Arena Setup Step Progress Overlay (Anti-Slop Clean Stepper) */}
      {arenaSetupState && (
        <div
          data-arena-setup-modal
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#241022]/48 backdrop-blur-sm animate-fadeIn select-none font-quicksand text-[#241022]"
        >
          <div className="clay-card w-full max-w-[388px] rounded-[30px] p-6 ring-2 ring-white/80 animate-modal-pop">
            <div className="flex items-center gap-3 mb-4">
              <MonadianLogoMark size={40} />
              <div className="min-w-0">
                <h3 className="font-fredoka font-bold text-lg text-[#241022] leading-tight">
                  {arenaSetupState.title}
                </h3>
                <p className="text-xs font-medium text-[#6D4759] mt-0.5 leading-snug">
                  {arenaSetupState.subtitle}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {arenaSetupState.steps.map((step, idx) => (
                <div
                  key={step.id}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl border transition-colors ${
                    step.status === 'done'
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      : step.status === 'active'
                      ? 'bg-[#FFF5F7] border-[#FBCFE0] text-[#241022]'
                      : 'bg-[#FAFAFA] border-[#EFE5EA] text-[#8C6477]'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-[11px] font-bold ${
                      step.status === 'done'
                        ? 'bg-emerald-500 text-white'
                        : step.status === 'active'
                        ? 'bg-[#E11D48] text-white'
                        : 'bg-[#EFE5EA] text-[#8C6477]'
                    }`}
                  >
                    {step.status === 'done' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : step.status === 'active' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      idx + 1
                    )}
                  </span>
                  <span className="text-xs font-bold leading-snug">{step.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
