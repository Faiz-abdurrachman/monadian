import React, { useRef, useState } from 'react';
import {
  Swords,
  ArrowRight,
  LogOut,
  Copy,
  Check,
  Camera,
  Droplets,
  KeyRound,
  Wallet,
  Presentation,
  ArrowUp,
  RotateCcw,
} from 'lucide-react';
import { useLanguage } from '../locales/LanguageContext';
import { LanguageToggle } from './LanguageToggle';
import { sounds } from '../engine/audio';
import type { WalletAuthMethod } from '../engine/sessionKey';
import { MonadianBrandLockup, MonadianLogoMark } from './MonadianLogo';
import {
  TrophyBadgeIcon,
  SponsorGiftIcon,
  PrizeCoinIcon,
  ManaBoltIcon,
  BlossomPetalIcon,
} from './MonadianIcons';
import {
  InteractiveMiniBlast,
  WeaponShowcaseLab,
  PodiumAndTrustBento,
} from './LandingPlaygrounds';

export interface GuestRoomInfo {
  roomCode: string;
  mode: 'buyIn' | 'sponsored';
  pot: string;
}

interface LobbyLandingViewProps {
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  onEnterArena: () => void;
  onOpenCreateArena: () => void;
  isLiveTestnet: boolean;
  onToggleNetwork: () => void;
  onOpenGuide: () => void;
  onOpenPitchDeck?: () => void;
  onOpenQr?: () => void;
  onOpenQrScanner?: () => void;
  onJoinRoom?: (codeOrUrl: string) => void;
  isJoiningRoom?: boolean;
  sessionAddress?: string | null;
  guestRoomInfo?: GuestRoomInfo | null;
  userAddress?: string | null;
  authMethod?: WalletAuthMethod | null;
  googleEmail?: string | null;
  isPrivyConfigured?: boolean;
  isGoogleAuthenticating?: boolean;
  onLoginWithGoogle?: () => void;
  onExportGoogleWallet?: () => void;
  isConnectingWallet?: boolean;
  isDisconnecting?: boolean;
  onConnectWallet?: () => void;
  onDisconnectWallet?: () => void;
  mainBalanceMon?: string;
  isTestnetFaucetAvailable?: boolean;
  isFaucetEligible?: boolean;
  isClaimingFaucet?: boolean;
  onClaimFaucet?: () => void;
  onOpenFaucetModal?: () => void;
  claimableMon?: string;
  isClaimingVault?: boolean;
  onClaimVaultBalance?: () => void;
  sponsorRefundInfo?: { roundId: string; amountMon: string } | null;
  isClaimingSponsorRefund?: boolean;
  onClaimSponsorRefund?: () => void;
  sessionBalanceMon?: string;
  isSweepingGas?: boolean;
  onSweepSessionGas?: () => void;
}

const GoogleGIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.57.38-2.29V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"
    />
    <path
      fill="#EA4335"
      d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.88 8.88 4.77 12 4.77z"
    />
  </svg>
);

const BUNNY_QUIPS_ID = [
  'Siap kirim Frost Lock ke papan lawan?',
  'Finalitas blok Monad 0.3 detik.',
  'Hati-hati slot tangan jadi kubus 3x3.',
  'Klik blok permen di sekitar sini.',
  'Tembak Glitch saat papan lawan penuh.',
  'Podium 3 pemenang bagi 65%, 20%, 10%.',
];

const BUNNY_QUIPS_EN = [
  'Ready to drop a Frost Lock?',
  'Monad confirms every move in 0.3s.',
  'Watch out for the Toxic 3x3 hand curse.',
  'Tap the floating candy blocks nearby.',
  'Fire Glitch when a rival board gets tight.',
  'Top 3 podium splits 65%, 20%, and 10%.',
];

interface FloatingBlockSpec {
  id: string;
  layout: number[][];
  gradient: string;
  posClass: string;
  animClass: string;
}

const ORBITING_BLOCKS: FloatingBlockSpec[] = [
  {
    id: 'mango-sq',
    layout: [
      [1, 1],
      [1, 1],
    ],
    gradient:
      'bg-gradient-to-br from-[#FDE047] via-[#F59E0B] to-[#D97706] shadow-[0_3px_0_#92400E,0_8px_16px_rgba(245,158,11,0.3)]',
    posClass: 'top-3 left-2 sm:left-5',
    animClass: 'animate-orbit-a',
  },
  {
    id: 'cyan-bar',
    layout: [[1, 1, 1]],
    gradient:
      'bg-gradient-to-br from-[#7DD3FC] via-[#38BDF8] to-[#0284C7] shadow-[0_3px_0_#0369A1,0_8px_16px_rgba(56,189,248,0.3)]',
    posClass: 'top-7 right-1 sm:right-4',
    animClass: 'animate-orbit-b',
  },
  {
    id: 'coral-l',
    layout: [
      [1, 0],
      [1, 1],
    ],
    gradient:
      'bg-gradient-to-br from-[#FF758F] via-[#FF4D6D] to-[#D81B60] shadow-[0_3px_0_#9F1239,0_8px_16px_rgba(255,77,109,0.3)]',
    posClass: 'bottom-10 left-1 sm:left-3',
    animClass: 'animate-orbit-c',
  },
  {
    id: 'mint-t',
    layout: [
      [1, 1, 1],
      [0, 1, 0],
    ],
    gradient:
      'bg-gradient-to-br from-[#5EEAD4] via-[#2DD4BF] to-[#0D9488] shadow-[0_3px_0_#115E59,0_8px_16px_rgba(45,212,191,0.3)]',
    posClass: 'bottom-9 right-1 sm:right-5',
    animClass: 'animate-orbit-a',
  },
];

