import React, { useRef, useState } from 'react';
import {
  Play,
  ArrowRight,
  LogOut,
  Copy,
  Check,
  Camera,
  Droplets,
  KeyRound,
  Wallet,
  Sparkles,
  Zap,
  ShieldCheck,
  Trophy,
  Flame,
  Snowflake,
  Skull,
  Target,
  Presentation,
  ArrowUp,
} from 'lucide-react';
import { useLanguage } from '../locales/LanguageContext';
import { LanguageToggle } from './LanguageToggle';
import { sounds } from '../engine/audio';
import type { WalletAuthMethod } from '../engine/sessionKey';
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
  'Siap kirim Frost Lock ke lawan? ❄️',
  '0.3 detik udah final di Monad! ⚡',
  'Hati-hati kutukan Toxic 3×3! ☠️',
  'Klik blok melayang buat bonus! ✨',
  'Zero popup, gaspol kombo terus! 🚀',
  'Podium 65% / 20% / 10% menanti! 🏆',
];

const BUNNY_QUIPS_EN = [
  'Ready to drop a Frost Lock? ❄️',
  '0.3s finality on Monad! ⚡',
  'Watch out for the Toxic 3×3 curse! ☠️',
  'Tap floating blocks for sparkle pop! ✨',
  'Zero popups, non-stop combos! 🚀',
  'Podium 65% / 20% / 10% awaits! 🏆',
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
    gradient: 'bg-gradient-to-br from-[#FDE047] via-[#F59E0B] to-[#D97706] shadow-[0_4px_0_#92400E,0_10px_20px_rgba(245,158,11,0.35)]',
    posClass: 'top-4 left-2 sm:left-6',
    animClass: 'animate-orbit-a',
  },
  {
    id: 'cyan-bar',
    layout: [[1, 1, 1]],
    gradient: 'bg-gradient-to-br from-[#7DD3FC] via-[#38BDF8] to-[#0284C7] shadow-[0_4px_0_#0369A1,0_10px_20px_rgba(56,189,248,0.35)]',
    posClass: 'top-8 right-1 sm:right-5',
    animClass: 'animate-orbit-b',
  },
  {
    id: 'coral-l',
    layout: [
      [1, 0],
      [1, 1],
    ],
    gradient: 'bg-gradient-to-br from-[#FF758F] via-[#FF4D6D] to-[#D81B60] shadow-[0_4px_0_#9F1239,0_10px_20px_rgba(255,77,109,0.35)]',
    posClass: 'bottom-12 left-1 sm:left-4',
    animClass: 'animate-orbit-c',
  },
  {
    id: 'mint-t',
    layout: [
      [1, 1, 1],
      [0, 1, 0],
    ],
    gradient: 'bg-gradient-to-br from-[#5EEAD4] via-[#2DD4BF] to-[#0D9488] shadow-[0_4px_0_#115E59,0_10px_20px_rgba(45,212,191,0.35)]',
    posClass: 'bottom-10 right-2 sm:right-6',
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
  guestRoomInfo,
  userAddress,
  authMethod,
  googleEmail,
  isPrivyConfigured,
  isGoogleAuthenticating,
  onLoginWithGoogle,
  onExportGoogleWallet,
  isConnectingWallet,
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
    const x = `${Math.round(e.clientX - rect.left)}px`;
    const y = `${Math.round(e.clientY - rect.top)}px`;
    el.style.setProperty('--mx', x);
    el.style.setProperty('--my', y);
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
        ? 'Dompet siap! Ayo buka Arena PvP! ⚡'
        : 'Wallet ready! Let’s launch a PvP Arena! ⚡'
      : language === 'id'
      ? 'Tap aku atau langsung main! 🐰'
      : 'Boop me or jump right in! 🐰';

  const marqueeItems = [
    { icon: <Zap className="w-3.5 h-3.5 text-amber-300" />, text: '0.3s MONAD FINALITY' },
    { icon: <Target className="w-3.5 h-3.5 text-sky-300" />, text: 'GLITCH STONE • 30 MANA' },
    { icon: <Skull className="w-3.5 h-3.5 text-fuchsia-300" />, text: 'TOXIC HAND • 3×3 CURSE' },
    { icon: <Snowflake className="w-3.5 h-3.5 text-cyan-200" />, text: 'FROST LOCK • 3-TILE FREEZE' },
    { icon: <Trophy className="w-3.5 h-3.5 text-amber-300" />, text: 'PODIUM 65% / 20% / 10%' },
    { icon: <Flame className="w-3.5 h-3.5 text-rose-400" />, text: 'UP TO 32P BATTLEGROUND' },
    { icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />, text: 'SOURCIFY EXACT MATCH V2' },
  ];

  return (
    <div
      ref={scrollContainerRef}
      onMouseMove={handlePointerMove}
      className="w-full h-[100dvh] overflow-y-auto overflow-x-hidden touch-pan-y select-none font-quicksand bg-gradient-to-b from-[#FFF6F8] via-[#FFEBF1] to-[#FFF5EE] text-[#241022] relative scroll-smooth"
    >
      {/* Living MotionSites-Inspired Architectural Tile Grid + Mouse Spotlight */}
      <div ref={heroStageRef} className="relative w-full min-h-full overflow-x-hidden">
        <div className="fixed inset-0 motion-tile-grid opacity-90 pointer-events-none" aria-hidden="true" />
        <div className="fixed inset-0 motion-spotlight pointer-events-none" aria-hidden="true" />

        {/* Ambient Cotton-Candy Radial Glows */}
        <div
          className="absolute -top-24 -left-24 w-[420px] h-[420px] rounded-full bg-pink-300/35 blur-[120px] pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute top-[28%] -right-24 w-[440px] h-[440px] rounded-full bg-amber-200/35 blur-[130px] pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute bottom-16 left-[12%] w-[420px] h-[420px] rounded-full bg-fuchsia-200/25 blur-[130px] pointer-events-none"
          aria-hidden="true"
        />

        {/* ==================================================================== */}
        {/* 1. STICKY FLOATING KINETIC TOP BAR (MotionSites Craft x Sakura Clay) */}
        {/* ==================================================================== */}
        <header className="sticky top-0 z-40 w-full px-3 sm:px-6 pt-2.5 sm:pt-3.5 pb-1.5">
          <div className="max-w-[1180px] mx-auto px-3 sm:px-4 py-2 rounded-full bg-white/82 backdrop-blur-xl border-2 border-[#FFD8E3] shadow-[0_10px_30px_rgba(255,115,155,0.16)] flex items-center justify-between gap-2">
            {/* Brand Title + Pulsing Monad Speed Chip */}
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => scrollToSection('play')}
                className="flex items-center gap-2 cursor-pointer group"
              >
                <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#FF5E7C] via-[#FF3B6B] to-[#D81B60] text-white flex items-center justify-center shadow-[0_3px_10px_rgba(255,59,107,0.38)] group-hover:scale-105 transition-transform flex-shrink-0">
                  <Sparkles className="w-4 h-4" />
                </span>
                <h1 className="font-fredoka font-bold text-xl sm:text-2xl text-[#241022] tracking-tight leading-none select-none">
                  Monadian
                </h1>
              </button>

              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-comfortaa font-extrabold text-emerald-700 whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Monad • 0.3s</span>
              </span>
            </div>

            {/* Center Segmented Section Switcher (Desktop md+, MotionSites nod) */}
            <nav
              className="hidden md:inline-flex items-center p-1 rounded-full bg-[#FFF2F6] border border-[#FCD2DF]"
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
                  className={`px-3.5 py-1 rounded-full text-xs font-comfortaa font-bold transition-all cursor-pointer whitespace-nowrap ${
                    activeNav === tab.id
                      ? 'bg-[#241022] text-white shadow-xs'
                      : 'text-[#6D4759] hover:text-[#241022]'
                  }`}
                >
                  {language === 'id' ? tab.idLabel : tab.enLabel}
                </button>
              ))}
            </nav>

            {/* Right Controls: LanguageToggle, Pitch Deck, Camera QR, Guide (?) */}
            <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
              <LanguageToggle />

              {onOpenPitchDeck && (
                <button
                  type="button"
                  onClick={() => {
                    sounds.playPickup();
                    onOpenPitchDeck();
                  }}
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 h-8 rounded-full bg-[#241022] hover:bg-[#3A1836] text-white text-[11px] font-comfortaa font-bold active:scale-95 transition-all cursor-pointer shadow-xs"
                  title={language === 'id' ? 'Buka Pitch Deck' : 'Open Pitch Deck'}
                >
                  <Presentation className="w-3.5 h-3.5 text-pink-300" />
                  <span className="hidden lg:inline">Deck</span>
                </button>
              )}

              {onOpenQrScanner && (
                <button
                  type="button"
                  onClick={onOpenQrScanner}
                  className="w-8 h-8 rounded-full bg-white border border-[#FBCFE8] flex items-center justify-center text-[#FF3366] hover:bg-pink-50 active:scale-95 transition-all cursor-pointer shadow-2xs"
                  title={language === 'id' ? 'Scan QR Arena (Kamera)' : 'Scan Arena QR (Camera)'}
                  aria-label={language === 'id' ? 'Scan QR Arena (Kamera)' : 'Scan Arena QR (Camera)'}
                >
                  <Camera className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={onOpenGuide}
                className="w-8 h-8 rounded-full bg-white border border-[#FBCFE8] flex items-center justify-center text-[#7A5463] hover:text-[#FF3366] hover:bg-pink-50 active:scale-95 transition-all cursor-pointer font-comfortaa font-bold text-sm shadow-2xs"
                title={language === 'id' ? 'Panduan Singkat' : 'Quick Guide'}
                aria-label={language === 'id' ? 'Panduan Singkat' : 'Quick Guide'}
              >
                ?
              </button>
            </div>
          </div>
        </header>

        {/* ==================================================================== */}
        {/* 2. FULL-STAGE KINETIC HERO (Above-the-Fold Playful Stage + Hub)      */}
        {/* ==================================================================== */}
        <section
          id="landing-play"
          className="relative z-20 w-full max-w-[1180px] mx-auto px-4 sm:px-6 pt-2 pb-6 sm:pt-5 sm:pb-10"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-center">
            {/* ---------------- LEFT COLUMN (7 cols): KINETIC PLAYFUL STAGE ---------------- */}
            <div className="lg:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left order-1">
              {/* MotionSites-Style Animated Gradient-Border Badge */}
              <div className="motion-gradient-pill inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/90 shadow-xs mb-2.5 sm:mb-3.5">
                <Zap className="w-3.5 h-3.5 text-[#FF3B6B] fill-[#FF3B6B]" />
                <span className="text-[10px] sm:text-[11px] font-comfortaa font-extrabold uppercase tracking-wider text-[#241022]">
                  {language === 'id'
                    ? '100% ON-CHAIN • MONAD PARALLEL PUZZLE ROYALE'
                    : '100% ON-CHAIN • MONAD PARALLEL PUZZLE ROYALE'}
                </span>
              </div>

              {/* Giant Kinetic Playful Headline */}
              <h2 className="font-fredoka font-bold text-[34px] sm:text-[48px] xl:text-[58px] leading-[1.02] tracking-[-0.025em] text-[#241022]">
                {language === 'id' ? (
                  <>
                    <span>SUSUN BLOK. </span>
                    <span className="italic font-semibold text-[#C9184A]">SABOTASE</span>{' '}
                    <span className="kinetic-gradient-text inline-block">MENANG MON!</span>
                  </>
                ) : (
                  <>
                    <span>BLAST BLOCKS. </span>
                    <span className="italic font-semibold text-[#C9184A]">SABOTAGE</span>{' '}
                    <span className="kinetic-gradient-text inline-block">WIN MON!</span>
                  </>
                )}
              </h2>

              <p className="mt-2 sm:mt-3 text-xs sm:text-sm md:text-base font-semibold text-[#5E3A4B] max-w-[520px] leading-relaxed">
                {language === 'id'
                  ? 'Duel 1v1 VS sampai Battleground 32 pemain real-time di Monad. Tembak Glitch, Toxic 3×3 & Frost Lock tanpa popup wallet.'
                  : 'Real-time 1v1 VS up to 32-player Battleground on Monad. Fire Glitch, Toxic 3×3 & Frost Lock with zero wallet popups.'}
              </p>

              {/* Interactive 3D Bunny Playground + Clickable Orbiting Candy Blocks */}
              <div className="relative w-full max-w-[460px] lg:max-w-[520px] mt-3 sm:mt-4 flex flex-col items-center justify-center">
                {/* Interactive Cute Speech Bubble with Pointer Tail */}
                <div
                  key={activeQuip}
                  className="animate-speech-pop relative z-30 mb-3.5 px-4 py-1.5 rounded-full bg-white/95 border-2 border-[#FFD4E2] shadow-[0_8px_20px_rgba(255,100,140,0.18)] text-[11px] sm:text-xs font-comfortaa font-extrabold text-[#241022] inline-flex items-center gap-1.5"
                >
                  <span>{activeQuip}</span>
                  {pokeCount >= 3 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9px] font-black">
                      +{pokeCount * 10}
                    </span>
                  )}
                  <span
                    className="w-2.5 h-2.5 bg-white border-r-2 border-b-2 border-[#FFD4E2] rotate-45 absolute -bottom-[6px] left-1/2 -translate-x-1/2"
                    aria-hidden="true"
                  />
                </div>

                {/* Bunny Pedestal Stage with 4 Clickable Floating Candy Polyominoes */}
                <div className="relative w-full h-[225px] sm:h-[268px] flex items-center justify-center">
                  {/* Soft Glowing Stage Disc */}
                  <div
                    className="absolute bottom-2 w-[230px] sm:w-[270px] h-10 rounded-full bg-gradient-to-r from-pink-300/45 via-amber-200/45 to-fuchsia-300/45 blur-md pointer-events-none"
                    aria-hidden="true"
                  />

                  {/* 4 Clickable Floating 3D Glossy Candy Polyominoes (stable hit-target, animated inner sprite) */}
                  {ORBITING_BLOCKS.map((blk) => {
                    const justPopped = poppedBlock?.id === blk.id;
                    return (
                      <button
                        key={blk.id}
                        type="button"
                        onClick={() => handlePopFloatingBlock(blk.id)}
                        title={language === 'id' ? 'Klik blok permen!' : 'Pop candy block!'}
                        aria-label={`Pop ${blk.id}`}
                        className={`absolute ${blk.posClass} z-20 p-1 bg-transparent cursor-pointer focus:outline-none group`}
                      >
                        <span
                          className={`block ${blk.animClass} p-2 rounded-2xl bg-white/80 backdrop-blur-sm border border-[#FFD8E3] shadow-[0_10px_24px_rgba(255,100,140,0.18)] group-hover:scale-110 group-active:scale-90 transition-transform`}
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
                            className="absolute -top-3 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full bg-[#FF4366] text-white font-comfortaa font-black text-[9px] whitespace-nowrap pointer-events-none animate-pop-score"
                          >
                            +25 ✨
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {/* Clickable Interactive 3D Bunny Mascot (stable button hit-target, animated inner visual) */}
                  <button
                    type="button"
                    data-poke-bunny-btn
                    onClick={handlePokeBunny}
                    aria-label={language === 'id' ? 'Sentuh Maskot Monadian' : 'Boop Monadian Mascot'}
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
                          alt="Monadian Happy Mascot"
                          className="w-[175px] sm:w-[215px] max-w-full h-auto object-contain drop-shadow-[0_18px_32px_rgba(255,80,130,0.28)] group-hover:scale-105 transition-transform select-none pointer-events-none"
                          style={{ aspectRatio: '1040 / 1620' }}
                        />
                      ) : (
                        <img
                          src="/assets/homepage/bunny_disconnected.png"
                          alt="Monadian Shy Mascot"
                          className="w-[155px] sm:w-[190px] max-w-full h-auto object-contain drop-shadow-[0_18px_32px_rgba(255,80,130,0.28)] group-hover:scale-105 transition-transform select-none pointer-events-none"
                          style={{ aspectRatio: '972 / 1852' }}
                        />
                      )}
                    </span>
                  </button>
                </div>

                {/* Desktop Quick Feature Pills beneath Bunny */}
                <div className="hidden lg:flex flex-wrap items-center gap-2 mt-2">
                  {[
                    { icon: <Zap className="w-3.5 h-3.5 text-amber-500" />, label: '0.3s Block' },
                    { icon: <Flame className="w-3.5 h-3.5 text-rose-500" />, label: '2–32P Battleground' },
                    { icon: <Trophy className="w-3.5 h-3.5 text-amber-600" />, label: '95% Payout' },
                    { icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />, label: 'Sourcify v2' },
                  ].map((chip) => (
                    <span
                      key={chip.label}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 border border-[#FFD4E2] text-[11px] font-comfortaa font-extrabold text-[#3B1F2D] shadow-2xs"
                    >
                      {chip.icon}
                      <span>{chip.label}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* ---------------- RIGHT COLUMN (5 cols): TACTILE ARCADE ACTION HUB ---------------- */}
            <div className="lg:col-span-5 w-full max-w-[410px] mx-auto flex flex-col items-center gap-2.5 order-2">
              {/* Floating Best Score Trophy Pill */}
              <div className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-white/95 border-2 border-[#FFD4E2] shadow-[0_4px_14px_rgba(255,100,130,0.16)]">
                <Trophy className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                <span className="text-[11px] font-comfortaa font-extrabold tracking-wider text-[#FF4D6D] uppercase">
                  BEST
                </span>
                <span className="text-sm font-comfortaa font-black text-[#D81B60] ml-0.5">
                  14,850
                </span>
              </div>

              {/* Welcome Low-Balance Monad Testnet Faucet Banner */}
              {userAddress && isFaucetEligible && onClaimFaucet && (
                <div
                  data-faucet-banner
                  className="w-full p-2.5 rounded-2xl bg-gradient-to-r from-sky-100 via-indigo-50 to-sky-100 border-2 border-sky-300 shadow-sm text-left flex items-center justify-between gap-2"
                >
                  <div className="leading-tight min-w-0">
                    <span className="text-[10px] font-comfortaa font-extrabold text-indigo-800 block truncate">
                      🎁 {language === 'id' ? 'Baru di Monad Testnet?' : 'New to Monad Testnet?'}
                    </span>
                    <span className="text-[11px] font-comfortaa font-bold text-[#241022] block truncate">
                      {language === 'id' ? 'Klaim 1.0 MON gratis buat main PvP!' : 'Claim 1.0 free MON to play PvP!'}
                    </span>
                  </div>
                  <button
                    type="button"
                    data-claim-faucet-btn
                    onClick={onClaimFaucet}
                    disabled={isClaimingFaucet}
                    className="py-1.5 px-3 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#6366F1] text-white text-[10px] font-comfortaa font-extrabold shadow-xs active:scale-95 cursor-pointer disabled:opacity-60 flex-shrink-0"
                  >
                    {isClaimingFaucet
                      ? language === 'id'
                        ? 'MENGKLAIM...'
                        : 'CLAIMING...'
                      : language === 'id'
                      ? '⚡ KLAIM 1 MON'
                      : '⚡ CLAIM 1 MON'}
                  </button>
                </div>
              )}

              {/* Vault Claimable Prize / Refund Banner (Pull-Over-Push Recovery) */}
              {userAddress && claimableMon && Number(claimableMon) > 0 && onClaimVaultBalance && (
                <div className="w-full p-2.5 rounded-2xl bg-gradient-to-r from-amber-100 via-yellow-50 to-amber-100 border-2 border-amber-300 shadow-sm text-left flex items-center justify-between gap-2">
                  <div className="leading-tight">
                    <span className="text-[10px] font-comfortaa font-extrabold text-amber-800 block">
                      💰 {language === 'id' ? 'Saldo Siap Klaim di MonadianVault' : 'Claimable Vault Balance'}
                    </span>
                    <span className="text-[11px] font-comfortaa font-black text-[#241022]">
                      +{Number(claimableMon).toFixed(4)} MON
                    </span>
                  </div>
                  <button
                    type="button"
                    data-claim-vault-btn
                    onClick={onClaimVaultBalance}
                    disabled={isClaimingVault}
                    className="py-1.5 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[10px] font-comfortaa font-extrabold shadow-xs active:scale-95 cursor-pointer disabled:opacity-60"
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

              {/* Sponsor Bounty Refund Banner (Cancelled Sponsored Round) */}
              {userAddress && sponsorRefundInfo && Number(sponsorRefundInfo.amountMon) > 0 && onClaimSponsorRefund && (
                <div className="w-full p-2.5 rounded-2xl bg-gradient-to-r from-emerald-100 via-teal-50 to-emerald-100 border-2 border-emerald-300 shadow-sm text-left flex items-center justify-between gap-2">
                  <div className="leading-tight">
                    <span className="text-[10px] font-comfortaa font-extrabold text-emerald-800 block">
                      🎁{' '}
                      {language === 'id'
                        ? `Refund Bounty Sponsor #${sponsorRefundInfo.roundId}`
                        : `Sponsor Bounty Refund #${sponsorRefundInfo.roundId}`}
                    </span>
                    <span className="text-[11px] font-comfortaa font-black text-[#241022]">
                      +{Number(sponsorRefundInfo.amountMon).toFixed(4)} MON
                    </span>
                  </div>
                  <button
                    type="button"
                    data-claim-sponsor-refund-btn
                    onClick={onClaimSponsorRefund}
                    disabled={isClaimingSponsorRefund}
                    className="py-1.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-[10px] font-comfortaa font-extrabold shadow-xs active:scale-95 cursor-pointer disabled:opacity-60"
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

              {/* Leftover Session Key Gas Recovery Banner (FE-M1) */}
              {userAddress && numericSessionBalance > 0.003 && onSweepSessionGas && (
                <div className="w-full p-2.5 rounded-2xl bg-gradient-to-r from-slate-100 via-white to-slate-100 border-2 border-slate-200 shadow-sm text-left flex items-center justify-between gap-2">
                  <div className="leading-tight min-w-0">
                    <span className="text-[10px] font-comfortaa font-extrabold text-slate-700 block truncate">
                      ⚡ {language === 'id' ? 'Sisa Gas Session Key Tersedia' : 'Leftover Session Key Gas'}
                    </span>
                    <span className="text-[11px] font-comfortaa font-black text-[#241022]">
                      {numericSessionBalance.toFixed(4)} MON
                    </span>
                  </div>
                  <button
                    type="button"
                    data-lobby-sweep-gas-btn
                    onClick={onSweepSessionGas}
                    disabled={isSweepingGas}
                    className="py-1.5 px-3 rounded-xl bg-slate-700 hover:bg-slate-800 text-white text-[10px] font-comfortaa font-extrabold shadow-xs active:scale-95 cursor-pointer disabled:opacity-60 flex-shrink-0"
                  >
                    {isSweepingGas
                      ? language === 'id'
                        ? 'MENARIK...'
                        : 'SWEEPING...'
                      : language === 'id'
                      ? '↩ TARIK GAS'
                      : '↩ SWEEP GAS'}
                  </button>
                </div>
              )}

              {/* Guest Invitation Banner (if scanned room QR link) */}
              {guestRoomInfo && (
                <div className="w-full p-2.5 rounded-2xl bg-gradient-to-r from-pink-100 via-rose-50 to-pink-100 border-2 border-[#FF8DA8] shadow-md text-left flex items-center justify-between gap-2">
                  <div className="leading-tight">
                    <span className="text-[10px] font-comfortaa font-extrabold text-[#D81B60] block">
                      🌸{' '}
                      {language === 'id'
                        ? `Undangan Room #${guestRoomInfo.roomCode}`
                        : `Room #${guestRoomInfo.roomCode} Invite`}
                    </span>
                    <span className="text-[10px] font-semibold text-[#574144]">
                      {guestRoomInfo.mode === 'sponsored'
                        ? language === 'id'
                          ? `Masuk Gratis • Pot Sponsor: ${guestRoomInfo.pot} MON`
                          : `Free Entry • Sponsor Pot: ${guestRoomInfo.pot} MON`
                        : language === 'id'
                        ? `Tiket Masuk: ${guestRoomInfo.pot} MON`
                        : `Entry Fee: ${guestRoomInfo.pot} MON`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (onJoinRoom) {
                        onJoinRoom(guestRoomInfo.roomCode);
                      } else {
                        handleStartArena();
                      }
                    }}
                    className="py-1.5 px-3.5 rounded-xl bg-gradient-to-r from-[#FF758F] to-[#FF4D6D] text-white text-[10px] font-comfortaa font-extrabold shadow-xs active:scale-95 cursor-pointer flex-shrink-0"
                  >
                    {language === 'id' ? 'GABUNG' : 'JOIN'}
                  </button>
                </div>
              )}

              {/* CLAYMORPHIC GLOSS WALLET & DUAL-AUTH CARD */}
              <div className="clay-card w-full rounded-[30px] p-4 sm:p-5 flex flex-col items-center gap-2.5">
                {userAddress ? (
                  /* ---------------- STATE A: CONNECTED TO MONAD ---------------- */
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

                    {/* Juicy Pastel Pill with Connected Address */}
                    <div className="w-full py-2.5 px-3.5 rounded-full bg-gradient-to-r from-[#F472B6] via-[#EC4899] to-[#F43F5E] text-white shadow-[0_6px_16px_rgba(236,72,153,0.3)] flex items-center justify-between gap-2">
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
                                ? 'Tersalin!'
                                : 'Copied!'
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
                            onClick={onDisconnectWallet}
                            className="p-1.5 rounded-full bg-white/20 hover:bg-rose-600 text-white transition-all cursor-pointer"
                            title={language === 'id' ? 'Putuskan Akun' : 'Disconnect'}
                          >
                            <LogOut className="w-3.5 h-3.5 text-white" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Utility Row: Testnet Faucet + Google Wallet Backup Key */}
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

                    {/* Scan QR Camera Button */}
                    {onOpenQrScanner && (
                      <button
                        type="button"
                        onClick={onOpenQrScanner}
                        className="w-full py-2 px-3.5 rounded-full bg-[#FFF0F4] hover:bg-pink-100/80 border border-[#FCD2DF] text-[#A12D4C] shadow-2xs active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer font-comfortaa font-bold text-xs tracking-wider select-none"
                      >
                        <Camera className="w-3.5 h-3.5 text-[#FF3366]" />
                        <span>{language === 'id' ? 'SCAN QR ARENA (KAMERA)' : 'SCAN ARENA QR (CAMERA)'}</span>
                      </button>
                    )}
                  </>
                ) : (
                  /* ---------------- STATE B: DUAL-AUTH ONBOARDING -------------- */
                  <>
                    <div className="w-full flex items-center justify-between px-1">
                      <span className="text-xs font-comfortaa font-extrabold text-[#3B1F2D]">
                        {language === 'id' ? 'Masuk untuk Main PvP Monad' : 'Sign in to Play Monad PvP'}
                      </span>
                      <span className="text-[10px] font-comfortaa font-bold text-[#D81B60] bg-pink-50 px-2 py-0.5 rounded-full border border-pink-200">
                        {language === 'id' ? 'Gratis 1 MON' : 'Free 1 MON'}
                      </span>
                    </div>

                    {/* Primary Beginner Option: Login with Google (Auto Embedded Wallet) */}
                    {onLoginWithGoogle && (
                      <button
                        type="button"
                        data-google-login-btn
                        onClick={onLoginWithGoogle}
                        disabled={isGoogleAuthenticating}
                        className="candy-hover w-full py-2.5 px-3.5 rounded-full bg-white hover:bg-[#FFF5F8] border-2 border-[#FBCFE8] text-[#241022] font-comfortaa font-extrabold text-xs sm:text-[13px] shadow-[0_6px_16px_rgba(255,140,175,0.2)] flex items-center justify-between gap-1.5 cursor-pointer disabled:opacity-70"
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
                        <span className="text-[9px] font-quicksand font-extrabold px-2 py-0.5 rounded-full bg-pink-100 text-[#D11648] flex-shrink-0 whitespace-nowrap">
                          {language === 'id' ? 'Wallet Otomatis' : 'Auto Wallet'}
                        </span>
                      </button>
                    )}

                    {/* Classic Web3 Wallet Button (MetaMask / Rabby) */}
                    <button
                      type="button"
                      data-wallet-login-btn
                      onClick={onConnectWallet}
                      disabled={isConnectingWallet}
                      className="shine-sweep candy-hover w-full py-2.5 sm:py-3 px-5 rounded-full bg-gradient-to-r from-[#FF5170] via-[#FF3B62] to-[#FF2D55] text-white font-comfortaa font-extrabold text-xs sm:text-sm shadow-[0_6px_18px_rgba(255,61,98,0.36)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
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

                    {/* Scan QR Arena Camera Button (Direct Join) */}
                    {onOpenQrScanner && (
                      <button
                        type="button"
                        onClick={onOpenQrScanner}
                        className="w-full py-2 px-3 rounded-full bg-[#FFF0F4] hover:bg-pink-100/80 border border-[#FCD2DF] text-[#A12D4C] shadow-2xs active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer font-comfortaa font-bold text-[11px] tracking-wider select-none"
                      >
                        <Camera className="w-3.5 h-3.5 text-[#FF3366]" />
                        <span>{language === 'id' ? 'SCAN QR ARENA (KAMERA)' : 'SCAN ARENA QR (CAMERA)'}</span>
                      </button>
                    )}
                  </>
                )}
              </div>

              {/* PRIMARY 3D JUICY GLOSSY ACTION BUTTONS (PLAY PVP & PLAY SOLO) */}
              <div className="w-full flex flex-col gap-3 mt-1">
                {/* BUTTON 1: PLAY PVP */}
                <button
                  type="button"
                  onClick={handleStartArena}
                  className="shine-sweep w-full h-16 sm:h-[72px] rounded-[26px] bg-gradient-to-r from-[#FF5E7C] via-[#FF3B66] to-[#E11D48] text-white border-b-[6px] border-[#B9123B] shadow-[0_14px_30px_rgba(255,59,102,0.38)] hover:brightness-105 hover:-translate-y-0.5 active:translate-y-1 active:border-b-[2px] transition-all flex items-center justify-between px-4 sm:px-5 cursor-pointer group"
                >
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/20 border border-white/35 flex items-center justify-center flex-shrink-0 shadow-inner">
                    <Play className="w-5 h-5 text-white fill-white ml-0.5" />
                  </div>
                  <div className="flex-1 text-left px-3 sm:px-4 leading-tight min-w-0">
                    <span className="block font-comfortaa font-black text-base sm:text-lg tracking-wider uppercase text-white drop-shadow-xs">
                      {language === 'id' ? 'MAIN PVP' : 'PLAY PVP'}
                    </span>
                    <span className="block text-[11px] sm:text-xs font-quicksand font-bold text-white/90 truncate">
                      {language === 'id' ? '1v1 VS & Battleground • 0-Popup' : '1v1 VS & Battleground • 0-Popup'}
                    </span>
                  </div>
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white flex items-center justify-center flex-shrink-0 shadow-md group-hover:translate-x-1 transition-transform">
                    <ArrowRight className="w-5 h-5 text-[#FF3B66] stroke-[2.8]" />
                  </div>
                </button>

                {/* BUTTON 2: PLAY SOLO */}
                <button
                  type="button"
                  onClick={handleStartClassic}
                  className="shine-sweep w-full h-16 sm:h-[70px] rounded-[26px] bg-gradient-to-r from-[#F9A8D4] via-[#F472B6] to-[#EC4899] text-white border-b-[6px] border-[#BE185D] shadow-[0_12px_28px_rgba(236,72,153,0.32)] hover:brightness-105 hover:-translate-y-0.5 active:translate-y-1 active:border-b-[2px] transition-all flex items-center justify-between px-4 sm:px-5 cursor-pointer group"
                >
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/25 border border-white/35 flex items-center justify-center flex-shrink-0 shadow-inner">
                    <Play className="w-5 h-5 text-white fill-white ml-0.5" />
                  </div>
                  <div className="flex-1 text-left px-3 sm:px-4 leading-tight min-w-0">
                    <span className="block font-comfortaa font-black text-base sm:text-lg tracking-wider uppercase text-white drop-shadow-xs">
                      {language === 'id' ? 'MAIN SOLO' : 'PLAY SOLO'}
                    </span>
                    <span className="block text-[11px] sm:text-xs font-quicksand font-bold text-white/90 truncate">
                      {language === 'id' ? 'Latihan Offline • 120 FPS' : 'Offline Training • 120 FPS'}
                    </span>
                  </div>
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white flex items-center justify-center flex-shrink-0 shadow-md group-hover:translate-x-1 transition-transform">
                    <ArrowRight className="w-5 h-5 text-[#EC4899] stroke-[2.8]" />
                  </div>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ==================================================================== */}
        {/* 3. KINETIC INFINITE ARCADE TICKER RIBBON                             */}
        {/* ==================================================================== */}
        <div
          className="relative z-20 w-full py-3 bg-[#241022] border-y-2 border-[#FF7597]/40 overflow-hidden shadow-[0_10px_28px_rgba(36,16,34,0.16)]"
          aria-hidden="true"
        >
          <div className="flex w-max animate-marquee">
            {[0, 1].map((dup) => (
              <div key={dup} className="flex items-center gap-6 px-3">
                {marqueeItems.map((item, idx) => (
                  <span
                    key={`${dup}-${idx}`}
                    className="inline-flex items-center gap-2 text-xs font-comfortaa font-extrabold uppercase tracking-wider text-pink-100 whitespace-nowrap"
                  >
                    {item.icon}
                    <span>{item.text}</span>
                    <span className="text-pink-400/50 ml-3">•</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* ==================================================================== */}
        {/* 4. INTERACTIVE BENTO PLAYGROUND (Playable Mini-Blast + Weapons + Podium) */}
        {/* ==================================================================== */}
        <section className="relative z-20 w-full max-w-[1180px] mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-5">
          {/* Section Title */}
          <div className="text-center max-w-[640px] mx-auto mb-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 border border-[#FBCFE8] text-[10px] font-comfortaa font-extrabold uppercase tracking-wider text-[#D81B60] shadow-2xs">
              <Sparkles className="w-3 h-3" />
              <span>{language === 'id' ? 'PLAYGROUND INTERAKTIF' : 'INTERACTIVE PLAYGROUND'}</span>
            </span>
            <h3 className="font-fredoka font-bold text-2xl sm:text-4xl text-[#241022] mt-2 leading-tight">
              {language === 'id' ? (
                <>
                  Rasakan Sensasi Arcade <span className="whitespace-nowrap">On-Chain</span>
                </>
              ) : (
                <>
                  Feel the <span className="whitespace-nowrap">On-Chain</span> Arcade Rush
                </>
              )}
            </h3>
          </div>

          {/* Row 1: Playable 4x4 Mini-Blast (7 cols) + Interactive 3-Weapon Lab (5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div id="landing-mini-blast" className="lg:col-span-7 scroll-mt-20">
              <InteractiveMiniBlast />
            </div>
            <div id="landing-weapons" className="lg:col-span-5 scroll-mt-20">
              <WeaponShowcaseLab />
            </div>
          </div>

          {/* Row 2: Battleground & Podium Visualizer + 3-Step Verified Trust Strip */}
          <div id="landing-podium" className="scroll-mt-20">
            <PodiumAndTrustBento onOpenPitchDeck={onOpenPitchDeck} />
          </div>
        </section>

        {/* ==================================================================== */}
        {/* 5. PLAYFUL FOOTER                                                    */}
        {/* ==================================================================== */}
        <footer className="relative z-20 w-full max-w-[1180px] mx-auto px-4 sm:px-6 pb-8 pt-2">
          <div className="rounded-[28px] bg-white/85 backdrop-blur-md border-2 border-[#FFD8E3] px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5 text-center sm:text-left">
              <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#FF5E7C] to-[#E11D48] text-white flex items-center justify-center flex-shrink-0">
                <Sparkles className="w-4 h-4" />
              </span>
              <div>
                <div className="font-fredoka font-bold text-base text-[#241022] leading-none">
                  Monadian — Monad Puzzle Royale
                </div>
                <div className="text-[11px] font-semibold text-[#7A5463] mt-0.5">
                  {language === 'id'
                    ? '100% On-Chain Bitwise Arena • Terverifikasi Sourcify Exact Match di Monad Testnet (10143)'
                    : '100% On-Chain Bitwise Arena • Verified Sourcify Exact Match on Monad Testnet (10143)'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => scrollToSection('play')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#241022] hover:bg-[#3A1836] text-white text-xs font-comfortaa font-extrabold cursor-pointer active:scale-95 transition-all shadow-xs flex-shrink-0"
            >
              <ArrowUp className="w-3.5 h-3.5 text-pink-300" />
              <span>{language === 'id' ? 'Kembali ke Atas & Main' : 'Back to Top & Play'}</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
