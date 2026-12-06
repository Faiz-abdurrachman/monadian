import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Flame,
  Radio,
  Share2,
  Users,
} from 'lucide-react';
import { useLanguage } from '../locales/LanguageContext';
import { LanguageToggle } from './LanguageToggle';
import { ArenaConfig } from './CreateArenaModal';
import { sounds } from '../engine/audio';
import { MonadianLogoMark } from './MonadianLogo';
import { ManaBoltIcon, PrizeCoinIcon, SponsorGiftIcon } from './MonadianIcons';

interface HostArenaViewProps {
  config: ArenaConfig;
  joinedPlayers: string[];
  onStartGame: () => void;
  onBackToLobby: () => void;
  isOnChainRound?: boolean;
  isRoundCreator?: boolean;
  sessionBalanceMon?: string;
  isFundingSession?: boolean;
  onFundSessionKey?: () => void;
  isStartingRound?: boolean;
  isCancelling?: boolean;
  onCancelRound?: () => void;
}

export const HostArenaView: React.FC<HostArenaViewProps> = ({
  config,
  joinedPlayers,
  onStartGame,
  onBackToLobby,
  isOnChainRound = false,
  isRoundCreator = true,
  sessionBalanceMon = '0',
  isFundingSession = false,
  onFundSessionKey,
  isStartingRound = false,
  isCancelling = false,
  onCancelRound,
}) => {
  const { language } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const getShareUrl = () => {
    const envBase = (import.meta as any).env?.VITE_PUBLIC_APP_URL as string | undefined;
    const baseUrl =
      envBase && envBase.startsWith('http')
        ? envBase.replace(/\/$/, '')
        : typeof window !== 'undefined'
        ? window.location.origin
        : 'http://localhost:3000';
    const canonicalId = config.onChainRoundId || config.roomCode;
    return `${baseUrl}/?roundId=${encodeURIComponent(canonicalId)}`;
  };

  const shareUrl = getShareUrl();
  const displayShortUrl = shareUrl.replace(/^https?:\/\//, '');

  useEffect(() => {
    if (!canvasRef.current) return;
    QRCode.toCanvas(
      canvasRef.current,
      shareUrl,
      {
        width: 216,
        margin: 1,
        color: {
          dark: '#241022',
          light: '#ffffff',
        },
      },
      (error) => {
        if (error) console.error('Host QR code generation error:', error);
      }
    );
  }, [shareUrl]);

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl);
      sounds.playPickup();
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: config.roomName,
          text:
            language === 'id'
              ? `Gabung ${config.roomName} di Monadian!`
              : `Join ${config.roomName} on Monadian!`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to copy if share sheet dismissed
      }
    }
    handleCopy();
  };

  const isSponsored = config.poolType === 'sponsored';
  const maxPlayers = config.maxPlayers || 16;
  const totalPotFormatted = isSponsored
    ? `${config.sponsorPotMon} MON`
    : `${(parseFloat(config.entryFeeMon || '0') * maxPlayers).toFixed(2)} MON`;
  const entryLabel = isSponsored
    ? language === 'id'
      ? 'Gratis'
      : 'Free'
    : `${parseFloat(config.entryFeeMon || '0').toFixed(2)} MON`;
  const schemeLabel =
    config.prizeScheme === 'winnerTakesAll' ? 'WTA 95%' : 'Podium';

  const handleStart = () => {
    if ((isOnChainRound && !isRoundCreator) || isStartingRound) return;
    sounds.playPickup();
    onStartGame();
  };

  const sessionGasNum = Number(sessionBalanceMon || '0');
  const isSessionFunded = sessionGasNum >= 0.06;
  const canStartOnChain = !isOnChainRound || isRoundCreator;
  const isReadyToBattle = !isOnChainRound || joinedPlayers.length >= 2;
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div
      data-host-arena-stage
      className="relative w-full h-full min-h-0 overflow-y-auto overflow-x-hidden bg-[#FFF7F9] text-[#241022] font-quicksand select-none"
    >
      {/* Subtle geometric tile backdrop matching landing page */}
      <div className="fixed inset-0 motion-tile-grid pointer-events-none z-0" aria-hidden="true" />

      <div className="relative z-10 w-full max-w-[980px] mx-auto px-4 sm:px-6 pt-3 sm:pt-5 pb-8 sm:pb-12 flex flex-col min-h-full">
        {/* Clean Minimal Sticky Top Bar */}
        <header className="w-full flex items-center justify-between gap-3 h-[54px] px-3 sm:px-4 rounded-full bg-white/90 backdrop-blur-xl border border-[#F3DCE5] shadow-[0_6px_22px_rgba(36,16,34,0.05)] flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBackToLobby}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFF7F9] hover:bg-[#FFEBF1] border border-[#F3DCE5] text-xs font-comfortaa font-bold text-[#241022] transition-colors active:scale-95 cursor-pointer flex-shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#E11D48]" />
              <span>{language === 'id' ? 'Lobi' : 'Lobby'}</span>
            </button>

            <span className="hidden sm:inline-flex items-center gap-2 pl-1 min-w-0">
              <MonadianLogoMark size={26} />
              <span className="font-fredoka font-bold text-base text-[#241022] truncate">
                Monadian
              </span>
            </span>
          </div>

          <LanguageToggle />
        </header>

        {/* Main 2-Column Studio Stage (Desktop) / Compact Single Column (Mobile) */}
        <main className="w-full flex-1 flex flex-col justify-center mt-5 sm:mt-7">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-start">
            {/* LEFT COLUMN: Crisp Scannable QR Ticket Card */}
            <section
              data-host-qr-card
              className="lg:col-span-5 relative mt-3 lg:mt-0"
            >
              {/* Subtle Peeking Bunny Ears Crest */}
              <div className="absolute -top-5 left-0 right-0 flex items-center justify-center gap-6 pointer-events-none z-0">
                <div className="w-8 h-10 rounded-t-full bg-white border-2 border-[#FF8DA1] flex items-center justify-center pt-2 animate-ear-left origin-bottom">
                  <div className="w-3.5 h-5.5 rounded-t-full bg-[#FF8DA1]/65" />
                </div>
                <div className="w-8 h-10 rounded-t-full bg-white border-2 border-[#FF8DA1] flex items-center justify-center pt-2 animate-ear-right origin-bottom">
                  <div className="w-3.5 h-5.5 rounded-t-full bg-[#FF8DA1]/65" />
                </div>
              </div>

              <div className="clay-card relative z-10 rounded-[28px] p-5 sm:p-6 flex flex-col items-center text-center ring-2 ring-white/80">
              <div className="w-full flex items-center justify-between gap-2 mb-4">
                <span className="font-mono text-xs font-bold text-[#6D4759] bg-[#FFF7F9] border border-[#F3DCE5] px-2.5 py-1 rounded-full">
                  Room #{config.roomCode}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full ${
                    isReadyToBattle
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-[#FFF5F7] text-[#E11D48] border border-[#FBCFE0]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isReadyToBattle ? 'bg-emerald-500' : 'bg-[#E11D48] animate-pulse'
                    }`}
                  />
                  <span>
                    {isReadyToBattle
                      ? language === 'id'
                        ? 'Siap Mulai'
                        : 'Ready'
                      : language === 'id'
                      ? 'Menunggu Lawan'
                      : 'Waiting'}
                  </span>
                </span>
              </div>

              {/* High-Contrast QR Frame */}
              <div className="p-3.5 rounded-[24px] bg-gradient-to-b from-[#FFF8FA] to-[#FFF0F5] border border-[#F3DCE5] shadow-[inset_0_2px_6px_rgba(225,29,72,0.06)] mb-4">
                <div className="p-2.5 bg-white rounded-[18px] shadow-[0_4px_14px_rgba(36,16,34,0.06)]">
                  <canvas
                    ref={canvasRef}
                    className="rounded-lg block w-[196px] h-[196px] sm:w-[216px] sm:h-[216px]"
                  />
                </div>
              </div>

              <p className="text-xs font-semibold text-[#6D4759] leading-relaxed max-w-[260px]">
                {language === 'id'
                  ? 'Arahkan kamera HP ke QR ini atau kirim tautan untuk langsung masuk arena.'
                  : 'Scan with a phone camera or share the room link to join directly.'}
              </p>

              {/* Shareable URL + Copy Actions */}
              <div className="w-full mt-4 pt-4 border-t border-[#F7E7EE] flex flex-col gap-2">
                <div className="w-full px-3 py-2 rounded-xl bg-[#FFF9FB] border border-[#F3DCE5] font-mono text-[11px] text-[#6D4759] truncate text-left">
                  {displayShortUrl}
                </div>

                <div className={`grid gap-2 ${canNativeShare ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="h-10 rounded-xl bg-[#241022] hover:bg-[#3A1836] text-white text-xs font-comfortaa font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                        <span>{language === 'id' ? 'Disalin' : 'Copied'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{language === 'id' ? 'Salin Tautan' : 'Copy Link'}</span>
                      </>
                    )}
                  </button>

                  {canNativeShare && (
                    <button
                      type="button"
                      onClick={handleShare}
                      className="h-10 rounded-xl bg-white hover:bg-[#FFF5F7] text-[#241022] border border-[#E8CFD9] text-xs font-comfortaa font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#E11D48]" />
                      <span>{language === 'id' ? 'Bagikan' : 'Share'}</span>
                    </button>
                  )}
                </div>
              </div>
              </div>
            </section>

            {/* RIGHT COLUMN: Arena Overview, Players Roster & Controls */}
            <section className="lg:col-span-7 flex flex-col gap-4">
              {/* Arena Title + Clean 3-Stat Grid */}
              <div className="clay-card rounded-[28px] p-5 sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h1 className="font-fredoka font-bold text-2xl sm:text-[28px] text-[#241022] leading-tight">
                      {config.roomName}
                    </h1>
                    <p className="text-xs sm:text-sm font-medium text-[#6D4759] mt-1">
                      {isSponsored
                        ? language === 'id'
                          ? 'Arena Sponsor di Monad Testnet. Peserta masuk gratis.'
                          : 'Sponsored arena on Monad Testnet. Free entry for players.'
                        : language === 'id'
                        ? 'Pertandingan PvP on-chain di Monad Testnet (Chain 10143).'
                        : 'On-chain PvP match on Monad Testnet (Chain 10143).'}
                    </p>
                  </div>
                </div>

                {/* 3 Clean Metric Tiles */}
                <div className="grid grid-cols-3 gap-2 sm:gap-2.5 mt-4">
                  <div className="rounded-2xl bg-[#FFF8FA] border border-[#F3DCE5] px-2.5 sm:px-3 py-2.5 min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C6477] block truncate">
                      {language === 'id' ? 'Total Pot' : 'Prize Pool'}
                    </span>
                    <div className="mt-1 flex items-center gap-1.5 min-w-0">
                      {isSponsored ? (
                        <SponsorGiftIcon className="hidden sm:block w-4 h-4 flex-shrink-0" />
                      ) : (
                        <PrizeCoinIcon className="hidden sm:block w-4 h-4 flex-shrink-0" />
                      )}
                      <span className="font-fredoka font-bold text-[13px] sm:text-base text-[#241022] whitespace-nowrap">
                        {totalPotFormatted}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#FFF8FA] border border-[#F3DCE5] px-2.5 sm:px-3 py-2.5 min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C6477] block truncate">
                      {language === 'id' ? 'Tiket' : 'Entry'}
                    </span>
                    <span
                      className={`mt-1 block font-fredoka font-bold text-[13px] sm:text-base whitespace-nowrap ${
                        isSponsored ? 'text-emerald-700' : 'text-[#241022]'
                      }`}
                    >
                      {entryLabel}
                    </span>
                  </div>

                  <div className="rounded-2xl bg-[#FFF8FA] border border-[#F3DCE5] px-2.5 sm:px-3 py-2.5 min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C6477] block truncate">
                      {language === 'id' ? 'Hadiah' : 'Payout'}
                    </span>
                    <span className="mt-1 block font-fredoka font-bold text-[13px] sm:text-base text-[#241022] whitespace-nowrap">
                      {schemeLabel}
                    </span>
                  </div>
                </div>
              </div>

              {/* Players Roster Card */}
              <div className="bg-white rounded-[28px] border border-[#F3DCE5] shadow-[0_14px_34px_rgba(36,16,34,0.06)] p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2 mb-3.5">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#E11D48]" />
                    <h2 className="font-fredoka font-bold text-base text-[#241022]">
                      {language === 'id' ? 'Peserta Arena' : 'Players Joined'}
                    </h2>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#E11D48] bg-[#FFF5F7] border border-[#FBCFE0] px-2.5 py-0.5 rounded-full">
                    {joinedPlayers.length} / {maxPlayers}
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  {joinedPlayers.map((player, idx) => (
                    <div
                      key={`${player}-${idx}`}
                      className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border ${
                        idx === 0
                          ? 'bg-[#FFFDF2] border-[#F6E2A5]'
                          : 'bg-[#FFF9FB] border-[#F3DCE5]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${
                            idx === 0
                              ? 'bg-[#FEF3C7] text-[#B45309]'
                              : 'bg-[#FFE4EC] text-[#E11D48]'
                          }`}
                        >
                          {idx === 0 ? (
                            <Crown className="w-3.5 h-3.5" />
                          ) : (
                            <span className="text-[11px] font-bold">{idx + 1}</span>
                          )}
                        </span>
                        <span className="font-mono text-xs sm:text-sm font-bold text-[#241022] truncate">
                          {player}
                        </span>
                      </div>

                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full flex-shrink-0 ${
                          idx === 0
                            ? 'bg-[#FEF3C7] text-[#B45309]'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {idx === 0
                          ? 'Host'
                          : language === 'id'
                          ? 'Siap'
                          : 'Ready'}
                      </span>
                    </div>
                  ))}

                  {joinedPlayers.length < maxPlayers && (
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border border-dashed border-[#E8CFD9] bg-[#FFFBFD] text-[#7D596B]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-full bg-[#FFF0F4] flex items-center justify-center flex-shrink-0">
                          <Radio className="w-3.5 h-3.5 text-[#E11D48] animate-pulse" />
                        </span>
                        <span className="text-xs font-semibold truncate">
                          {language === 'id'
                            ? 'Menunggu lawan scan QR atau buka tautan...'
                            : 'Waiting for challenger to scan QR or open link...'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Compact Localized Session Key Gas Row */}
                {isOnChainRound && onFundSessionKey && (
                  <div
                    className={`mt-4 pt-4 border-t border-[#F7E7EE] flex items-center justify-between gap-3 ${
                      isSessionFunded ? 'text-[#241022]' : 'text-[#92400E]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ManaBoltIcon className="w-4 h-4 flex-shrink-0" />
                      <div className="leading-tight min-w-0">
                        <span className="text-xs font-bold text-[#241022] block">
                          {language === 'id' ? 'Gas Session Key' : 'Session Key Gas'}
                        </span>
                        <span
                          className={`text-[11px] font-semibold block ${
                            isSessionFunded ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {sessionGasNum.toFixed(4)} MON ·{' '}
                          {isSessionFunded
                            ? language === 'id'
                              ? 'Siap (0-popup)'
                              : 'Ready (0-popup)'
                            : language === 'id'
                            ? 'Perlu isi gas'
                            : 'Needs gas'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={onFundSessionKey}
                      disabled={isFundingSession}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-comfortaa font-bold transition-colors active:scale-95 cursor-pointer disabled:opacity-60 flex-shrink-0 ${
                        isSessionFunded
                          ? 'bg-[#FFF7F9] hover:bg-[#FFEBF1] text-[#6D4759] border border-[#E8CFD9]'
                          : 'bg-amber-500 hover:bg-amber-600 text-white'
                      }`}
                    >
                      {isFundingSession
                        ? language === 'id'
                          ? 'Mengisi...'
                          : 'Funding...'
                        : isSessionFunded
                        ? '+0.25 MON'
                        : language === 'id'
                        ? '+ Isi 0.25 MON'
                        : '+ Fund 0.25 MON'}
                    </button>
                  </div>
                )}
              </div>

              {/* Primary Action Controls */}
              <div className="flex flex-col gap-2.5">
                {canStartOnChain ? (
                  <button
                    type="button"
                    data-host-start-btn
                    onClick={handleStart}
                    disabled={isStartingRound || (isOnChainRound && joinedPlayers.length < 2)}
                    className="shine-sweep w-full min-h-[52px] sm:min-h-[56px] py-3 flex-shrink-0 rounded-[20px] bg-gradient-to-r from-[#FF4D73] to-[#E11D48] text-white border-b-[4px] border-[#A81136] shadow-[0_12px_24px_rgba(225,29,72,0.26)] hover:brightness-105 active:translate-y-0.5 transition-all flex items-center justify-center gap-2 cursor-pointer font-comfortaa font-bold text-sm sm:text-base tracking-wide px-4 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Flame className="w-4 h-4 fill-white text-white flex-shrink-0" />
                    <span className="truncate">
                      {isStartingRound
                        ? language === 'id'
                          ? 'Memulai Pertandingan...'
                          : 'Starting Battle...'
                        : joinedPlayers.length > 1
                        ? language === 'id'
                          ? `Mulai Pertandingan (${joinedPlayers.length} Pemain)`
                          : `Start Battle (${joinedPlayers.length} Players)`
                        : language === 'id'
                        ? 'Mulai Pertandingan (Minimal 2 Pemain)'
                        : 'Start Battle (Min 2 Players)'}
                    </span>
                  </button>
                ) : (
                  <div
                    data-guest-waiting-banner
                    className="w-full py-3.5 px-4 rounded-[20px] bg-white border border-[#F3DCE5] text-[#6D4759] font-comfortaa font-bold text-xs sm:text-sm flex items-center justify-center gap-2"
                  >
                    <Radio className="w-4 h-4 text-[#E11D48] animate-pulse" />
                    <span>
                      {language === 'id'
                        ? `Menunggu Host memulai (${joinedPlayers.length}/${maxPlayers})...`
                        : `Waiting for Host to start (${joinedPlayers.length}/${maxPlayers})...`}
                    </span>
                  </div>
                )}

                {isOnChainRound && isRoundCreator && onCancelRound && (
                  <button
                    type="button"
                    onClick={onCancelRound}
                    disabled={isCancelling}
                    className="w-full py-2.5 rounded-full bg-white hover:bg-rose-50 border border-[#F3DCE5] hover:border-rose-200 text-xs font-comfortaa font-bold text-rose-600 cursor-pointer active:scale-[0.99] transition-colors disabled:opacity-60"
                  >
                    {isCancelling
                      ? language === 'id'
                        ? 'Membatalkan arena...'
                        : 'Cancelling arena...'
                      : language === 'id'
                      ? 'Batalkan Arena & Refund 100% MON'
                      : 'Cancel Arena & Refund 100% MON'}
                  </button>
                )}
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
};
