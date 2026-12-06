import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Crown,
  Flame,
  Copy,
  Check,
  Users,
  Home,
  ShieldCheck,
  Radio,
} from 'lucide-react';
import { useLanguage } from '../locales/LanguageContext';
import { LanguageToggle } from './LanguageToggle';
import { ArenaConfig } from './CreateArenaModal';
import { sounds } from '../engine/audio';
import { MonaBunnyMascot } from './MonaBunnyMascot';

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
  isCancelling = false,
  onCancelRound,
}) => {
  const { language } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState<boolean>(false);

  // Generate shareable URL containing ONLY canonical roundId (entryFee & status dibaca langsung dari kontrak)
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

  useEffect(() => {
    if (!canvasRef.current) return;
    QRCode.toCanvas(
      canvasRef.current,
      shareUrl,
      {
        width: 190,
        margin: 1.5,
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

  const totalPotFormatted =
    config.poolType === 'sponsored'
      ? `${config.sponsorPotMon} MON`
      : `${(parseFloat(config.entryFeeMon) * (config.maxPlayers || 16)).toFixed(2)} MON`;

  const handleStart = () => {
    if (isOnChainRound && !isRoundCreator) return;
    sounds.playPickup();
    onStartGame();
  };

  const sessionGasNum = Number(sessionBalanceMon || '0');
  const isSessionFunded = sessionGasNum >= 0.06;
  const canStartOnChain = !isOnChainRound || isRoundCreator;

  return (
    <div className="flex-1 min-h-0 w-full flex flex-col justify-between items-center text-center select-none font-quicksand bg-gradient-to-b from-[#FFF6F8] via-[#FFEFF4] to-[#FFE4EC] text-[#241022] p-3 sm:p-5 overflow-y-auto scrollbar-none relative z-10">
      {/* 1. TOP HEADER (Back to Lobby & Language) */}
      <header className="w-full flex items-center justify-between gap-2 flex-shrink-0 pt-0.5">
        <button
          type="button"
          onClick={onBackToLobby}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white hover:bg-pink-50 border-2 border-[#FFD8E3] text-xs font-comfortaa font-bold text-[#E11D48] transition-all shadow-xs active:scale-95 cursor-pointer"
        >
          <Home className="w-4 h-4 text-[#FF3366]" />
          <span>{language === 'id' ? 'Lobi Utama' : 'Main Lobby'}</span>
        </button>

        <LanguageToggle />
      </header>

      {/* 2. ARENA HERO IDENTITY & POT CARD */}
      <div className="w-full max-w-[385px] flex flex-col items-center flex-shrink-0 my-1.5">
        <h1 className="font-fredoka font-bold text-2xl sm:text-[26px] text-[#241022] leading-tight">
          {config.roomName}
        </h1>

        {/* Status Capsule */}
        <div className="motion-gradient-pill flex items-center justify-center gap-2 mt-1.5 px-4 py-1 rounded-full bg-white/95 text-[11px] font-comfortaa font-bold text-[#241022] shadow-xs flex-wrap">
          <span className="text-[#B45309] flex items-center gap-1">
            <Crown className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B]" />
            <span>#{config.roomCode}</span>
          </span>
          <span className="text-pink-300">•</span>
          <span className="text-[#FF3366] font-extrabold">🎁 {totalPotFormatted}</span>
          <span className="text-pink-300">•</span>
          <span className="text-emerald-700 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-emerald-600" />
            <span>{config.poolType === 'sponsored' ? 'GRATIS' : 'P2P BUY-IN'}</span>
          </span>
        </div>
      </div>

      {/* 3. BIG STAGE QR CODE (Glowing Kinetic Halo Card) */}
      <div className="w-full max-w-[385px] flex flex-col items-center flex-shrink-0 my-1">
        <div className="relative p-1 rounded-[36px] sm:rounded-[40px] bg-gradient-to-br from-[#FF5E7C] via-[#FBBF24] to-[#A855F7] shadow-[0_16px_40px_rgba(255,100,150,0.3)]">
          <div className="p-3.5 rounded-[33px] sm:rounded-[37px] bg-white">
            <canvas ref={canvasRef} className="rounded-2xl block mx-auto shadow-inner" />
          </div>
        </div>

        <p className="text-[11px] font-comfortaa font-bold text-[#6D4759] mt-2">
          📱 {language === 'id' ? 'Scan QR dengan HP untuk langsung masuk arena' : 'Scan QR with phone to join arena live'}
        </p>

        {/* Copy Link Pill Button */}
        <button
          type="button"
          onClick={handleCopy}
          className="candy-hover mt-1.5 flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white hover:bg-pink-50 border-2 border-[#FFD8E3] text-xs text-[#FF3366] font-comfortaa font-extrabold shadow-xs cursor-pointer select-none"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-500" />
              <span className="text-emerald-600 font-extrabold">
                {language === 'id' ? 'Tautan Disalin!' : 'Link Copied!'}
              </span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-[#FF3366]" />
              <span>{language === 'id' ? 'Salin Tautan Room' : 'Copy Room Link'}</span>
            </>
          )}
        </button>
      </div>

      {/* 3B. SCOPED SESSION KEY GAS PILL */}
      {isOnChainRound && onFundSessionKey && (
        <div className="w-full max-w-[385px] flex items-center justify-between gap-2 px-3.5 py-2 my-1 rounded-[22px] bg-white/95 border-2 border-[#FFD8E3] shadow-xs text-left">
          <div className="leading-tight">
            <span className="text-[10px] font-comfortaa font-extrabold text-[#795B6B] block">
              ⚡ {language === 'id' ? 'Gas Session Key (0-Popup)' : '0-Popup Session Gas'}
            </span>
            <span className={`text-[11px] font-comfortaa font-bold ${isSessionFunded ? 'text-emerald-600' : 'text-amber-600'}`}>
              {sessionGasNum.toFixed(4)} MON {isSessionFunded ? '• Siap' : '• Butuh Gas'}
            </span>
          </div>
          <button
            type="button"
            onClick={onFundSessionKey}
            disabled={isFundingSession}
            className="px-3 py-1.5 rounded-full bg-[#FFEBF1] hover:bg-pink-100 border border-[#FCD2DF] text-[10px] font-comfortaa font-extrabold text-[#D81B60] cursor-pointer active:scale-95 disabled:opacity-60"
          >
            {isFundingSession
              ? language === 'id'
                ? 'MENGISI...'
                : 'FUNDING...'
              : language === 'id'
              ? '+ ISI 0.25 MON'
              : '+ FUND 0.25 MON'}
          </button>
        </div>
      )}

      {/* 4. CONTENDERS DOCK */}
      <div className="clay-card w-full max-w-[385px] flex flex-col gap-1.5 flex-shrink-0 text-left my-1.5 p-3.5 rounded-[28px]">
        <div className="flex items-center justify-between text-xs font-comfortaa font-bold text-[#241022] px-1">
          <span className="flex items-center gap-1.5 text-[#FF3366]">
            <Users className="w-3.5 h-3.5 text-[#FF3366]" />
            <span>{language === 'id' ? 'PESERTA SIAP' : 'CONTENDERS READY'}</span>
          </span>
          <span className="font-mono text-[#FF3366] bg-[#FFEBF1] border border-[#FCD2DF] px-2.5 py-0.5 rounded-full text-[10px] font-bold">
            {joinedPlayers.length} / {config.maxPlayers || 16} {language === 'id' ? 'Pemain' : 'Players'}
          </span>
        </div>

        {/* Player Chips / Avatar Bubbles */}
        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
          {joinedPlayers.map((player, idx) => (
            <span
              key={`${player}-${idx}`}
              className={`animate-speech-pop px-3 py-1 rounded-full text-[11px] font-comfortaa font-bold flex items-center gap-1.5 shadow-xs ${
                idx === 0
                  ? 'bg-[#FEF9C3] border border-[#FDE047] text-[#B45309]'
                  : 'bg-[#FFEBF1] border border-[#FCD2DF] text-[#FF3366]'
              }`}
            >
              {idx === 0 ? (
                <Crown className="w-3 h-3 text-[#F59E0B] fill-[#F59E0B]" />
              ) : (
                <MonaBunnyMascot mood="happy" size={16} showAura={false} />
              )}
              <span>{player}</span>
            </span>
          ))}

          {joinedPlayers.length === 1 && (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-comfortaa font-bold bg-[#FFF0F4] border border-[#FCD2DF] text-[#795B6B] flex items-center gap-1.5 animate-pulse">
              <Radio className="w-3 h-3 text-[#FF4366]" />
              <span>{language === 'id' ? 'Menunggu Lawan Scan QR...' : 'Waiting for Challenger...'}</span>
            </span>
          )}
        </div>
      </div>

      {/* 5. PRIMARY CTA START BUTTON + CANCEL & REFUND BUTTON */}
      <div className="w-full max-w-[385px] flex-shrink-0 pt-1 pb-1 flex flex-col gap-2">
        {canStartOnChain ? (
          <button
            type="button"
            data-host-start-btn
            onClick={handleStart}
            disabled={isOnChainRound && joinedPlayers.length < 2}
            className="shine-sweep w-full h-13 sm:h-14 rounded-[22px] sm:rounded-[24px] bg-gradient-to-r from-[#FF5E7C] via-[#FF3B66] to-[#E11D48] text-white border-b-[5px] border-[#B9123B] shadow-[0_12px_28px_rgba(255,59,102,0.38)] hover:brightness-105 active:translate-y-1 active:border-b-[2px] transition-all flex items-center justify-center gap-2 cursor-pointer font-comfortaa font-black text-sm sm:text-base tracking-wider uppercase select-none group px-4 disabled:opacity-55 disabled:cursor-not-allowed"
          >
            <Flame className="w-5 h-5 fill-white text-white group-hover:scale-110 transition-transform flex-shrink-0" />
            <span className="truncate">
              {language === 'id'
                ? `MULAI PERTANDINGAN (${joinedPlayers.length > 1 ? `${joinedPlayers.length}P REAL PVP` : 'MIN 2 PEMAIN'})`
                : `START BATTLE (${joinedPlayers.length > 1 ? `${joinedPlayers.length}P REAL PVP` : 'MIN 2 PLAYERS'})`}
            </span>
          </button>
        ) : (
          <div
            data-guest-waiting-banner
            className="w-full py-3 px-4 rounded-[22px] bg-white border-2 border-[#FFD8E3] text-[#795B6B] font-comfortaa font-bold text-xs flex items-center justify-center gap-2 shadow-xs"
          >
            <Radio className="w-4 h-4 text-[#FF4366] animate-pulse" />
            <span>
              {language === 'id'
                ? `Menunggu Host Memulai (${joinedPlayers.length}/${config.maxPlayers || 16})...`
                : `Waiting for Host to Start (${joinedPlayers.length}/${config.maxPlayers || 16})...`}
            </span>
          </div>
        )}

        {isOnChainRound && isRoundCreator && onCancelRound && (
          <button
            type="button"
            onClick={onCancelRound}
            disabled={isCancelling}
            className="w-full py-2 rounded-full bg-white hover:bg-rose-50 border border-rose-200 text-[11px] font-comfortaa font-bold text-rose-600 cursor-pointer active:scale-95 transition-all disabled:opacity-60"
          >
            {isCancelling
              ? language === 'id'
                ? 'MEMBATALKAN RONDE...'
                : 'CANCELLING ROUND...'
              : language === 'id'
              ? 'Batalkan Arena & Refund 100% MON'
              : 'Cancel Arena & 100% MON Refund'}
          </button>
        )}
      </div>
    </div>
  );
};
