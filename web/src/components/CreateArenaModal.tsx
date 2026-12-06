import React, { useState, useEffect } from 'react';
import { X, Swords, Gift, Sparkles, Trophy, Users } from 'lucide-react';
import { useLanguage } from '../locales/LanguageContext';
import { sounds } from '../engine/audio';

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

  // Close on Escape key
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

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#241022]/50 backdrop-blur-sm animate-fadeIn select-none font-quicksand"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[380px] sm:max-w-[405px] flex flex-col items-center animate-modal-pop"
      >
        {/* Playful Animated Bunny Ears Crest */}
        <div className="absolute -top-6 left-0 right-0 flex items-center justify-center gap-6 pointer-events-none z-0">
          <div className="w-7 h-10 rounded-t-full bg-white border-2 border-[#FF758F] shadow-xs flex items-center justify-center pt-2 animate-ear-left origin-bottom">
            <div className="w-3.5 h-6 rounded-t-full bg-[#FF8DA1]/55" />
          </div>
          <div className="w-7 h-10 rounded-t-full bg-white border-2 border-[#FF758F] shadow-xs flex items-center justify-center pt-2 animate-ear-right origin-bottom">
            <div className="w-3.5 h-6 rounded-t-full bg-[#FF8DA1]/55" />
          </div>
        </div>

        {/* Main Claymorphic Modal Card */}
        <div className="clay-card relative z-10 w-full rounded-[38px] sm:rounded-[42px] px-5 pt-7 pb-6 sm:px-7 sm:pt-8 sm:pb-7 flex flex-col items-center text-center text-[#241022] max-h-[92dvh] overflow-y-auto scrollbar-none">
          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-[#FFF0F4] hover:bg-pink-100 border border-[#FBCFE8] flex items-center justify-center text-[#846875] hover:text-[#FF3366] active:scale-95 transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Header Badge + Title */}
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-pink-100 text-[#D81B60] text-[10px] font-comfortaa font-extrabold uppercase tracking-wider mb-1.5">
            <Sparkles className="w-3 h-3" />
            <span>{language === 'id' ? 'MONAD ON-CHAIN ARENA' : 'MONAD ON-CHAIN ARENA'}</span>
          </span>
          <h2 className="font-fredoka font-bold text-[26px] sm:text-[28px] text-[#241022] tracking-tight uppercase leading-none">
            CREATE AN ARENA
          </h2>
          <p className="font-quicksand font-semibold text-xs sm:text-sm text-[#6D4759] mt-1 mb-4">
            {language === 'id' ? 'Atur Mode Pool, Pemain & Skema Hadiah' : 'Set Pool Mode, Players & Prize Split'}
          </p>

          <form onSubmit={handleSubmit} className="w-full flex flex-col">
            {/* SECTION 0: POOL MODE (P2P BUY-IN vs SPONSORED FREE ENTRY) */}
            <div className="w-full p-1 rounded-[22px] bg-[#FFEBF1] border border-[#FCD2DF] grid grid-cols-2 gap-1.5 mb-3.5">
              <button
                type="button"
                data-pool-mode="buyIn"
                onClick={() => {
                  sounds.playPickup();
                  setPoolType('buyIn');
                }}
                className={`h-[42px] rounded-[18px] font-comfortaa font-extrabold text-xs tracking-wide flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  poolType === 'buyIn'
                    ? 'bg-gradient-to-r from-[#FF5E7C] to-[#FF3B66] text-white shadow-sm'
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
                className={`h-[42px] rounded-[18px] font-comfortaa font-extrabold text-xs tracking-wide flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  poolType === 'sponsored'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-sm'
                    : 'text-[#6D4759] hover:text-emerald-700'
                }`}
              >
                <Gift className="w-3.5 h-3.5" />
                <span>{language === 'id' ? 'SPONSOR (GRATIS)' : 'SPONSORED (FREE)'}</span>
              </button>
            </div>

            {/* SECTION 1: PLAYER COUNT STEPPER */}
            <div className="w-full bg-[#FFEBF1] border border-[#FCD2DF] rounded-[26px] p-3.5">
              <div className="w-full flex items-center justify-between text-[11px] font-comfortaa font-bold uppercase tracking-wider text-[#795B6B] px-1">
                <span className="flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-[#FF4366]" />
                  <span>PLAYER COUNT</span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white/80 text-[#D81B60] text-[10px]">
                  {playerCount === 2 ? '1v1 DUEL' : `${playerCount}P ROYALE`} • MAX 24
                </span>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2.5 w-full">
                <button
                  type="button"
                  onClick={handleMinus}
                  className="w-14 h-[46px] rounded-[18px] bg-white border-b-4 border-[#FBCFE8] text-[#241022] font-black text-2xl flex items-center justify-center shadow-xs cursor-pointer hover:bg-pink-50 active:translate-y-0.5 active:border-b-2 transition-all select-none"
                >
                  −
                </button>

                <div className="flex-1 h-[46px] rounded-[18px] bg-white border border-[#FBCFE8] text-[#241022] font-fredoka font-bold text-[28px] flex items-center justify-center shadow-inner select-none">
                  {playerCount}
                </div>

                <button
                  type="button"
                  onClick={handlePlus}
                  className="w-14 h-[46px] rounded-[18px] bg-white border-b-4 border-[#FBCFE8] text-[#241022] font-black text-2xl flex items-center justify-center shadow-xs cursor-pointer hover:bg-pink-50 active:translate-y-0.5 active:border-b-2 transition-all select-none"
                >
                  +
                </button>
              </div>
            </div>

            {/* SECTION 2: ENTRY FEE (BUY-IN) OR SPONSOR BOUNTY POT */}
            <div className="w-full text-left mt-3.5">
              <span className="text-[11px] font-comfortaa font-bold uppercase tracking-wider text-[#795B6B] block mb-2 px-1">
                {poolType === 'sponsored'
                  ? language === 'id'
                    ? 'SPONSOR BOUNTY POT (MON) • TIKET GRATIS'
                    : 'SPONSOR BOUNTY POT (MON) • FREE ENTRY'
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
                      className={`h-[44px] rounded-[18px] font-comfortaa font-extrabold text-sm sm:text-base flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
                        isSelected
                          ? poolType === 'sponsored'
                            ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-white border-b-4 border-emerald-800 shadow-sm'
                            : 'bg-gradient-to-b from-[#FF5E7C] to-[#F42553] text-white border-b-4 border-[#B9123B] shadow-sm'
                          : 'bg-white border-2 border-[#FCD2DF] text-[#241022] hover:bg-pink-50'
                      }`}
                    >
                      {fee}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* SECTION 3: WINNER SCHEME */}
            <div className="w-full text-left mt-3.5">
              <span className="text-[11px] font-comfortaa font-bold uppercase tracking-wider text-[#795B6B] block mb-2 px-1">
                WINNER SCHEME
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
                      className={`h-[46px] rounded-[18px] font-comfortaa font-extrabold text-sm tracking-wide flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
                        isSelected
                          ? 'bg-gradient-to-b from-[#FF5E7C] to-[#F42553] text-white border-b-4 border-[#B9123B] shadow-sm'
                          : 'bg-white border-2 border-[#FCD2DF] text-[#241022] hover:bg-pink-50'
                      }`}
                    >
                      {scheme}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* LIVE PRIZE POOL & PAYOUT BREAKDOWN PREVIEW */}
            <div className="w-full mt-3.5 p-2.5 rounded-2xl bg-[#FFF4F7] border border-[#FFD4E2] flex items-center justify-between gap-2 text-left">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center flex-shrink-0">
                  <Trophy className="w-4 h-4" />
                </span>
                <div className="min-w-0 leading-tight">
                  <span className="text-[10px] font-comfortaa font-extrabold uppercase text-[#795B6B] block">
                    {language === 'id' ? 'Estimasi Total Pot' : 'Estimated Pool'}:{' '}
                    <strong className="text-[#D81B60]">{estimatedTotalPot.toFixed(2)} MON</strong>
                  </span>
                  <span className="text-[10px] font-bold text-[#3B1F2D] block truncate">{payoutSummary}</span>
                </div>
              </div>
            </div>

            {/* PRIMARY ACTION BUTTON: MAKE ARENA */}
            <div className="w-full mt-4">
              <button
                type="submit"
                className="shine-sweep w-full h-[56px] rounded-[24px] bg-gradient-to-r from-[#FF5E7C] via-[#FF3B66] to-[#E11D48] text-white border-b-[6px] border-[#B9123B] shadow-[0_14px_30px_rgba(255,59,102,0.4)] hover:brightness-105 active:translate-y-1 active:border-b-[2px] transition-all flex items-center justify-center cursor-pointer font-comfortaa font-black text-lg sm:text-xl tracking-wider uppercase"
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
