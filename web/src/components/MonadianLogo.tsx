import React, { useId } from 'react';

interface MonadianLogoMarkProps {
  size?: number;
  className?: string;
}

/**
 * Monadian Seamless M-Ear Bunny Emblem (Transparent Vector Mark).
 * Two tall rounded rabbit ears form a bold "M" crest without any square background box,
 * blending directly into light sakura and dark plum surfaces alike.
 */
export const MonadianLogoMark: React.FC<MonadianLogoMarkProps> = ({
  size = 34,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `monadian-ear-grad-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`flex-shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="16" y1="6" x2="48" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF6B8B" />
          <stop offset="55%" stopColor="#FF3B66" />
          <stop offset="100%" stopColor="#D81B60" />
        </linearGradient>
      </defs>

      {/* Seamless sculpted M-Ear bunny silhouette (no square box background) */}
      <path
        d="M12.5 36.8V16.8C12.5 9.6 18 4.8 23.8 4.8C28.1 4.8 30.9 7.6 32 11.8C33.1 7.6 35.9 4.8 40.2 4.8C46 4.8 51.5 9.6 51.5 16.8V36.8C51.5 49.4 43.4 59.2 32 59.2C20.6 59.2 12.5 49.4 12.5 36.8Z"
        fill={`url(#${gradId})`}
        stroke="#BE123C"
        strokeOpacity="0.32"
        strokeWidth="1.4"
      />

      {/* Crisp twin inner ear cutouts accentuating the M monogram */}
      <path
        d="M17.2 30.2V17.4C17.2 12.6 20.1 9.6 23.4 9.6C26.3 9.6 28.5 12.3 28.5 17.4V30.2H17.2Z"
        fill="#FFF8FA"
      />
      <path
        d="M35.5 30.2V17.4C35.5 12.3 37.7 9.6 40.6 9.6C43.9 9.6 46.8 12.6 46.8 17.4V30.2H35.5Z"
        fill="#FFF8FA"
      />

      {/* Rose inner ear cores */}
      <rect x="20.2" y="13" width="5.2" height="14.2" rx="2.6" fill="#FF4D79" />
      <rect x="38.6" y="13" width="5.2" height="14.2" rx="2.6" fill="#FF4D79" />

      {/* Warm ivory sculpted bunny face */}
      <ellipse cx="32" cy="42.4" rx="15.8" ry="13.2" fill="#FFFFFF" />

      {/* Subtle warm cheek blushes */}
      <ellipse cx="20.4" cy="44.2" rx="2.8" ry="1.8" fill="#FF9EB5" fillOpacity="0.55" />
      <ellipse cx="43.6" cy="44.2" rx="2.8" ry="1.8" fill="#FF9EB5" fillOpacity="0.55" />

      {/* Symmetrical glossy plum eyes */}
      <rect x="23.4" y="36.8" width="4.4" height="6.8" rx="2.2" fill="#241022" />
      <rect x="36.2" y="36.8" width="4.4" height="6.8" rx="2.2" fill="#241022" />
      <circle cx="26.1" cy="38.7" r="1.15" fill="#FFFFFF" />
      <circle cx="38.9" cy="38.7" r="1.15" fill="#FFFFFF" />

      {/* Berry geometric nose & warm smile */}
      <path
        d="M28.8 44.3C28.8 43.2 29.8 42.6 32 42.6C34.2 42.6 35.2 43.2 35.2 44.3C35.2 45.6 33.4 47.1 32 47.1C30.6 47.1 28.8 45.6 28.8 44.3Z"
        fill="#FF3B66"
      />
      <path
        d="M26.6 48.7C27.8 50.4 30.3 50.8 32 48.8C33.7 50.8 36.2 50.4 37.4 48.7"
        stroke="#241022"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

interface MonadianBrandLockupProps {
  size?: number;
  textClassName?: string;
}

export const MonadianBrandLockup: React.FC<MonadianBrandLockupProps> = ({
  size = 36,
  textClassName = 'text-xl sm:text-[22px]',
}) => (
  <span className="inline-flex items-center gap-2 select-none">
    <MonadianLogoMark
      size={size}
      className="drop-shadow-[0_3px_8px_rgba(225,29,72,0.22)]"
    />
    <span className={`font-fredoka font-bold tracking-tight leading-none text-[#241022] ${textClassName}`}>
      Monadian
    </span>
  </span>
);
