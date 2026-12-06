import React from 'react';

export interface IconProps {
  className?: string;
}

/** Duotone Gold Trophy (replaces trophy emoji in Best Score / Victory / Pause) */
export const TrophyBadgeIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M7 4H17V10.5C17 13.5 14.8 15.8 12 15.8C9.2 15.8 7 13.5 7 10.5V4Z"
      fill="#FBBF24"
      stroke="#B45309"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path d="M7 6H4.5C4.5 9.2 5.4 11 7 11.2" stroke="#D97706" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M17 6H19.5C19.5 9.2 18.6 11 17 11.2" stroke="#D97706" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M12 15.8V19.5" stroke="#B45309" strokeWidth="2" strokeLinecap="round" />
    <rect x="8" y="19" width="8" height="2.4" rx="1.2" fill="#D97706" />
  </svg>
);

/** Glitch Stone Crystal Icon */
export const GlitchGemIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2.5L20.5 9.2L17.2 20.5H6.8L3.5 9.2L12 2.5Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path d="M12 2.5V20.5M3.5 9.2H20.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

/** Toxic Hand 3x3 Cursed Block Icon */
export const ToxicCubeIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="5" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.9" />
    <circle cx="8" cy="8" r="1.5" fill="currentColor" />
    <circle cx="12" cy="8" r="1.5" fill="currentColor" />
    <circle cx="16" cy="8" r="1.5" fill="currentColor" />
    <circle cx="8" cy="12" r="1.5" fill="currentColor" />
    <circle cx="12" cy="12" r="1.8" fill="currentColor" />
    <circle cx="16" cy="12" r="1.5" fill="currentColor" />
    <circle cx="8" cy="16" r="1.5" fill="currentColor" />
    <circle cx="12" cy="16" r="1.5" fill="currentColor" />
    <circle cx="16" cy="16" r="1.5" fill="currentColor" />
  </svg>
);

/** Frost Lock Hexagonal Ice Shard Icon */
export const FrostShardIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2.5V21.5M3.8 7.2L20.2 16.8M20.2 7.2L3.8 16.8"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <circle cx="12" cy="12" r="3" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

/** Mana / Energy Bolt Icon */
export const ManaBoltIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M13.2 2.5L5.5 13.2H11.6L10.6 21.5L18.5 10.8H12.4L13.2 2.5Z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
  </svg>
);

/** Prize MON Coin Icon (with subtle M mark) */
export const PrizeCoinIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="9.5" fill="#FDE047" stroke="#B45309" strokeWidth="1.8" />
    <path
      d="M8.2 15.5V8.8L12 12.6L15.8 8.8V15.5"
      stroke="#92400E"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** Sponsor Bounty Gift Box Icon */
export const SponsorGiftIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="4" y="10" width="16" height="10.5" rx="2.5" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.9" />
    <rect x="3" y="6.8" width="18" height="3.6" rx="1.4" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.8" />
    <path d="M12 6.8V20.5" stroke="currentColor" strokeWidth="1.9" />
    <path d="M12 6.8C10.5 3.6 7.5 3.8 7.8 5.8C8 6.8 10 6.8 12 6.8Z" stroke="currentColor" strokeWidth="1.7" />
    <path d="M12 6.8C13.5 3.6 16.5 3.8 16.2 5.8C16 6.8 14 6.8 12 6.8Z" stroke="currentColor" strokeWidth="1.7" />
  </svg>
);

/** Combo Streak Emblem Icon */
export const ComboHeartIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 20.2C12 20.2 4 15.1 4 9.2C4 6.4 6.2 4.3 8.8 4.3C10.3 4.3 11.4 5 12 6.1C12.6 5 13.7 4.3 15.2 4.3C17.8 4.3 20 6.4 20 9.2C20 15.1 12 20.2 12 20.2Z"
      fill="#FF5E7C"
      stroke="#BE123C"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  </svg>
);

/** Eliminated KO Icon */
export const KoSkullIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="11" r="7.5" stroke="currentColor" strokeWidth="2" fill="currentColor" fillOpacity="0.14" />
    <path d="M8.8 9.2L10.8 11.2M10.8 9.2L8.8 11.2M13.2 9.2L15.2 11.2M15.2 9.2L13.2 11.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M9.5 15.5H14.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/** Spectate Eye Icon */
export const SpectateEyeIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M2.5 12C4.8 7.6 8.2 5.5 12 5.5C15.8 5.5 19.2 7.6 21.5 12C19.2 16.4 15.8 18.5 12 18.5C8.2 18.5 4.8 16.4 2.5 12Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
    <circle cx="12" cy="12" r="3" fill="currentColor" />
  </svg>
);

/** Zen Pure-Skill Ring Icon */
export const ZenRingIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="2" strokeDasharray="36 8" strokeLinecap="round" />
    <circle cx="12" cy="12" r="3" fill="currentColor" />
  </svg>
);

/** Checkered Finish Flag Icon */
export const FinishFlagIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M5 20V4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <path d="M5 5H18L15.6 9.5L18 14H5" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
  </svg>
);

/** Score Star Icon */
export const StarScoreIcon: React.FC<IconProps> = ({ className = 'w-3 h-3' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2.8L14.8 8.6L21.2 9.4L16.5 13.9L17.7 20.2L12 17.1L6.3 20.2L7.5 13.9L2.8 9.4L9.2 8.6L12 2.8Z"
      fill="#F59E0B"
      stroke="#B45309"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

/** Stylized Sakura Petal Vector (for Blossom Blast / explosions) */
export const BlossomPetalIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 3C14.8 5.2 16 7.8 14.6 10.6C17.4 9.4 20.2 10.6 21 13.4C18.2 15.2 15.5 15.5 13.6 13.7C14.6 16.6 13.4 19.6 10.8 21C9.2 18 9.2 15.2 10.8 13.4C8 14.6 5.2 13.6 3.5 11.2C6 9 8.8 8.6 10.8 10.2C9.6 7.4 10 4.8 12 3Z"
      fill="currentColor"
      fillOpacity="0.88"
    />
    <circle cx="12" cy="12" r="2.2" fill="#FEF08A" />
  </svg>
);

/** Crisp Geometric 4-Point Pop Star (for block explosions, non-slop) */
export const PopBurstIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z"
      fill="currentColor"
    />
  </svg>
);
