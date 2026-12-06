import React from 'react';
import { X, Hand, Zap, Target, Presentation, QrCode } from 'lucide-react';
import { useLanguage } from '../locales/LanguageContext';
import { MonadianLogoMark } from './MonadianLogo';

interface HowToPlayModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenPitchDeck?: () => void;
  onOpenQr?: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({
  isOpen,
  onClose,
  onOpenPitchDeck,
  onOpenQr,
}) => {
  const { t, language } = useLanguage();
  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#241022]/50 backdrop-blur-sm animate-fadeIn select-none font-quicksand text-[#241022]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="clay-card animate-modal-pop relative w-full max-w-md rounded-[34px] p-5 flex flex-col items-center"
      >
        <div className="absolute -top-6 w-32 flex items-center justify-between px-2 pointer-events-none z-0">
          <div className="w-7 h-10 rounded-t-full bg-white border-2 border-[#FF758F] shadow-xs flex items-center justify-center pt-2">
            <div className="w-3.5 h-6 rounded-t-full bg-[#FF8DA1]/55" />
          </div>
          <div className="w-7 h-10 rounded-t-full bg-white border-2 border-[#FF758F] shadow-xs flex items-center justify-center pt-2">
            <div className="w-3.5 h-6 rounded-t-full bg-[#FF8DA1]/55" />
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-full bg-white border border-[#FBCFE0] text-[#6D4759] hover:text-[#E11D48] transition-all cursor-pointer z-10"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center justify-center gap-2 mb-1 px-8 text-center relative z-10">
          <MonadianLogoMark size={26} className="rounded-lg" />
          <h3 className="font-fredoka font-bold text-base sm:text-lg text-[#241022] tracking-tight">
            {t.howToPlay.title}
          </h3>
        </div>
        <p className="text-[11px] font-comfortaa font-bold text-[#E11D48] text-center mb-4">
          {t.howToPlay.subtitle}
        </p>

        <div className="w-full space-y-2.5 mb-5 text-xs">
          <div className="p-3 rounded-2xl bg-white border border-[#FBCFE0] flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-pink-100 flex items-center justify-center flex-shrink-0 text-[#E11D48]">
              <Hand className="w-4 h-4" />
            </div>
            <div>
              <span className="font-comfortaa font-bold text-xs text-[#241022] block mb-0.5">
                {t.howToPlay.step1Title}
              </span>
              <p className="text-[11px] text-[#574144] leading-relaxed">
                {t.howToPlay.step1Desc}
              </p>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-white border border-[#FBCFE0] flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center flex-shrink-0 text-amber-700">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <span className="font-comfortaa font-bold text-xs text-[#241022] block mb-0.5">
                {t.howToPlay.step2Title}
              </span>
              <p className="text-[11px] text-[#574144] leading-relaxed">
                {t.howToPlay.step2Desc}
              </p>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-white border border-[#FBCFE0] flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-rose-100 flex items-center justify-center flex-shrink-0 text-[#E11D48]">
              <Target className="w-4 h-4" />
            </div>
            <div>
              <span className="font-comfortaa font-bold text-xs text-[#241022] block mb-0.5">
                {t.howToPlay.step3Title}
              </span>
              <p className="text-[11px] text-[#574144] leading-relaxed">
                {t.howToPlay.step3Desc}
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="shine-sweep w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#FF5577] to-[#E11D48] text-white font-comfortaa font-bold text-xs tracking-wider shadow-[0_6px_18px_rgba(225,29,72,0.3)] hover:brightness-105 active:translate-y-0.5 transition-all flex items-center justify-center gap-2 cursor-pointer mb-2"
        >
          <span>{t.howToPlay.gotItBtn}</span>
        </button>

        {(onOpenPitchDeck || onOpenQr) && (
          <div className="w-full flex items-center justify-center gap-2 pt-2 border-t border-pink-100">
            {onOpenPitchDeck && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPitchDeck();
                }}
                className="flex-1 py-1.5 px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[10.5px] font-comfortaa font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Presentation className="w-3.5 h-3.5" />
                <span>{language === 'id' ? 'Slide Pitch Deck' : 'Pitch Deck'}</span>
              </button>
            )}
            {onOpenQr && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenQr();
                }}
                className="flex-1 py-1.5 px-2.5 rounded-xl bg-pink-50 hover:bg-pink-100 border border-pink-200 text-[#E11D48] text-[10.5px] font-comfortaa font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>{language === 'id' ? 'QR Panggung' : 'Stage QR'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