export const LobbyLandingView: React.FC<LobbyLandingViewProps> = ({
  onEnterArena,
  onOpenCreateArena,
  onOpenGuide,
  onOpenPitchDeck,
  onOpenQrScanner,
  onJoinRoom,
  isJoiningRoom = false,
  guestRoomInfo,
  userAddress,
  authMethod,
  googleEmail,
  isPrivyConfigured,
  isGoogleAuthenticating,
  onLoginWithGoogle,
  onExportGoogleWallet,
  isConnectingWallet,
  isDisconnecting = false,
  onConnectWallet,
  onDisconnectWallet,
  mainBalanceMon = '0',
  isTestnetFaucetAvailable = false,
  isFaucetEligible = false,
  isClaimingFaucet = false,
  onClaimFaucet,
  onOpenFaucetModal,
  claimableMon,
  isClaimingVault,
  onClaimVaultBalance,
  sponsorRefundInfo,
  isClaimingSponsorRefund,
  onClaimSponsorRefund,
  sessionBalanceMon = '0',
  isSweepingGas = false,
  onSweepSessionGas,
}) => {
  const { language } = useLanguage();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const heroStageRef = useRef<HTMLDivElement>(null);

  const [copied, setCopied] = useState<boolean>(false);
  const [pokeCount, setPokeCount] = useState<number>(0);
  const [isBunnySquishing, setIsBunnySquishing] = useState<boolean>(false);
  const [poppedBlock, setPoppedBlock] = useState<{ id: string; seq: number } | null>(null);
  const [activeNav, setActiveNav] = useState<'play' | 'mini-blast' | 'weapons' | 'podium'>('play');

  const numericMainBalance = Number.isFinite(Number(mainBalanceMon)) ? Number(mainBalanceMon) : 0;
  const numericSessionBalance = Number.isFinite(Number(sessionBalanceMon)) ? Number(sessionBalanceMon) : 0;

  const handleStartClassic = () => {
    sounds.playPickup();
    onEnterArena();
  };

  const handleStartArena = () => {
    sounds.playPickup();
    if (!userAddress) {
      const hasInjectedWallet =
        typeof window !== 'undefined' && Boolean((window as unknown as { ethereum?: unknown }).ethereum);
      if (!hasInjectedWallet && isPrivyConfigured && onLoginWithGoogle) {
        onLoginWithGoogle();
      } else if (onConnectWallet) {
        onConnectWallet();
      }
    } else {
      onOpenCreateArena();
    }
  };

  const handleCopyAddress = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (userAddress) {
      navigator.clipboard?.writeText(userAddress).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = heroStageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${Math.round(e.clientX - rect.left)}px`);
    el.style.setProperty('--my', `${Math.round(e.clientY - rect.top)}px`);
  };

  const handlePokeBunny = () => {
    sounds.playPickup();
    setPokeCount((prev) => prev + 1);
    setIsBunnySquishing(false);
    requestAnimationFrame(() => setIsBunnySquishing(true));
  };

  const handlePopFloatingBlock = (id: string) => {
    sounds.playDrop();
    setPoppedBlock((prev) => ({ id, seq: (prev?.seq ?? 0) + 1 }));
    setPokeCount((prev) => prev + 1);
  };

  const scrollToSection = (sectionId: 'play' | 'mini-blast' | 'weapons' | 'podium') => {
    sounds.playPickup();
    setActiveNav(sectionId);
    if (sectionId === 'play') {
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const target = document.getElementById(`landing-${sectionId}`);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const formatAddress = (addr: string) => {
    if (addr.length <= 22) return addr;
    return `${addr.slice(0, 10)}...${addr.slice(-8)}`;
  };

  const quips = language === 'id' ? BUNNY_QUIPS_ID : BUNNY_QUIPS_EN;
  const activeQuip =
    pokeCount > 0
      ? quips[(pokeCount - 1) % quips.length]
      : userAddress
      ? language === 'id'
        ? 'Dompet aktif. Siap buka arena PvP.'
        : 'Wallet connected. Ready for PvP.'
      : language === 'id'
      ? 'Sentuh kelinci atau langsung main.'
      : 'Tap the bunny or jump straight in.';

  return (
    <div
      ref={scrollContainerRef}
      onMouseMove={handlePointerMove}
      className="w-full h-[100dvh] overflow-y-auto overflow-x-hidden touch-pan-y select-none font-quicksand bg-gradient-to-b from-[#FFF6F8] via-[#FFEDF2] to-[#FFF6F0] text-[#241022] relative scroll-smooth"
    >
      <div ref={heroStageRef} className="relative w-full min-h-full overflow-x-hidden">
        {/* Subtle Architectural Tile Grid + Mouse Spotlight */}
        <div className="fixed inset-0 motion-tile-grid pointer-events-none" aria-hidden="true" />
        <div className="fixed inset-0 motion-spotlight pointer-events-none" aria-hidden="true" />

        {/* Soft Ambient Warm Lighting */}
        <div
          className="absolute -top-24 -left-24 w-[420px] h-[420px] rounded-full bg-pink-300/25 blur-[130px] pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute top-[30%] -right-24 w-[420px] h-[420px] rounded-full bg-amber-200/28 blur-[130px] pointer-events-none"
          aria-hidden="true"
        />

        {/* ==================================================================== */}
        {/* 1. CLEAN 3-ZONE STICKY NAVBAR (Mathematically Overlap-Proof)         */}
        {/* ==================================================================== */}
        <header className="sticky top-0 z-40 w-full px-3 sm:px-6 pt-3 pb-2">
          <div
            data-landing-navbar
            className="max-w-[1140px] mx-auto px-3 sm:px-4 h-14 rounded-full bg-white/88 backdrop-blur-xl border border-[#FBCFE0] shadow-[0_8px_28px_rgba(36,16,34,0.07)] flex items-center justify-between lg:grid lg:grid-cols-[1fr_auto_1fr] gap-3"
          >
            {/* Left Zone: Premium M-Ear Bunny Crest + Monadian Wordmark */}
            <div className="flex items-center min-w-0 justify-self-start">
              <button
                type="button"
                data-navbar-brand
                onClick={() => scrollToSection('play')}
                className="inline-flex items-center cursor-pointer group focus:outline-none"
                aria-label="Monadian Home"
              >
                <MonadianBrandLockup size={34} textClassName="text-xl sm:text-[22px]" />
              </button>
            </div>

            {/* Center Zone: Desktop Navigation Pill (strictly lg+ >=1024px to prevent tablet collisions) */}
            <nav
              data-navbar-links
              className="hidden lg:inline-flex items-center p-1 rounded-full bg-[#FFF2F6] border border-[#FCD2DF] justify-self-center"
              aria-label="Landing sections"
            >
              {(
                [
                  { id: 'play', idLabel: 'Arena', enLabel: 'Arena' },
                  { id: 'mini-blast', idLabel: 'Mini-Blast', enLabel: 'Mini-Blast' },
                  { id: 'weapons', idLabel: 'Senjata', enLabel: 'Weapons' },
                  { id: 'podium', idLabel: 'Hadiah', enLabel: 'Prizes' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => scrollToSection(tab.id)}
                  className={`px-4 py-1.5 rounded-full text-xs font-comfortaa font-bold transition-all cursor-pointer whitespace-nowrap ${
                    activeNav === tab.id
                      ? 'bg-[#241022] text-white shadow-xs'
                      : 'text-[#6D4759] hover:text-[#241022]'
                  }`}
                >
                  {language === 'id' ? tab.idLabel : tab.enLabel}
                </button>
              ))}
            </nav>

            {/* Right Zone: Clean Utility Controls */}
            <div
              data-navbar-controls
              className="flex items-center justify-end gap-2 flex-shrink-0 justify-self-end"
            >
              <LanguageToggle />

              {onOpenPitchDeck && (
                <button
                  type="button"
                  onClick={() => {
                    sounds.playPickup();
                    onOpenPitchDeck();
                  }}
                  className="hidden sm:inline-flex items-center justify-center gap-1.5 px-3 h-8 rounded-full bg-[#241022] hover:bg-[#3A1836] text-white text-[11px] font-comfortaa font-bold active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                  title={language === 'id' ? 'Buka Pitch Deck' : 'Open Pitch Deck'}
                >
                  <Presentation className="w-3.5 h-3.5 text-pink-200 flex-shrink-0" />
                  <span className="hidden xl:inline">Deck</span>
                </button>
              )}

              {onOpenQrScanner && (
                <button
                  type="button"
                  onClick={onOpenQrScanner}
                  className="w-8 h-8 rounded-full bg-white border border-[#FBCFE0] flex items-center justify-center text-[#E11D48] hover:bg-pink-50 active:scale-95 transition-all cursor-pointer flex-shrink-0"
                  title={language === 'id' ? 'Scan QR Arena (Kamera)' : 'Scan Arena QR (Camera)'}
                  aria-label={language === 'id' ? 'Scan QR Arena (Kamera)' : 'Scan Arena QR (Camera)'}
                >
                  <Camera className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={onOpenGuide}
                className="w-8 h-8 rounded-full bg-white border border-[#FBCFE0] flex items-center justify-center text-[#6D4759] hover:text-[#E11D48] hover:bg-pink-50 active:scale-95 transition-all cursor-pointer font-comfortaa font-bold text-sm flex-shrink-0"
                title={language === 'id' ? 'Panduan Singkat' : 'Quick Guide'}
                aria-label={language === 'id' ? 'Panduan Singkat' : 'Quick Guide'}
              >
                ?
              </button>
            </div>
          </div>
        </header>

        {/* ==================================================================== */}
        {/* 2. HERO SECTION (Zero AI Badges, Clean Editorial Rhythm + Play)      */}
        {/* ==================================================================== */}
        <section
          id="landing-play"
          className="relative z-20 w-full max-w-[1140px] mx-auto px-4 sm:px-6 pt-4 pb-10 sm:pt-7 sm:pb-14"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
            {/* LEFT COLUMN (7 cols): Crisp Headline + Interactive Bunny Toy Stage */}
            <div className="lg:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left">
              <h1 className="font-fredoka font-bold text-[36px] sm:text-[50px] xl:text-[60px] leading-[1.02] tracking-[-0.025em] text-[#241022]">
                {language === 'id' ? (
                  <>
                    <span className="block">SUSUN BLOK.</span>
                    <span className="block">
                      SERANG LAWAN. <span className="kinetic-gradient-text whitespace-nowrap">REBUT MON.</span>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="block">BLAST BLOCKS.</span>
                    <span className="block">
                      STRIKE RIVALS. <span className="kinetic-gradient-text whitespace-nowrap">WIN MON.</span>
                    </span>
                  </>
                )}
              </h1>

              <p className="mt-3 text-sm sm:text-base font-semibold text-[#5E3A4B] max-w-[490px] leading-relaxed">
                {language === 'id'
                  ? 'Puzzle 8×8 real-time untuk 2 sampai 32 pemain di Monad. Pasang bidak, isi mana, lalu kirim sabotase langsung ke papan lawan.'
                  : 'Real-time 8×8 block puzzle for 2 to 32 players on Monad. Place pieces, charge mana, and send sabotage straight to rival boards.'}
              </p>

              {/* Interactive 3D Bunny Playground + 4 Clickable Candy Polyominoes */}
              <div className="relative w-full max-w-[440px] lg:max-w-[490px] mt-5 sm:mt-6 flex flex-col items-center justify-center">
                {/* Clean Comic Speech Bubble */}
                <div
                  key={activeQuip}
                  className="animate-speech-pop relative z-30 mb-3.5 px-4 py-1.5 rounded-full bg-white border border-[#FBCFE0] shadow-[0_6px_18px_rgba(36,16,34,0.07)] text-[11px] sm:text-xs font-comfortaa font-bold text-[#241022] inline-flex items-center gap-2"
                >
                  <span>{activeQuip}</span>
                  {pokeCount >= 3 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold">
                      +{pokeCount * 10}
                    </span>
                  )}
                  <span
                    className="w-2.5 h-2.5 bg-white border-r border-b border-[#FBCFE0] rotate-45 absolute -bottom-[5.5px] left-1/2 -translate-x-1/2"
                    aria-hidden="true"
                  />
                </div>

                {/* Bunny Stage Pedestal */}
                <div className="relative w-full h-[215px] sm:h-[260px] flex items-center justify-center">
                  <div
                    className="absolute bottom-2 w-[220px] sm:w-[260px] h-9 rounded-full bg-gradient-to-r from-pink-300/35 via-amber-200/35 to-rose-300/35 blur-md pointer-events-none"
                    aria-hidden="true"
                  />

                  {/* 4 Clickable Floating 3D Candy Polyominoes */}
                  {ORBITING_BLOCKS.map((blk) => {
                    const justPopped = poppedBlock?.id === blk.id;
                    return (
                      <button
                        key={blk.id}
                        type="button"
                        onClick={() => handlePopFloatingBlock(blk.id)}
                        title={language === 'id' ? 'Klik blok permen' : 'Pop candy block'}
                        aria-label={`Pop ${blk.id}`}
                        className={`absolute ${blk.posClass} z-20 p-1 bg-transparent cursor-pointer focus:outline-none group`}
                      >
                        <span
                          className={`block ${blk.animClass} p-2 rounded-2xl bg-white/85 backdrop-blur-sm border border-[#FBCFE0] shadow-[0_8px_20px_rgba(36,16,34,0.08)] group-hover:scale-110 group-active:scale-90 transition-transform`}
                        >
                          <span
                            className="grid gap-1"
                            style={{ gridTemplateColumns: `repeat(${blk.layout[0].length}, minmax(0, 1fr))` }}
                          >
                            {blk.layout.map((row, r) =>
                              row.map((cell, c) => (
                                <span
                                  key={`${r}-${c}`}
                                  className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full relative block ${
                                    cell ? blk.gradient : 'opacity-0'
                                  }`}
                                >
                                  {cell === 1 && (
                                    <span className="w-1 h-1 rounded-full bg-white/90 absolute top-0.5 right-0.5" />
                                  )}
                                </span>
                              ))
                            )}
                          </span>
                        </span>
                        {justPopped && (
                          <span
                            key={poppedBlock?.seq}
                            className="absolute -top-3 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#241022] text-white font-comfortaa font-black text-[9px] whitespace-nowrap pointer-events-none animate-pop-score"
                          >
                            +25
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {/* Interactive 3D Bunny Mascot (stable hit-target) */}
                  <button
                    type="button"
                    data-poke-bunny-btn
                    onClick={handlePokeBunny}
                    aria-label={language === 'id' ? 'Sentuh Maskot Monadian' : 'Tap Monadian Mascot'}
                    className="relative z-20 flex items-center justify-center cursor-pointer focus:outline-none group"
                  >
                    <span
                      className={`block ${
                        isBunnySquishing ? 'animate-bunny-squish' : 'animate-float-gentle'
                      }`}
                    >
                      {userAddress ? (
                        <img
                          src="/assets/homepage/bunny_connected.png"
                          alt="Monadian Mascot Connected"
                          className="w-[170px] sm:w-[210px] max-w-full h-auto object-contain drop-shadow-[0_16px_28px_rgba(36,16,34,0.16)] group-hover:scale-105 transition-transform select-none pointer-events-none"
                          style={{ aspectRatio: '1040 / 1620' }}
                        />
                      ) : (
                        <img
                          src="/assets/homepage/bunny_disconnected.png"
                          alt="Monadian Mascot"
                          className="w-[150px] sm:w-[186px] max-w-full h-auto object-contain drop-shadow-[0_16px_28px_rgba(36,16,34,0.16)] group-hover:scale-105 transition-transform select-none pointer-events-none"
                          style={{ aspectRatio: '972 / 1852' }}
                        />
                      )}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN (5 cols): Clean Clay Arcade Action Hub */}
            <div className="lg:col-span-5 w-full max-w-[400px] mx-auto flex flex-col items-center gap-3">
              {/* Best Score Trophy Pill (Honey-Gold Clay Medal) */}
              <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-gradient-to-b from-[#FFFDF2] to-[#FEF3C7] border border-[#FDE047] shadow-[0_4px_14px_rgba(245,158,11,0.18),inset_0_1px_0_rgba(255,255,255,0.95)]">
                <TrophyBadgeIcon className="w-4 h-4" />
                <span className="text-[11px] font-comfortaa font-extrabold tracking-wider text-[#92400E] uppercase">
                  BEST
                </span>
                <span className="text-sm font-comfortaa font-black text-[#D81B60] ml-0.5">
                  14,850
                </span>
              </div>

              {/* Low-Balance Monad Testnet Faucet Banner */}
              {userAddress && isFaucetEligible && onClaimFaucet && (
                <div
                  data-faucet-banner
                  className="w-full p-2.5 rounded-2xl bg-sky-50 border border-sky-200 shadow-xs text-left flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center flex-shrink-0">
                      <SponsorGiftIcon className="w-4 h-4" />
                    </span>
                    <div className="leading-tight min-w-0">
                      <span className="text-[10px] font-comfortaa font-extrabold text-sky-800 block truncate">
                        {language === 'id' ? 'Baru di Monad Testnet?' : 'New to Monad Testnet?'}
                      </span>
                      <span className="text-[11px] font-comfortaa font-bold text-[#241022] block truncate">
                        {language === 'id' ? 'Klaim 1.0 MON gratis buat PvP' : 'Claim 1.0 free MON for PvP'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-claim-faucet-btn
                    onClick={onClaimFaucet}
                    disabled={isClaimingFaucet}
                    className="py-1.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[10px] font-comfortaa font-extrabold shadow-xs active:scale-95 cursor-pointer disabled:opacity-60 flex-shrink-0 inline-flex items-center gap-1"
                  >
                    <ManaBoltIcon className="w-3 h-3" />
                    <span>
                      {isClaimingFaucet
                        ? language === 'id'
                          ? 'MENGKLAIM...'
                          : 'CLAIMING...'
                        : language === 'id'
                        ? 'KLAIM 1 MON'
                        : 'CLAIM 1 MON'}
                    </span>
                  </button>
                </div>
              )}

              {/* Vault Claimable Prize / Refund Banner */}
              {userAddress && claimableMon && Number(claimableMon) > 0 && onClaimVaultBalance && (
                <div className="w-full p-2.5 rounded-2xl bg-amber-50 border border-amber-300 shadow-xs text-left flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <PrizeCoinIcon className="w-7 h-7 flex-shrink-0" />
                    <div className="leading-tight">
                      <span className="text-[10px] font-comfortaa font-extrabold text-amber-900 block">
                        {language === 'id' ? 'Saldo Siap Klaim di Vault' : 'Claimable Vault Balance'}
                      </span>
                      <span className="text-[11px] font-comfortaa font-black text-[#241022]">
                        +{Number(claimableMon).toFixed(4)} MON
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-claim-vault-btn
                    onClick={onClaimVaultBalance}
                    disabled={isClaimingVault}
                    className="py-1.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-comfortaa font-extrabold shadow-xs active:scale-95 cursor-pointer disabled:opacity-60"
                  >
                    {isClaimingVault
                      ? language === 'id'
                        ? 'MENGKLAIM...'
                        : 'CLAIMING...'
                      : language === 'id'
                      ? 'KLAIM MON'
                      : 'CLAIM MON'}
                  </button>
                </div>
              )}

              {/* Sponsor Bounty Refund Banner */}
              {userAddress && sponsorRefundInfo && Number(sponsorRefundInfo.amountMon) > 0 && onClaimSponsorRefund && (
                <div className="w-full p-2.5 rounded-2xl bg-emerald-50 border border-emerald-300 shadow-xs text-left flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center flex-shrink-0">
                      <SponsorGiftIcon className="w-4 h-4" />
                    </span>
                    <div className="leading-tight">
                      <span className="text-[10px] font-comfortaa font-extrabold text-emerald-800 block">
                        {language === 'id'
                          ? `Refund Bounty Sponsor #${sponsorRefundInfo.roundId}`
                          : `Sponsor Bounty Refund #${sponsorRefundInfo.roundId}`}
                      </span>
                      <span className="text-[11px] font-comfortaa font-black text-[#241022]">
                        +{Number(sponsorRefundInfo.amountMon).toFixed(4)} MON
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-claim-sponsor-refund-btn
                    onClick={onClaimSponsorRefund}
                    disabled={isClaimingSponsorRefund}
                    className="py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-comfortaa font-extrabold shadow-xs active:scale-95 cursor-pointer disabled:opacity-60"
                  >
                    {isClaimingSponsorRefund
                      ? language === 'id'
                        ? 'MENGKLAIM...'
                        : 'CLAIMING...'
                      : language === 'id'
                      ? 'TARIK BOUNTY'
                      : 'CLAIM BOUNTY'}
                  </button>
                </div>
              )}

              {/* Leftover Session Key Gas Recovery Banner */}
              {userAddress && numericSessionBalance > 0.003 && onSweepSessionGas && (
                <div className="w-full p-2.5 rounded-2xl bg-white border border-slate-200 shadow-xs text-left flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center flex-shrink-0">
                      <ManaBoltIcon className="w-4 h-4" />
                    </span>
                    <div className="leading-tight min-w-0">
                      <span className="text-[10px] font-comfortaa font-extrabold text-slate-700 block truncate">
                        {language === 'id' ? 'Sisa Gas Session Key' : 'Leftover Session Gas'}
                      </span>
                      <span className="text-[11px] font-comfortaa font-black text-[#241022]">
                        {numericSessionBalance.toFixed(4)} MON
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-lobby-sweep-gas-btn
                    onClick={onSweepSessionGas}
                    disabled={isSweepingGas}
                    className="py-1.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-[10px] font-comfortaa font-extrabold shadow-xs active:scale-95 cursor-pointer disabled:opacity-60 flex-shrink-0 inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>
                      {isSweepingGas
                        ? language === 'id'
                          ? 'MENARIK...'
                          : 'SWEEPING...'
                        : language === 'id'
                        ? 'TARIK GAS'
                        : 'SWEEP GAS'}
                    </span>
                  </button>
                </div>
              )}

              {/* Guest Room Invitation Banner */}
              {guestRoomInfo && (
                <div className="w-full p-2.5 rounded-2xl bg-pink-50 border border-[#FF8DA8] shadow-sm text-left flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-pink-100 text-[#E11D48] flex items-center justify-center flex-shrink-0">
                      <BlossomPetalIcon className="w-4 h-4" />
                    </span>
                    <div className="leading-tight">
                      <span className="text-[10px] font-comfortaa font-extrabold text-[#D81B60] block">
                        {language === 'id'
                          ? `Undangan Room #${guestRoomInfo.roomCode}`
                          : `Room #${guestRoomInfo.roomCode} Invite`}
                      </span>
                      <span className="text-[10px] font-semibold text-[#574144]">
                        {guestRoomInfo.mode === 'sponsored'
                          ? language === 'id'
                            ? `Masuk Gratis • Pot Sponsor ${guestRoomInfo.pot} MON`
                            : `Free Entry • Sponsor Pot ${guestRoomInfo.pot} MON`
                          : language === 'id'
                          ? `Tiket Masuk ${guestRoomInfo.pot} MON`
                          : `Entry Fee ${guestRoomInfo.pot} MON`}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-guest-join-btn
                    disabled={isJoiningRoom}
                    onClick={() => {
                      if (isJoiningRoom) return;
                      if (onJoinRoom) {
                        onJoinRoom(guestRoomInfo.roomCode);
                      } else {
                        handleStartArena();
                      }
                    }}
                    className="py-1.5 px-3.5 rounded-xl bg-[#FF3B66] hover:bg-[#E11D48] text-white text-[10px] font-comfortaa font-extrabold shadow-xs active:scale-95 cursor-pointer flex-shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {isJoiningRoom
                      ? language === 'id'
                        ? 'MEMPROSES...'
                        : 'JOINING...'
                      : language === 'id'
                      ? 'GABUNG'
                      : 'JOIN'}
                  </button>
                </div>
              )}

              {/* WALLET & DUAL-AUTH CLAY CARD */}
              <div className="clay-card w-full rounded-[28px] p-4 sm:p-5 flex flex-col items-center gap-2.5">
                {userAddress ? (
                  <>
                    <div className="w-full flex items-center justify-between gap-2 px-1">
                      <span className="text-[11px] sm:text-xs font-comfortaa font-bold text-[#3B1F2D] truncate">
                        {authMethod === 'google'
                          ? `Google • ${googleEmail || (language === 'id' ? 'Wallet Otomatis' : 'Embedded Wallet')}`
                          : language === 'id'
                          ? 'Wallet Web3 • Monad'
                          : 'Web3 Wallet • Monad'}
                      </span>
                      <span
                        data-wallet-balance-pill
                        className={`text-[10px] sm:text-[11px] font-comfortaa font-extrabold px-2.5 py-0.5 rounded-full border flex-shrink-0 ${
                          numericMainBalance >= 0.5
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-amber-50 border-amber-200 text-amber-800'
                        }`}
                      >
                        {numericMainBalance.toFixed(4)} MON
                      </span>
                    </div>

                    <div className="w-full py-2.5 px-3.5 rounded-full bg-gradient-to-r from-[#F472B6] via-[#EC4899] to-[#E11D48] text-white shadow-[0_6px_16px_rgba(225,29,72,0.25)] flex items-center justify-between gap-2">
                      <span className="font-comfortaa font-bold text-xs sm:text-sm tracking-wide truncate">
                        {formatAddress(userAddress)}
                      </span>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={handleCopyAddress}
                          className="p-1.5 rounded-full bg-white/20 hover:bg-white/35 text-white transition-all cursor-pointer"
                          title={
                            copied
                              ? language === 'id'
                                ? 'Tersalin'
                                : 'Copied'
                              : language === 'id'
                              ? 'Salin Alamat'
                              : 'Copy Address'
                          }
                        >
                          {copied ? <Check className="w-3.5 h-3.5 text-white" /> : <Copy className="w-3.5 h-3.5 text-white" />}
                        </button>
                        {onDisconnectWallet && (
                          <button
                            type="button"
                            disabled={isDisconnecting}
                            onClick={onDisconnectWallet}
                            className="p-1.5 rounded-full bg-white/20 hover:bg-rose-700 text-white transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            title={language === 'id' ? 'Putuskan Akun' : 'Disconnect'}
                          >
                            <LogOut className="w-3.5 h-3.5 text-white" />
                          </button>
                        )}
                      </div>
                    </div>

                    {(isTestnetFaucetAvailable || (authMethod === 'google' && onExportGoogleWallet)) && (
                      <div className="w-full flex items-center gap-2">
                        {isTestnetFaucetAvailable && onOpenFaucetModal && (
                          <button
                            type="button"
                            data-open-faucet-btn
                            onClick={onOpenFaucetModal}
                            className="flex-1 py-2 px-3 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 font-comfortaa font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                          >
                            <Droplets className="w-3.5 h-3.5 text-sky-600" />
                            <span>{language === 'id' ? 'Faucet Gratis' : 'Free Faucet'}</span>
                          </button>
                        )}
                        {authMethod === 'google' && onExportGoogleWallet && (
                          <button
                            type="button"
                            data-export-wallet-btn
                            onClick={onExportGoogleWallet}
                            className="flex-1 py-2 px-3 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-comfortaa font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                            <span>Backup Key</span>
                          </button>
                        )}
                      </div>
                    )}

                    {onOpenQrScanner && (
                      <button
                        type="button"
                        onClick={onOpenQrScanner}
                        className="w-full py-2 px-3.5 rounded-full bg-[#FFF0F4] hover:bg-pink-100/80 border border-[#FCD2DF] text-[#9D174D] active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer font-comfortaa font-bold text-xs tracking-wider select-none"
                      >
                        <Camera className="w-3.5 h-3.5 text-[#E11D48]" />
                        <span>{language === 'id' ? 'SCAN QR ARENA (KAMERA)' : 'SCAN ARENA QR (CAMERA)'}</span>
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <div className="w-full text-left px-1">
                      <span className="text-xs font-comfortaa font-extrabold text-[#3B1F2D]">
                        {language === 'id' ? 'Masuk untuk Main PvP' : 'Sign in to Play PvP'}
                      </span>
                    </div>

                    {onLoginWithGoogle && (
                      <button
                        type="button"
                        data-google-login-btn
                        onClick={onLoginWithGoogle}
                        disabled={isGoogleAuthenticating}
                        className="candy-hover w-full py-2.5 px-3.5 rounded-full bg-white hover:bg-[#FFF5F8] border border-[#FBCFE0] text-[#241022] font-comfortaa font-extrabold text-xs sm:text-[13px] shadow-xs flex items-center justify-between gap-2 cursor-pointer disabled:opacity-70"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <GoogleGIcon className="w-4 h-4 flex-shrink-0" />
                          <span className="whitespace-nowrap">
                            {isGoogleAuthenticating
                              ? language === 'id'
                                ? 'Menyiapkan Wallet...'
                                : 'Creating Wallet...'
                              : language === 'id'
                              ? 'Masuk dengan Google'
                              : 'Sign in with Google'}
                          </span>
                        </span>
                        <span className="text-[10px] font-quicksand font-bold text-[#9D174D] flex-shrink-0 whitespace-nowrap">
                          {language === 'id' ? 'Wallet Otomatis' : 'Auto Wallet'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      data-wallet-login-btn
                      onClick={onConnectWallet}
                      disabled={isConnectingWallet}
                      className="shine-sweep candy-hover w-full py-2.5 sm:py-3 px-5 rounded-full bg-gradient-to-r from-[#FF4F72] to-[#E11D48] text-white font-comfortaa font-extrabold text-xs sm:text-sm shadow-[0_6px_16px_rgba(225,29,72,0.3)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
                    >
                      <Wallet className="w-4 h-4 text-white flex-shrink-0" />
                      <span>
                        {isConnectingWallet
                          ? language === 'id'
                            ? 'Menghubungkan...'
                            : 'Connecting...'
                          : language === 'id'
                          ? 'Hubungkan Wallet (MetaMask)'
                          : 'Connect Wallet (MetaMask)'}
                      </span>
                      <ArrowRight className="w-4 h-4 text-white stroke-[2.5]" />
                    </button>

                    {onOpenQrScanner && (
                      <button
                        type="button"
                        onClick={onOpenQrScanner}
                        className="w-full py-2 px-3 rounded-full bg-[#FFF0F4] hover:bg-pink-100/80 border border-[#FCD2DF] text-[#9D174D] active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer font-comfortaa font-bold text-[11px] tracking-wider select-none"
                      >
                        <Camera className="w-3.5 h-3.5 text-[#E11D48]" />
                        <span>{language === 'id' ? 'SCAN QR ARENA (KAMERA)' : 'SCAN ARENA QR (CAMERA)'}</span>
                      </button>
                    )}
                  </>
                )}
              </div>

              {/* PRIMARY 3D ARCADE BUTTONS (PLAY PVP & PLAY SOLO) */}
              <div className="w-full flex flex-col gap-3">
                <button
                  type="button"
                  onClick={handleStartArena}
                  className="shine-sweep w-full h-16 sm:h-[72px] rounded-[26px] bg-gradient-to-r from-[#FF5577] via-[#FF3B66] to-[#E11D48] text-white border-b-[5px] border-[#A81136] shadow-[0_14px_28px_rgba(225,29,72,0.34),inset_0_1.5px_0_rgba(255,255,255,0.35)] hover:brightness-105 hover:-translate-y-0.5 active:translate-y-1 active:border-b-[2px] transition-all flex items-center justify-between px-4 sm:px-5 cursor-pointer group"
                >
                  <div className="w-11 h-11 rounded-2xl bg-white/22 border border-white/35 shadow-[inset_0_1px_2px_rgba(255,255,255,0.4)] flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                    <Swords className="w-5 h-5 text-white stroke-[2.4]" />
                  </div>
                  <div className="flex-1 text-left px-3.5 leading-tight min-w-0">
                    <span className="block font-comfortaa font-black text-base sm:text-lg tracking-wider uppercase text-white">
                      {language === 'id' ? 'MAIN PVP' : 'PLAY PVP'}
                    </span>
                    <span className="block text-[11px] sm:text-xs font-quicksand font-bold text-white/90 truncate">
                      {language === 'id' ? 'Duel 1v1 & Battleground 32P' : '1v1 Duel & 32P Battleground'}
                    </span>
                  </div>
                  <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center flex-shrink-0 shadow-sm group-hover:translate-x-1 transition-transform">
                    <ArrowRight className="w-5 h-5 text-[#E11D48] stroke-[2.8]" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleStartClassic}
                  className="shine-sweep w-full h-16 sm:h-[68px] rounded-[26px] bg-gradient-to-r from-[#F9A8D4] via-[#F472B6] to-[#DB2777] text-white border-b-[5px] border-[#9D174D] shadow-[0_12px_24px_rgba(219,39,119,0.28),inset_0_1.5px_0_rgba(255,255,255,0.35)] hover:brightness-105 hover:-translate-y-0.5 active:translate-y-1 active:border-b-[2px] transition-all flex items-center justify-between px-4 sm:px-5 cursor-pointer group"
                >
                  <div className="w-11 h-11 rounded-2xl bg-white/24 border border-white/35 shadow-[inset_0_1px_2px_rgba(255,255,255,0.4)] flex items-center justify-center flex-shrink-0 group-hover:rotate-12 transition-transform">
                    <BlossomPetalIcon className="w-5 h-5 text-white" />
                  </div>
                  <div className="flex-1 text-left px-3.5 leading-tight min-w-0">
                    <span className="block font-comfortaa font-black text-base sm:text-lg tracking-wider uppercase text-white">
                      {language === 'id' ? 'MAIN SOLO' : 'PLAY SOLO'}
                    </span>
                    <span className="block text-[11px] sm:text-xs font-quicksand font-bold text-white/90 truncate">
                      {language === 'id' ? 'Latihan papan 8×8 offline' : 'Offline 8×8 board practice'}
                    </span>
                  </div>
                  <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center flex-shrink-0 shadow-sm group-hover:translate-x-1 transition-transform">
                    <ArrowRight className="w-5 h-5 text-[#DB2777] stroke-[2.8]" />
                  </div>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ==================================================================== */}
        {/* 3. INTERACTIVE PLAYGROUND BENTO (Zero Eyebrow Badges, Clean Rhythm)  */}
        {/* ==================================================================== */}
        <section className="relative z-20 w-full max-w-[1140px] mx-auto px-4 sm:px-6 pt-4 pb-12 sm:pt-6 sm:pb-16 space-y-6">
          <div className="text-center max-w-[540px] mx-auto">
            <h2 className="font-fredoka font-bold text-2xl sm:text-4xl text-[#241022] leading-tight">
              {language === 'id' ? 'Coba Papan & Senjata' : 'Try the Board & Weapons'}
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-[#6D4759] mt-1.5">
              {language === 'id'
                ? 'Uji langsung mekanik blok 8×8, tiga senjata sabotase, dan pembagian hadiah.'
                : 'Test the block mechanics, three sabotage weapons, and payout splits right here.'}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div id="landing-mini-blast" className="lg:col-span-7 scroll-mt-24">
              <InteractiveMiniBlast />
            </div>
            <div id="landing-weapons" className="lg:col-span-5 scroll-mt-24">
              <WeaponShowcaseLab />
            </div>
          </div>

          <div id="landing-podium" className="scroll-mt-24">
            <PodiumAndTrustBento onOpenPitchDeck={onOpenPitchDeck} />
          </div>
        </section>

        {/* ==================================================================== */}
        {/* 4. CLEAN FOOTER WITH PREMIUM BUNNY EMBLEM                            */}
        {/* ==================================================================== */}
        <footer className="relative z-20 w-full max-w-[1140px] mx-auto px-4 sm:px-6 pb-8">
          <div className="rounded-[26px] bg-white/88 backdrop-blur-md border border-[#FBCFE0] px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3 text-center sm:text-left">
              <MonadianLogoMark size={34} className="rounded-[10px]" />
              <div>
                <div className="font-fredoka font-bold text-base text-[#241022] leading-none">
                  Monadian
                </div>
                <div className="text-[11px] font-semibold text-[#6D4759] mt-1">
                  {language === 'id'
                    ? 'Puzzle Battle Royale di Monad Testnet (Chain 10143)'
                    : 'Puzzle Battle Royale on Monad Testnet (Chain 10143)'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => scrollToSection('play')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#241022] hover:bg-[#3A1836] text-white text-xs font-comfortaa font-bold cursor-pointer active:scale-95 transition-all flex-shrink-0"
            >
              <ArrowUp className="w-3.5 h-3.5 text-pink-200" />
              <span>{language === 'id' ? 'Kembali ke Atas' : 'Back to Top'}</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
