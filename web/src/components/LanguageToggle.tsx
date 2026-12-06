import React from 'react';
import { useLanguage } from '../locales/LanguageContext';

export const LanguageToggle: React.FC = () => {
  const { language, setLanguage } = useLanguage();

  return (
    <div className="flex items-center rounded-full bg-[#FFF2F6] border border-[#FBCFE8] p-0.5 text-[11px] font-bold shadow-inner select-none">
      <button
        type="button"
        onClick={() => setLanguage('id')}
        className={`px-2.5 py-0.5 rounded-full transition-all duration-200 font-comfortaa font-extrabold cursor-pointer ${
          language === 'id'
            ? 'bg-gradient-to-r from-[#FF5E7C] to-[#FF3B66] text-white shadow-xs'
            : 'text-[#7A5463] hover:text-[#241022]'
        }`}
        title="Bahasa Indonesia"
      >
        ID
      </button>
      <button
        type="button"
        onClick={() => setLanguage('en')}
        className={`px-2.5 py-0.5 rounded-full transition-all duration-200 font-comfortaa font-extrabold cursor-pointer ${
          language === 'en'
            ? 'bg-gradient-to-r from-[#FF5E7C] to-[#FF3B66] text-white shadow-xs'
            : 'text-[#7A5463] hover:text-[#241022]'
        }`}
        title="English"
      >
        EN
      </button>
    </div>
  );
};
