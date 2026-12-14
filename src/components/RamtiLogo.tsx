import React from 'react';

interface RamtiLogoProps {
  customLogoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-16 w-16',
  xl: 'h-24 w-24',
};

export const RamtiLogo: React.FC<RamtiLogoProps> = ({
  customLogoUrl,
  size = 'md',
  showWordmark = false,
  className = '',
}) => {
  const dim = SIZE_MAP[size];

  return (
    <div className={`inline-flex items-center gap-3 shrink-0 ${className}`}>
      {customLogoUrl ? (
        <div
          className={`${dim} relative rounded-xl overflow-hidden border border-slate-500/40 bg-[#0B111C] flex items-center justify-center shadow-lg shrink-0`}
        >
          <img
            src={customLogoUrl}
            alt="RAMTi Official Trademark Logo"
            referrerPolicy="no-referrer"
            className="h-full w-full object-contain p-1"
          />
        </div>
      ) : (
        <svg
          viewBox="0 0 128 128"
          className={`${dim} shrink-0 drop-shadow-[0_4px_14px_rgba(37,99,235,0.28)]`}
          aria-label="RAMTi Emblem"
        >
          <defs>
            <linearGradient id="ramti-chrome" x1="16" y1="14" x2="112" y2="114" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="40%" stopColor="#94A3B8" />
              <stop offset="68%" stopColor="#E2E8F0" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <linearGradient id="ramti-bezel" x1="0" y1="0" x2="128" y2="128" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#162032" />
              <stop offset="100%" stopColor="#070A0F" />
            </linearGradient>
            <linearGradient id="ramti-blue" x1="28" y1="32" x2="100" y2="96" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="50%" stopColor="#2563EB" />
              <stop offset="100%" stopColor="#06B6D4" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="120" height="120" rx="26" fill="url(#ramti-bezel)" stroke="url(#ramti-chrome)" strokeWidth="3" />
          <circle cx="64" cy="64" r="46" stroke="url(#ramti-blue)" strokeWidth="2.5" strokeOpacity="0.85" fill="none" />
          <path
            d="M28 79 C34 52, 49 38, 64 38 C79 38, 94 52, 100 79"
            stroke="url(#ramti-chrome)"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M42 78 L53 49 H67 C75 49 80 53 80 60 C80 66 75 70 67 71 L79 87 H69 L58 72 H51 L46 87 H37 L42 78 Z M54 64 H65 C69 64 72 62 72 59.5 C72 57 69 55.5 65 55.5 H57.5 L54 64 Z"
            fill="url(#ramti-chrome)"
          />
          <path d="M84 55 H93 L86 87 H77 L84 55 Z" fill="url(#ramti-blue)" />
          <rect x="37" y="92" width="54" height="3" rx="1.5" fill="url(#ramti-blue)" />
        </svg>
      )}

      {showWordmark && (
        <div className="flex flex-col leading-none">
          <span className="font-display text-lg font-bold tracking-wider text-slate-900 dark:text-slate-100 whitespace-nowrap">
            RAMTi <span className="text-blue-500 dark:text-cyan-400">AUTOSYNC</span>
          </span>
        </div>
      )}
    </div>
  );
};
