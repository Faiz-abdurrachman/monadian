import React from 'react';
import { Play, RotateCcw, Home } from 'lucide-react';
import { useLanguage } from '../locales/LanguageContext';
import { TrophyBadgeIcon } from './MonadianIcons';
import { MonaBunnyMascot } from './MonaBunnyMascot';

interface GamePauseModalProps {
  isOpen: boolean;
  score: number;
  bestScore?: number;
  isMuted?: boolean;
  onResume: () => void;
  onRestart: () => void;
  onBackToLobby: () => void;
  onToggleMute?: () => void;
}

export const GamePauseModal: React.FC<GamePauseModalProps> = ({
  isOpen,
  score,
  bestScore = 14850,
  onResume,
  onRestart,
  onBackToLobby,
}) => {
  const { language } = useLanguage();

  if (!isOpen) return null;

  return (
    <div
      onClick={onResume}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#241022]/52 backdrop-blur-sm animate-fadeIn select-none font-quicksand"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[344px] sm:max-w-[372px] flex flex-col items-center animate-modal-pop"
      >
        <div className="absolute -top-6 left-0 right-0 flex items-center justify-center gap-6 pointer-events-none z-0">
          <div className="w-8 h-11 rounded-t-full bg-white border-2 border-[#FF758F] shadow-xs flex items-center justify-center pt-2 animate-ear-left origin-bottom">
            <div className="w-4 h-6 rounded-t-full bg-[#FF8DA1]/60" />
          </div>
          <div className="w-8 h-11 rounded-t-full bg-white border-2 border-[#FF758F] shadow-xs flex items-center justify-center pt-2 animate-ear-right origin-bottom">
            <div className="w-4 h-6 rounded-t-full bg-[#FF8DA1]/60" />
          </div>
        </div>

        <div className="clay-card relative z-10 w-full rounded-[34px] sm:rounded-[38px] pt-6 pb-7 px-6 sm:pt-7 sm:pb-8 sm:px-7 flex flex-col items-center text-center text-[#241022] ring-2 ring-white/80">
          <div className="mb-1.5">
            <MonaBunnyMascot mood="idle" size={56} showAura={true} />
          </div>

          <h2 className="font-fredoka font-bold text-[25px] sm:text-[28px] text-[#241022] tracking-tight uppercase leading-none mb-3.5">
            {language === 'id' ? 'GAME DIJEDA' : 'GAME PAUSED'}
          </h2>

          <div className="flex items-center justify-center gap-2 sm:gap-2.5 w-full">
            <div className="flex-1 bg-[#FFF0F4] border border-[#FBCFE0] rounded-full py-1.5 px-3.5 flex items-center justify-center gap-1.5">
              <span className="text-[11px] font-comfortaa font-bold uppercase tracking-wider text-[#795B6B]">
                SCORE
              </span>
              <span className="font-comfortaa font-extrabold text-sm sm:text-base text-[#E11D48] tracking-tight">
                {score.toLocaleString()}
              </span>
            </div>

            <div className="flex-1 bg-gradient-to-b from-[#FFFDF2] to-[#FEF3C7] border border-[#FDE047] rounded-full py-1.5 px-3.5 flex items-center justify-center gap-1.5">
              <TrophyBadgeIcon className="w-4 h-4 flex-shrink-0" />
              <span className="text-[11px] font-comfortaa font-bold uppercase tracking-wider text-[#B45309]">
                BEST
              </span>
              <span className="font-comfortaa font-extrabold text-sm sm:text-base text-[#241022] tracking-tight">
                {Math.max(score, bestScore).toLocaleString()}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onResume}
            className="shine-sweep w-full h-14 sm:h-[56px] rounded-[22px] bg-gradient-to-r from-[#FF5577] via-[#FF3B66] to-[#E11D48] text-white border-b-[5px] border-[#A81136] shadow-[0_12px_26px_rgba(225,29,72,0.34)] hover:brightness-105 active:translate-y-1 active:border-b-[2px] transition-all flex items-center justify-center gap-2 cursor-pointer font-comfortaa font-black text-base sm:text-lg tracking-wider uppercase mt-5 mb-3 select-none"
          >
            <Play className="w-5 h-5 fill-white ml-0.5" />
            <span>{language === 'id' ? 'LANJUTKAN' : 'RESUME'}</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full h-12 rounded-[20px] bg-[#FFF0F4] hover:bg-pink-100/80 border border-[#FBCFE0] border-b-2 text-[#9D174D] active:translate-y-0.5 transition-all flex items-center justify-center gap-2 cursor-pointer font-comfortaa font-bold text-sm tracking-wider uppercase mb-3.5 select-none"
          >
            <RotateCcw className="w-4 h-4 stroke-[2.5]" />
            <span>{language === 'id' ? 'ULANGI PERMAINAN' : 'RESTART RUN'}</span>
          </button>

          <button
            type="button"
            onClick={onBackToLobby}
            className="text-[#4A2E3B] hover:text-[#E11D48] font-comfortaa font-bold text-xs sm:text-sm tracking-wider uppercase flex items-center justify-center gap-1.5 transition-all cursor-pointer select-none py-1"
          >
            <Home className="w-4 h-4 stroke-[2.2]" />
            <span>{language === 'id' ? 'KEMBALI KE LOBI' : 'BACK TO LOBBY'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
