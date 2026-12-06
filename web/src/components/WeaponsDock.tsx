import React from 'react';
import { Crosshair } from 'lucide-react';
import { useLanguage } from '../locales/LanguageContext';
import {
  ManaBoltIcon,
  GlitchGemIcon,
  ToxicCubeIcon,
  FrostShardIcon,
} from './MonadianIcons';

interface WeaponsDockProps {
  mana: number;
  onFireGlitchStone: () => void;
  onFireToxicHand: () => void;
  onFireFrostLock: () => void;
  targetName: string;
  disabled?: boolean;
}

export const WeaponsDock: React.FC<WeaponsDockProps> = ({
  mana,
  onFireGlitchStone,
  onFireToxicHand,
  onFireFrostLock,
  targetName,
  disabled = false,
}) => {
  const { t } = useLanguage();

  return (
    <div className="clay-card w-full max-w-[390px] mx-auto flex flex-col gap-1.5 px-3 py-2 rounded-[26px] select-none font-quicksand">
      <div className="flex justify-between items-center px-1 text-[9px] font-comfortaa font-bold">
        <span className="text-[#574144] uppercase tracking-wider inline-flex items-center gap-1">
          <ManaBoltIcon className="w-3 h-3 text-[#E11D48]" />
          <span>{t.weapons.title}</span>
        </span>
        <span className="text-[#E11D48] bg-pink-50 border border-pink-200/60 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
          <Crosshair className="w-2.5 h-2.5" />
          <span>{targetName}</span>
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <button
          data-weapon-type="glitch"
          onClick={onFireGlitchStone}
          disabled={disabled || mana < 30}
          title={!disabled && mana >= 30 ? t.weapons.glitchDesc : t.weapons.insufficientMana}
          className={`flex items-center justify-center gap-1.5 h-10 rounded-full transition-all duration-150 px-2 ${
            !disabled && mana >= 30
              ? 'shine-sweep bg-gradient-to-b from-[#7DD3FC] via-[#38BDF8] to-[#0284C7] text-white shadow-[0_3px_0_0_#0369A1,0_6px_14px_rgba(2,132,199,0.35)] active:translate-y-0.5 active:shadow-[0_1px_0_0_#0369A1] cursor-pointer font-bold'
              : 'bg-pink-50/70 border border-pink-200/60 text-[#574144] opacity-60 cursor-not-allowed'
          }`}
        >
          <GlitchGemIcon className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="text-[10px] font-comfortaa font-bold truncate">{t.weapons.glitchName}</span>
          <span className="text-[8.5px] font-mono font-bold opacity-90">30</span>
        </button>

        <button
          data-weapon-type="toxic"
          onClick={onFireToxicHand}
          disabled={disabled || mana < 60}
          title={!disabled && mana >= 60 ? t.weapons.toxicDesc : t.weapons.insufficientMana}
          className={`flex items-center justify-center gap-1.5 h-10 rounded-full transition-all duration-150 px-2 ${
            !disabled && mana >= 60
              ? 'shine-sweep bg-gradient-to-b from-[#FF758F] via-[#FA436C] to-[#E11D48] text-white shadow-[0_3px_0_0_#9F1239,0_6px_14px_rgba(225,29,72,0.35)] active:translate-y-0.5 active:shadow-[0_1px_0_0_#9F1239] cursor-pointer font-bold'
              : 'bg-pink-50/70 border border-pink-200/60 text-[#574144] opacity-60 cursor-not-allowed'
          }`}
        >
          <ToxicCubeIcon className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="text-[10px] font-comfortaa font-bold truncate">{t.weapons.toxicName}</span>
          <span className="text-[8.5px] font-mono font-bold opacity-90">60</span>
        </button>

        <button
          data-weapon-type="frost"
          onClick={onFireFrostLock}
          disabled={disabled || mana < 100}
          title={!disabled && mana >= 100 ? t.weapons.frostDesc : t.weapons.insufficientMana}
          className={`flex items-center justify-center gap-1.5 h-10 rounded-full transition-all duration-150 px-2 ${
            !disabled && mana >= 100
              ? 'shine-sweep bg-gradient-to-b from-[#C4B5FD] via-[#818CF8] to-[#4F46E5] text-white shadow-[0_3px_0_0_#3730A3,0_6px_14px_rgba(79,70,229,0.35)] active:translate-y-0.5 active:shadow-[0_1px_0_0_#3730A3] cursor-pointer font-bold'
              : 'bg-pink-50/70 border border-pink-200/60 text-[#574144] opacity-60 cursor-not-allowed'
          }`}
        >
          <FrostShardIcon className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="text-[10px] font-comfortaa font-bold truncate">{t.weapons.frostName}</span>
          <span className="text-[8.5px] font-mono font-bold opacity-90">100</span>
        </button>
      </div>
    </div>
  );
};
