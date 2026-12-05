import React from 'react';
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
} from 'lucide-react';
import { useLanguage } from '../locales/LanguageContext';
import { LanguageToggle } from './LanguageToggle';
import { sounds } from '../engine/audio';
import type { WalletAuthMethod } from '../engine/sessionKey';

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

export const LobbyLandingView: React.FC<LobbyLandingViewProps> = ({
  onEnterArena,
  onOpenCreateArena,
  onOpenGuide,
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
  const [copied, setCopied] = React.useState<boolean>(false);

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

  // Truncate address for clean pill display (e.g. 0x8C2Bc47a...2510c69c6)
  const formatAddress = (addr: string) => {
    if (addr.length <= 22) return addr;
    return `${addr.slice(0, 10)}...${addr.slice(-8)}`;
  };

  return (
    <div className="w-full h-full min-h-0 flex flex-col justify-between items-center text-center select-none font-quicksand bg-gradient-to-b from-[#FFF5F6] via-[#FFEBF0] to-[#FFF0F4] text-[#2F121A] relative px-4 pt-3 pb-4 sm:px-6 sm:pt-5 sm:pb-6 overflow-x-hidden overflow-y-auto">
      {/* Soft Ambient Blossom Glows */}
      <div className="absolute -top-16 -left-16 w-56 h-56 rounded-full bg-pink-300/30 blur-3xl pointer-events-none" />
      <div className="absolute top-1/2 -right-16 w-60 h-60 rounded-full bg-rose-200/40 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-12 left-1/4 w-56 h-56 rounded-full bg-pink-200/40 blur-3xl pointer-events-none" />

      {/* ==================================================================== */}
      {/* 1. TOP BAR (Monadian Brand, Language Toggle, Help Button)            */}
      {/* ==================================================================== */}
      <header className="w-full max-w-[360px] sm:max-w-[380px] flex items-center justify-between flex-shrink-0 z-20 pt-1 pb-1">
        {/* Brand Title: Monadian */}
        <h1 className="font-fredoka font-bold text-2xl sm:text-[28px] text-[#241022] tracking-tight leading-none select-none">
          Monadian
        </h1>

        {/* Right Controls: Language Toggle + Help (?) Button */}
        <div className="flex items-center gap-2">
          <LanguageToggle />

          {/* Camera QR Scanner Button */}
          {onOpenQrScanner && (
            <button
              type="button"
              onClick={onOpenQrScanner}
              className="w-8 h-8 rounded-full bg-white/80 border border-[#FBCFE8] flex items-center justify-center text-[#FF3366] hover:bg-white active:scale-95 transition-all cursor-pointer shadow-2xs"
              title={language === 'id' ? 'Scan QR Arena (Kamera)' : 'Scan Arena QR (Camera)'}
            >
              <Camera className="w-4 h-4" />
            </button>
          )}

          {/* Guide Help Button (?) */}
          <button
            type="button"
            onClick={onOpenGuide}
            className="w-8 h-8 rounded-full bg-white/80 border border-[#FBCFE8] flex items-center justify-center text-[#846875] hover:text-[#FF4D6D] hover:bg-white active:scale-95 transition-all cursor-pointer font-comfortaa font-bold text-sm shadow-2xs"
            title={language === 'id' ? 'Panduan Singkat' : 'Quick Guide'}
          >
            ?
          </button>
        </div>
      </header>

      {/* Welcome Low-Balance Monad Testnet Faucet Banner */}
      {userAddress && isFaucetEligible && onClaimFaucet && (
        <div
          data-faucet-banner
          className="w-full max-w-[360px] sm:max-w-[380px] flex-shrink-0 p-2.5 my-1 rounded-2xl bg-gradient-to-r from-sky-100 via-indigo-50 to-sky-100 border-2 border-sky-300 shadow-sm text-left flex items-center justify-between gap-2 z-20"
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
              ? (language === 'id' ? 'MENGKLAIM...' : 'CLAIMING...')
              : (language === 'id' ? '⚡ KLAIM 1 MON' : '⚡ CLAIM 1 MON')}
          </button>
        </div>
      )}

      {/* Vault Claimable Prize / Refund Banner (Pull-Over-Push Recovery) */}
      {userAddress && claimableMon && Number(claimableMon) > 0 && onClaimVaultBalance && (
        <div className="w-full max-w-[360px] sm:max-w-[380px] flex-shrink-0 p-2.5 my-1 rounded-2xl bg-gradient-to-r from-amber-100 via-yellow-50 to-amber-100 border-2 border-amber-300 shadow-sm text-left flex items-center justify-between gap-2 z-20">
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
              ? (language === 'id' ? 'MENGKLAIM...' : 'CLAIMING...')
              : (language === 'id' ? 'KLAIM MON' : 'CLAIM MON')}
          </button>
        </div>
      )}

      {/* Sponsor Bounty Refund Banner (Cancelled Sponsored Round) */}
      {userAddress && sponsorRefundInfo && Number(sponsorRefundInfo.amountMon) > 0 && onClaimSponsorRefund && (
        <div className="w-full max-w-[360px] sm:max-w-[380px] flex-shrink-0 p-2.5 my-1 rounded-2xl bg-gradient-to-r from-emerald-100 via-teal-50 to-emerald-100 border-2 border-emerald-300 shadow-sm text-left flex items-center justify-between gap-2 z-20">
          <div className="leading-tight">
            <span className="text-[10px] font-comfortaa font-extrabold text-emerald-800 block">
              🎁 {language === 'id'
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
              ? (language === 'id' ? 'MENGKLAIM...' : 'CLAIMING...')
              : (language === 'id' ? 'TARIK BOUNTY' : 'CLAIM BOUNTY')}
          </button>
        </div>
      )}

      {/* Leftover Session Key Gas Recovery Banner (FE-M1) */}
      {userAddress && numericSessionBalance > 0.003 && onSweepSessionGas && (
        <div className="w-full max-w-[360px] sm:max-w-[380px] flex-shrink-0 p-2.5 my-1 rounded-2xl bg-gradient-to-r from-slate-100 via-white to-slate-100 border-2 border-slate-200 shadow-sm text-left flex items-center justify-between gap-2 z-20">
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
              ? (language === 'id' ? 'MENARIK...' : 'SWEEPING...')
              : (language === 'id' ? '↩ TARIK GAS' : '↩ SWEEP GAS')}
          </button>
        </div>
      )}

      {/* Guest Invitation Banner (if scanned room QR link) */}
      {guestRoomInfo && (
        <div className="w-full max-w-[360px] sm:max-w-[380px] flex-shrink-0 p-2.5 my-1 rounded-2xl bg-gradient-to-r from-pink-100 via-rose-50 to-pink-100 border-2 border-[#FBCFE8] shadow-sm text-left flex items-center justify-between gap-2 z-20 animate-pulse">
          <div className="leading-tight">
            <span className="text-[10px] font-comfortaa font-bold text-[#FF4D6D] block">
              🌸 {language === 'id' ? `Undangan Room #${guestRoomInfo.roomCode}` : `Room #${guestRoomInfo.roomCode} Invite`}
            </span>
            <span className="text-[9px] text-[#574144]">
              {guestRoomInfo.mode === 'sponsored'
                ? (language === 'id'
                    ? `Masuk Gratis • Pot Sponsor: ${guestRoomInfo.pot} MON`
                    : `Free Entry • Sponsor Pot: ${guestRoomInfo.pot} MON`)
                : (language === 'id'
                    ? `Tiket Masuk: ${guestRoomInfo.pot} MON`
                    : `Entry Fee: ${guestRoomInfo.pot} MON`)}
            </span>
          </div>
          <button
            onClick={() => {
              if (onJoinRoom) {
                onJoinRoom(guestRoomInfo.roomCode);
              } else {
                handleStartArena();
              }
            }}
            className="py-1 px-3 rounded-xl bg-gradient-to-r from-[#FF758F] to-[#FF4D6D] text-white text-[9px] font-comfortaa font-bold shadow-xs active:scale-95 cursor-pointer"
          >
            {language === 'id' ? 'GABUNG' : 'JOIN'}
          </button>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 2. MAIN CENTER STACK (Mascot + Wallet Card + Action Buttons)         */}
      {/* ==================================================================== */}
      <div className="w-full max-w-[350px] sm:max-w-[370px] flex flex-col items-center flex-1 justify-center z-10 my-auto py-1">
        {/* Floating Best Score Pill Badge (Tucked Behind Bunny Ears like Figma) */}
        <div className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-white/95 border border-[#FBCFE8] shadow-[0_3px_12px_rgba(255,100,130,0.12)] z-10 -mb-7 sm:-mb-8">
          <span className="text-sm">🏆</span>
          <span className="text-[11px] font-comfortaa font-extrabold tracking-wider text-[#FF4D6D] uppercase">
            BEST
          </span>
          <span className="text-sm font-comfortaa font-black text-[#FF3358] ml-0.5">
            14,850
          </span>
        </div>

        {/* Dynamic 3D Bunny Mascot Sticker (Sits in front of the pill, behind player card) */}
        <div className="relative w-full flex items-center justify-center select-none pointer-events-none z-20">
          {userAddress ? (
            /* UDAH CONNECT: Happy waving bunny sticker */
            <img
              src="/assets/homepage/bunny_connected.png"
              alt="Monadian Happy Mascot"
              className="w-[225px] sm:w-[250px] max-w-full h-auto object-contain drop-shadow-[0_16px_32px_rgba(255,100,140,0.22)] select-none pointer-events-none"
              style={{ aspectRatio: '1040 / 1620' }}
            />
          ) : (
            /* BELUM CONNECT: Cute shy bunny sticker */
            <img
              src="/assets/homepage/bunny_disconnected.png"
              alt="Monadian Shy Mascot"
              className="w-[185px] sm:w-[215px] max-w-full h-auto object-contain drop-shadow-[0_16px_32px_rgba(255,100,140,0.22)] select-none pointer-events-none"
              style={{ aspectRatio: '972 / 1852' }}
            />
          )}
        </div>

        {/* SECTION - PLAYER STATUS (Connected vs Disconnected Wallet Card) */}
        {/* Overlaps the bottom of the bunny directly like Figma */}
        <div className={`w-full relative z-30 ${userAddress ? '-mt-24 sm:-mt-28' : '-mt-24 sm:-mt-28'}`}>
          <div className="w-full bg-white/95 backdrop-blur-md rounded-[28px] sm:rounded-[32px] border-2 border-[#FFD8E2] shadow-[0_8px_25px_rgba(255,182,193,0.28)] p-3.5 sm:p-4 flex flex-col items-center gap-2">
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
                    className={`text-[10px] sm:text-[11px] font-comfortaa font-extrabold px-2 py-0.5 rounded-full border flex-shrink-0 ${
                      numericMainBalance >= 0.5
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    {numericMainBalance.toFixed(4)} MON
                  </span>
                </div>

                {/* Juicy Pastel Pill with Connected Address */}
                <div className="w-full py-2 px-3.5 rounded-full bg-gradient-to-r from-[#F8A0CB] via-[#F472B6] to-[#F8A0CB] text-white shadow-xs flex items-center justify-between gap-2">
                  <span className="font-comfortaa font-bold text-xs sm:text-sm tracking-wide truncate">
                    {formatAddress(userAddress)}
                  </span>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={handleCopyAddress}
                      className="p-1 rounded-full bg-white/20 hover:bg-white/30 text-white transition-all cursor-pointer"
                      title={copied ? (language === 'id' ? 'Tersalin!' : 'Copied!') : (language === 'id' ? 'Salin Alamat' : 'Copy Address')}
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-white" /> : <Copy className="w-3.5 h-3.5 text-white" />}
                    </button>
                    {onDisconnectWallet && (
                      <button
                        type="button"
                        onClick={onDisconnectWallet}
                        className="p-1 rounded-full bg-white/20 hover:bg-rose-500 text-white transition-all cursor-pointer"
                        title={language === 'id' ? 'Putuskan Akun' : 'Disconnect'}
                      >
                        <LogOut className="w-3.5 h-3.5 text-white" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Utility Row: Testnet Faucet + Google Wallet Backup Key */}
                {(isTestnetFaucetAvailable || (authMethod === 'google' && onExportGoogleWallet)) && (
                  <div className="w-full flex items-center gap-1.5">
                    {isTestnetFaucetAvailable && onOpenFaucetModal && (
                      <button
                        type="button"
                        data-open-faucet-btn
                        onClick={onOpenFaucetModal}
                        className="flex-1 py-1.5 px-2.5 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 font-comfortaa font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer active:scale-98 transition-all"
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
                        className="flex-1 py-1.5 px-2.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-comfortaa font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer active:scale-98 transition-all"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                        <span>{language === 'id' ? 'Backup Key' : 'Backup Key'}</span>
                      </button>
                    )}
                  </div>
                )}

                {/* SCAN QR CAMERA BUTTON TO JOIN ARENA */}
                {onOpenQrScanner && (
                  <button
                    type="button"
                    onClick={onOpenQrScanner}
                    className="w-full py-2 px-3 rounded-full bg-[#FFF0F4] hover:bg-pink-100/70 border border-[#FCD2DF] text-[#A12D4C] shadow-xs active:scale-98 transition-all flex items-center justify-center gap-2 cursor-pointer font-comfortaa font-bold text-xs tracking-wider select-none"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#FF3366]" />
                    <span>{language === 'id' ? 'SCAN QR ARENA (KAMERA)' : 'SCAN ARENA QR (CAMERA)'}</span>
                  </button>
                )}
              </>
            ) : (
              /* ---------------- STATE B: DUAL-AUTH ONBOARDING -------------- */
              <>
                <span className="text-xs font-comfortaa font-bold text-[#3B1F2D]">
                  {language === 'id' ? 'Masuk untuk Main PvP Monad' : 'Sign in to Play Monad PvP'}
                </span>

                {/* Primary Beginner Option: Login with Google (Auto Embedded Wallet) */}
                {onLoginWithGoogle && (
                  <button
                    type="button"
                    data-google-login-btn
                    onClick={onLoginWithGoogle}
                    disabled={isGoogleAuthenticating}
                    className="w-full py-2.5 px-3.5 rounded-full bg-white hover:bg-[#FFF5F8] border-2 border-[#FBCFE8] text-[#241022] font-comfortaa font-extrabold text-xs sm:text-[13px] shadow-[0_4px_14px_rgba(255,140,175,0.22)] active:scale-[0.98] transition-all flex items-center justify-between gap-1.5 cursor-pointer disabled:opacity-70"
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
                  className="w-full py-2.5 sm:py-3 px-5 rounded-full bg-gradient-to-r from-[#FF5170] via-[#FF3B62] to-[#FF2D55] text-white font-comfortaa font-extrabold text-xs sm:text-sm shadow-[0_4px_16px_rgba(255,61,98,0.38)] hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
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
                    className="w-full py-1.5 px-3 rounded-full bg-[#FFF0F4] hover:bg-pink-100/70 border border-[#FCD2DF] text-[#A12D4C] shadow-xs active:scale-98 transition-all flex items-center justify-center gap-1.5 cursor-pointer font-comfortaa font-bold text-[11px] tracking-wider select-none"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#FF3366]" />
                    <span>{language === 'id' ? 'SCAN QR ARENA (KAMERA)' : 'SCAN ARENA QR (CAMERA)'}</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* ==================================================================== */}
        {/* 3. PRIMARY 3D JUICY ACTION BUTTONS (PLAY PVP & PLAY SOLO)             */}
        {/* ==================================================================== */}
        <div className="w-full flex flex-col gap-3 sm:gap-3.5 z-20 mt-3.5 sm:mt-4">
          {/* BUTTON 1: PLAY PVP (Coral-Pink 3D Button) */}
          <button
            type="button"
            onClick={handleStartArena}
            className="w-full h-16 sm:h-[70px] rounded-[26px] bg-gradient-to-r from-[#FF5E7C] via-[#FF4366] to-[#F42553] text-white border-b-[6px] border-[#D11648] shadow-[0_10px_25px_rgba(255,67,102,0.35)] hover:brightness-105 active:translate-y-1 active:border-b-[2px] transition-all flex items-center justify-between px-4 sm:px-5 cursor-pointer group"
          >
            {/* Left Translucent Play Circle */}
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/20 border border-white/30 flex items-center justify-center flex-shrink-0 backdrop-blur-xs">
              <Play className="w-5 h-5 text-white fill-white ml-0.5" />
            </div>

            {/* Center Text Block */}
            <div className="flex-1 text-left px-3 sm:px-4 leading-tight">
              <span className="block font-comfortaa font-black text-base sm:text-lg tracking-wider uppercase text-white drop-shadow-xs">
                {language === 'id' ? 'MAIN PVP' : 'PLAY PVP'}
              </span>
              <span className="block text-[11px] sm:text-xs font-quicksand font-bold text-white/90">
                {language === 'id' ? 'Main Arena PVP 1.5 mon' : 'Main Arena PVP 1.5 mon'}
              </span>
            </div>

            {/* Right Crisp Circular Arrow Button */}
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white flex items-center justify-center flex-shrink-0 shadow-md group-hover:translate-x-0.5 transition-transform">
              <ArrowRight className="w-5 h-5 text-[#FF4366] stroke-[2.8]" />
            </div>
          </button>

          {/* BUTTON 2: PLAY SOLO (Lavender-Pink 3D Button) */}
          <button
            type="button"
            onClick={handleStartClassic}
            className="w-full h-16 sm:h-[70px] rounded-[26px] bg-gradient-to-r from-[#F8A3CD] via-[#F472B6] to-[#EC4899] text-white border-b-[6px] border-[#C22076] shadow-[0_10px_25px_rgba(244,114,182,0.35)] hover:brightness-105 active:translate-y-1 active:border-b-[2px] transition-all flex items-center justify-between px-4 sm:px-5 cursor-pointer group"
          >
            {/* Left Translucent Play Circle */}
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/25 border border-white/30 flex items-center justify-center flex-shrink-0 backdrop-blur-xs">
              <Play className="w-5 h-5 text-white fill-white ml-0.5" />
            </div>

            {/* Center Text Block */}
            <div className="flex-1 text-left px-3 sm:px-4 leading-tight">
              <span className="block font-comfortaa font-black text-base sm:text-lg tracking-wider uppercase text-white drop-shadow-xs">
                {language === 'id' ? 'MAIN SOLO' : 'PLAY SOLO'}
              </span>
              <span className="block text-[11px] sm:text-xs font-quicksand font-bold text-white/90">
                {language === 'id' ? 'Latihan Solo' : 'Training'}
              </span>
            </div>

            {/* Right Crisp Circular Arrow Button */}
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white flex items-center justify-center flex-shrink-0 shadow-md group-hover:translate-x-0.5 transition-transform">
              <ArrowRight className="w-5 h-5 text-[#EC4899] stroke-[2.8]" />
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
