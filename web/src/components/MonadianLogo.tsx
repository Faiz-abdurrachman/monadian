import React from 'react';

interface MonadianLogoMarkProps {
  size?: number;
  className?: string;
}

/**
 * Monadian Premium M-Ear Bunny Crest (Custom Vector Brand Emblem).
 * Two tall rounded rabbit ears form a bold "M" monogram inside a deep plum squircle.
 */
export const MonadianLogoMark: React.FC<MonadianLogoMarkProps> = ({
  size = 34,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`flex-shrink-0 ${className}`}
    aria-hidden="true"
  >
    {/* Deep plum luxury squircle */}
    <rect x="2" y="2" width="60" height="60" rx="18" fill="#241022" />
    <rect
      x="3"
      y="3"
      width="58"
      height="58"
      rx="17"
      stroke="#FF4D79"
      strokeOpacity="0.28"
      strokeWidth="1.5"
    />

    {/* Outer crimson-rose M-ear silhouette & cheek cradle */}
    <path
      d="M17.5 34.5V19.5C17.5 13.7 21.8 10 26.2 10C29.4 10 31.3 12.1 32 15.2C32.7 12.1 34.6 10 37.8 10C42.2 10 46.5 13.7 46.5 19.5V34.5C46.5 44.4 40.4 52 32 52C23.6 52 17.5 44.4 17.5 34.5Z"
      fill="#FF3B66"
    />

    {/* Ivory inner ear outlines forming crisp twin M arches */}
    <path
      d="M21 29.5V19.6C21 15.8 23.4 13.5 25.8 13.5C28 13.5 29.6 15.6 29.6 19.6V29.5H21Z"
      fill="#FFF7F9"
    />
    <path
      d="M34.4 29.5V19.6C34.4 15.6 36 13.5 38.2 13.5C40.6 13.5 43 15.8 43 19.6V29.5H34.4Z"
      fill="#FFF7F9"
    />

    {/* Crimson inner ear cores */}
    <rect x="23.2" y="16" width="4.2" height="11.5" rx="2.1" fill="#FF3B66" />
    <rect x="36.6" y="16" width="4.2" height="11.5" rx="2.1" fill="#FF3B66" />

    {/* Warm ivory sculpted bunny face */}
    <ellipse cx="32" cy="39.2" rx="12.2" ry="10.4" fill="#FFF7F9" />

    {/* Minimal symmetrical eyes */}
    <rect x="25.2" y="34.8" width="3.4" height="5.4" rx="1.7" fill="#241022" />
    <rect x="35.4" y="34.8" width="3.4" height="5.4" rx="1.7" fill="#241022" />
    <circle cx="27.3" cy="36.3" r="0.85" fill="#FFFFFF" />
    <circle cx="37.5" cy="36.3" r="0.85" fill="#FFFFFF" />

    {/* Crimson geometric nose + friendly smile */}
    <path
      d="M29.4 40.8C29.4 39.9 30.2 39.4 32 39.4C33.8 39.4 34.6 39.9 34.6 40.8C34.6 41.8 33.1 43 32 43C30.9 43 29.4 41.8 29.4 40.8Z"
      fill="#FF3B66"
    />
    <path
      d="M27.6 44.3C28.5 45.6 30.6 45.9 32 44.3C33.4 45.9 35.5 45.6 36.4 44.3"
      stroke="#241022"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

interface MonadianBrandLockupProps {
  size?: number;
  textClassName?: string;
}

export const MonadianBrandLockup: React.FC<MonadianBrandLockupProps> = ({
  size = 34,
  textClassName = 'text-xl sm:text-[22px]',
}) => (
  <span className="inline-flex items-center gap-2.5 select-none">
    <MonadianLogoMark size={size} className="shadow-[0_4px_12px_rgba(36,16,34,0.22)] rounded-[10px]" />
    <span className={`font-fredoka font-bold tracking-tight leading-none text-[#241022] ${textClassName}`}>
      Monadian
    </span>
  </span>
);
