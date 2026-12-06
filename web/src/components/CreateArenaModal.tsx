import React, { useState, useEffect } from 'react';
import { X, Swords, Users } from 'lucide-react';
import { useLanguage } from '../locales/LanguageContext';
import { sounds } from '../engine/audio';
import { TrophyBadgeIcon, SponsorGiftIcon } from './MonadianIcons';

export interface ArenaConfig {
  roomCode: string;
  onChainRoundId?: string;
  roomName: string;
  hostName: string;
  poolType: 'buyIn' | 'sponsored';
  entryFeeMon: string;
  sponsorPotMon: string;
  prizeScheme: 'winnerTakesAll' | 'podium';
  maxPlayers: number;
}

interface CreateArenaModalProps {
  isOpen: boolean;
  onClose: () => void;
  hostName: string;
  onCreateArena: (config: ArenaConfig) => void;
}

const ENTRY_FEE_PRESETS = ['0.05', '0.1', '0.25', '0.5'];

export const CreateArenaModal: React.FC<CreateArenaModalProps> = ({
  isOpen,
  onClose,
  hostName,
  onCreateArena,
}) => {
  const { language } = useLanguage();

  const [playerCount, setPlayerCount] = useState<number>(16);
  const [poolType, setPoolType] = useState<'buyIn' | 'sponsored'>('buyIn');
  const [entryFee, setEntryFee] = useState<string>('0.05');
  const [sponsorPot, setSponsorPot] = useState<string>('0.1');
  const [winnerScheme, setWinnerScheme] = useState<'1 WINNER' | '3 WINNER'>('1 WINNER');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleMinus = () => {
    sounds.playPickup();
    setPlayerCount((prev) => Math.max(2, prev - 1));
  };

  const handlePlus = () => {
    sounds.playPickup();
    setPlayerCount((prev) => Math.min(24, prev + 1));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sounds.playPickup();
    const randomCode = Math.floor(100 + Math.random() * 900).toString();
    onCreateArena({
      roomCode: randomCode,
      roomName: 'Monadian Arena',
      hostName: hostName || 'Pemain_1',
      poolType,
      entryFeeMon: poolType === 'sponsored' ? '0' : entryFee,
      sponsorPotMon: poolType === 'sponsored' ? sponsorPot : '0',
      prizeScheme: winnerScheme === '1 WINNER' ? 'winnerTakesAll' : 'podium',
      maxPlayers: playerCount,
    });
  };

  const estimatedTotalPot =
    poolType === 'sponsored'
      ? Number(sponsorPot)
      : Number((Number(entryFee) * playerCount).toFixed(4));
  const isTwoPlayerPodium = winnerScheme === '3 WINNER' && playerCount === 2;
  const payoutSummary =
    winnerScheme === '1 WINNER'
      ? `#1 ${(estimatedTotalPot * 0.95).toFixed(3)} MON (95%)`
      : isTwoPlayerPodium
      ? `#1 ${(estimatedTotalPot * 0.75).toFixed(3)} • #2 ${(estimatedTotalPot * 0.2).toFixed(3)} MON`
      : `#1 ${(estimatedTotalPot * 0.65).toFixed(3)} • #2 ${(estimatedTotalPot * 0.2).toFixed(3)} • #3 ${(estimatedTotalPot * 0.1).toFixed(3)}`;

  const PLAYER_PRESETS = [
    { count: 2, label: '1v1' },
    { count: 4, label: '4P' },
    { count: 8, label: '8P' },
    { count: 16, label: '16P' },
  ];

  const isSponsored = poolType === 'sponsored';
  const modeLabel =
    playerCount === 2
      ? language === 'id'
        ? 'Duel 1v1'
        : '1v1 Duel'
      : language === 'id'
      ? `Battleground ${playerCount}P`
      : `${playerCount}P Battleground`;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#241022]/52 backdrop-blur-sm animate-fadeIn select-none font-quicksand"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[392px] sm:max-w-[424px] flex flex-col items-center animate-modal-pop"
      >
        {/* Bunny Ears Crest */}
        <div className="absolute -top-6 left-0 right-0 flex items-center justify-center gap-7 pointer-events-none z-0">
          <div className={`w-8 h-11 rounded-t-full bg-white border-2 shadow-xs flex items-center justify-center pt-2 animate-ear-left origin-bottom ${isSponsored ? 'border-emerald-400' : 'border-[#FF758F]'}`}>
            <div className={`w-4 h-6.5 rounded-t-full ${isSponsored ? 'bg-emerald-200/75' : 'bg-[#FF8DA1]/60'}`} />
          </div>
          <div className={`w-8 h-11 rounded-t-full bg-white border-2 shadow-xs flex items-center justify-center pt-2 animate-ear-right origin-bottom ${isSponsored ? 'border-emerald-400' : 'border-[#FF758F]'}`}>
            <div className={`w-4 h-6.5 rounded-t-full ${isSponsored ? 'bg-emerald-200/75' : 'bg-[#FF8DA1]/60'}`} />
          </div>
        </div>

        <div className="clay-card relative z-10 w-full rounded-[34px] sm:rounded-[38px] px-5 pt-6 pb-6 sm:px-7 sm:pt-7 sm:pb-7 flex flex-col items-center text-center text-[#241022] max-h-[92dvh] overflow-y-auto scrollbar-none ring-2 ring-white/80">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-[#FFF0F4] hover:bg-pink-100 border border-[#FBCFE0] flex items-center justify-center text-[#846875] hover:text-[#E11D48] active:scale-95 transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Dynamic Mode Pill */}
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-comfortaa font-extrabold tracking-wide border mb-2 ${
              isSponsored
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-[#FFF0F4] text-[#D81B60] border-[#FBCFE0]'
            }`}
          >
            {isSponsored ? <SponsorGiftIcon className="w-3 h-3" /> : <Swords className="w-3 h-3" />}
            <span>{modeLabel}</span>
          </div>

          <h2 className="font-fredoka font-bold text-[25px] sm:text-[28px] text-[#241022] tracking-tight leading-none">
            {language === 'id' ? 'Buat Arena Baru' : 'Create Arena'}
          </h2>
          <p className="font-quicksand font-semibold text-xs sm:text-[13px] text-[#6D4759] mt-1.5 mb-4">
            {language === 'id' ? 'Atur mode pool, jumlah pemain, dan pembagian hadiah.' : 'Choose pool mode, player cap, and prize split.'}
          </p>

          <form onSubmit={handleSubmit} className="w-full flex flex-col">
            {/* POOL MODE */}
            <div className="w-full p-1 rounded-[20px] bg-[#FFF0F4] border border-[#FBCFE0] grid grid-cols-2 gap-1.5 mb-3.5 shadow-[inset_0_2px_4px_rgba(225,29,72,0.06)]">
              <button
                type="button"
                data-pool-mode="buyIn"
                onClick={() => {
                  sounds.playPickup();
                  setPoolType('buyIn');
                }}
                className={`h-[42px] rounded-[16px] font-comfortaa font-extrabold text-xs tracking-wide flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  poolType === 'buyIn'
                    ? 'bg-gradient-to-b from-[#FF4F72] to-[#E11D48] text-white shadow-[0_3px_0_#9F1239]'
                    : 'text-[#6D4759] hover:text-[#241022]'
                }`}
              >
                <Swords className="w-3.5 h-3.5" />
                <span>P2P BUY-IN</span>
              </button>
              <button
                type="button"
                data-pool-mode="sponsored"
                onClick={() => {
                  sounds.playPickup();
                  setPoolType('sponsored');
                }}
                className={`h-[42px] rounded-[16px] font-comfortaa font-extrabold text-xs tracking-wide flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  poolType === 'sponsored'
                    ? 'bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-[0_3px_0_#065F46]'
                    : 'text-[#6D4759] hover:text-emerald-700'
                }`}
              >
                <SponsorGiftIcon className="w-3.5 h-3.5" />
                <span>{language === 'id' ? 'SPONSOR (GRATIS)' : 'SPONSORED (FREE)'}</span>
              </button>
            </div>

            {/* PLAYER COUNT + QUICK PRESETS */}
            <div className="w-full bg-[#FFF5F8] border border-[#FBCFE0] rounded-[24px] p-3.5">
              <div className="w-full flex items-center justify-between text-[11px] font-comfortaa font-bold uppercase tracking-wider text-[#795B6B] px-1">
                <span className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#E11D48]" />
                  <span>{language === 'id' ? 'JUMLAH PEMAIN' : 'PLAYER COUNT'}</span>
                </span>
                <span className="font-mono text-[10px] text-[#885167] bg-white px-2 py-0.5 rounded-full border border-[#FBCFE0]">
                  2–24P
                </span>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2.5 w-full">
                <button
                  type="button"
                  onClick={handleMinus}
                  className="w-14 h-[46px] rounded-[16px] bg-white border border-[#FBCFE0] border-b-4 border-b-[#F7B6CA] text-[#241022] font-black text-2xl flex items-center justify-center shadow-xs cursor-pointer hover:bg-pink-50 active:translate-y-0.5 active:border-b-2 transition-all select-none"
                >
                  −
                </button>

                <div className="flex-1 h-[46px] rounded-[16px] bg-white border border-[#FBCFE0] text-[#241022] font-fredoka font-bold text-[28px] flex items-center justify-center shadow-[inset_0_2px_5px_rgba(255,180,200,0.2)] select-none">
                  {playerCount}
                </div>

                <button
                  type="button"
                  onClick={handlePlus}
                  className="w-14 h-[46px] rounded-[16px] bg-white border border-[#FBCFE0] border-b-4 border-b-[#F7B6CA] text-[#241022] font-black text-2xl flex items-center justify-center shadow-xs cursor-pointer hover:bg-pink-50 active:translate-y-0.5 active:border-b-2 transition-all select-none"
                >
                  +
                </button>
              </div>

              {/* 1-Click Preset Chips */}
              <div className="grid grid-cols-4 gap-1.5 mt-2.5">
                {PLAYER_PRESETS.map((preset) => {
                  const active = playerCount === preset.count;
                  return (
                    <button
                      key={preset.count}
                      type="button"
                      data-player-preset={preset.count}
                      onClick={() => {
                        sounds.playPickup();
                        setPlayerCount(preset.count);
                      }}
                      className={`h-7 rounded-full text-[11px] font-comfortaa font-extrabold transition-all cursor-pointer active:scale-95 ${
                        active
                          ? 'bg-[#241022] text-white shadow-xs'
                          : 'bg-white text-[#6D4759] border border-[#FBCFE0] hover:bg-pink-50'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ENTRY FEE / SPONSOR POT */}
            <div className="w-full text-left mt-3.5">
              <span className="text-[11px] font-comfortaa font-bold uppercase tracking-wider text-[#795B6B] block mb-2 px-1">
                {poolType === 'sponsored'
                  ? language === 'id'
                    ? 'BOUNTY SPONSOR (MON) • TIKET GRATIS'
                    : 'SPONSOR BOUNTY (MON) • FREE ENTRY'
                  : language === 'id'
                  ? 'TIKET MASUK (MON)'
                  : 'ENTRY FEE (MON)'}
              </span>

              <div className="grid grid-cols-4 gap-2 w-full">
                {ENTRY_FEE_PRESETS.map((fee) => {
                  const isSelected = poolType === 'sponsored' ? sponsorPot === fee : entryFee === fee;
                  return (
                    <button
                      key={fee}
                      type="button"
                      onClick={() => {
                        sounds.playPickup();
                        if (poolType === 'sponsored') setSponsorPot(fee);
                        else setEntryFee(fee);
                      }}
                      className={`h-[44px] rounded-[16px] font-comfortaa font-extrabold text-sm sm:text-base flex items-center justify-center transition-all cursor-pointer active:translate-y-0.5 ${
                        isSelected
                          ? poolType === 'sponsored'
                            ? 'bg-gradient-to-b from-emerald-500 to-emerald-600 text-white border-b-4 border-emerald-800 shadow-xs'
                            : 'bg-gradient-to-b from-[#FF4F72] to-[#E11D48] text-white border-b-4 border-[#9F1239] shadow-xs'
                          : 'bg-white border border-[#FBCFE0] border-b-2 text-[#241022] hover:bg-pink-50'
                      }`}
                    >
                      {fee}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* WINNER SCHEME */}
            <div className="w-full text-left mt-3.5">
              <span className="text-[11px] font-comfortaa font-bold uppercase tracking-wider text-[#795B6B] block mb-2 px-1">
                {language === 'id' ? 'SKEMA PEMENANG' : 'WINNER SCHEME'}
              </span>

              <div className="grid grid-cols-2 gap-2.5 w-full">
                {(['1 WINNER', '3 WINNER'] as const).map((scheme) => {
                  const isSelected = winnerScheme === scheme;
                  return (
                    <button
                      key={scheme}
                      type="button"
                      onClick={() => {
                        sounds.playPickup();
                        setWinnerScheme(scheme);
                      }}
                      className={`h-[46px] rounded-[16px] font-comfortaa font-extrabold text-sm tracking-wide flex items-center justify-center transition-all cursor-pointer active:translate-y-0.5 ${
                        isSelected
                          ? isSponsored
                            ? 'bg-gradient-to-b from-emerald-500 to-emerald-600 text-white border-b-4 border-emerald-800 shadow-xs'
                            : 'bg-gradient-to-b from-[#FF4F72] to-[#E11D48] text-white border-b-4 border-[#9F1239] shadow-xs'
                          : 'bg-white border border-[#FBCFE0] border-b-2 text-[#241022] hover:bg-pink-50'
                      }`}
                    >
                      {scheme}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* VISUAL PRIZE TICKET + REFUNDABLE SESSION GAS DISCLOSURE */}
            <div className="w-full mt-3.5 p-3 rounded-[22px] bg-gradient-to-b from-[#FFF7FA] to-[#FFF0F5] border border-[#FBCFE0] text-left">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-comfortaa font-extrabold uppercase text-[#795B6B]">
                  <TrophyBadgeIcon className="w-4 h-4 flex-shrink-0" />
                  <span>{language === 'id' ? 'Estimasi Total Pot' : 'Estimated Pool'}</span>
                </span>
                <span className="font-fredoka font-bold text-base text-[#D81B60]">
                  {estimatedTotalPot.toFixed(2)} MON
                </span>
              </div>

              {/* Mini Visual Split Bar */}
              <div className="w-full h-2.5 rounded-full bg-white border border-[#FBCFE0] overflow-hidden flex mt-2 mb-1.5">
                {winnerScheme === '1 WINNER' ? (
                  <div className="h-full bg-gradient-to-r from-[#FBBF24] to-[#F59E0B] w-[95%]" />
                ) : isTwoPlayerPodium ? (
                  <>
                    <div className="h-full bg-gradient-to-r from-[#FBBF24] to-[#F59E0B] w-[75%]" />
                    <div className="h-full bg-gradient-to-r from-[#38BDF8] to-[#0284C7] w-[20%]" />
                  </>
                ) : (
                  <>
                    <div className="h-full bg-gradient-to-r from-[#FBBF24] to-[#F59E0B] w-[65%]" />
                    <div className="h-full bg-gradient-to-r from-[#38BDF8] to-[#0284C7] w-[20%]" />
                    <div className="h-full bg-gradient-to-r from-[#FF758F] to-[#E11D48] w-[10%]" />
                  </>
                )}
              </div>

              <span className="text-[11px] font-bold text-[#3B1F2D] block truncate">{payoutSummary}</span>
              <span className="text-[10px] font-semibold text-[#7D596B] block mt-1 leading-snug">
                {language === 'id'
                  ? 'Isi otomatis +0.25 MON gas Session Key bila saldo gas rendah (100% bisa ditarik kembali).'
                  : 'Auto-tops +0.25 MON Session Key gas if low (100% sweepable back anytime).'}
              </span>
            </div>

            <div className="w-full mt-4">
              <button
                type="submit"
                data-create-arena-submit
                className={`shine-sweep w-full h-[54px] rounded-[22px] text-white border-b-[5px] hover:brightness-105 active:translate-y-1 active:border-b-[2px] transition-all flex items-center justify-center cursor-pointer font-comfortaa font-black text-base sm:text-lg tracking-wider uppercase ${
                  isSponsored
                    ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 border-emerald-800 shadow-[0_12px_26px_rgba(16,185,129,0.34)]'
                    : 'bg-gradient-to-r from-[#FF5577] via-[#FF3B66] to-[#E11D48] border-[#A81136] shadow-[0_12px_26px_rgba(225,29,72,0.34)]'
                }`}
              >
                MAKE ARENA
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
