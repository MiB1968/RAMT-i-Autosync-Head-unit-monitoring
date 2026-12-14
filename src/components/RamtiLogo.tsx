import React, { useId } from 'react';
import { cn } from '../ui';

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
  const uid = useId().replace(/:/g, '');
  const chromeId = `ramti-chrome-${uid}`;
  const bezelId = `ramti-bezel-${uid}`;
  const blueId = `ramti-blue-${uid}`;

  return (
    <div className={cn('inline-flex shrink-0 items-center gap-3', className)}>
      {customLogoUrl ? (
        <div
          className={cn(
            dim,
            'relative flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-line-strong bg-inset shadow-e1',
          )}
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
          className={cn(dim, 'shrink-0 drop-shadow-[0_4px_14px_rgba(47,107,255,0.28)]')}
          aria-label="RAMTi Emblem"
        >
          <defs>
            <linearGradient
              id={chromeId}
              x1="16"
              y1="14"
              x2="112"
              y2="114"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="var(--brand-chrome-1)" />
              <stop offset="40%" stopColor="var(--brand-chrome-2)" />
              <stop offset="68%" stopColor="var(--brand-chrome-3)" />
              <stop offset="100%" stopColor="var(--brand-chrome-4)" />
            </linearGradient>
            <linearGradient
              id={bezelId}
              x1="0"
              y1="0"
              x2="128"
              y2="128"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="var(--brand-bezel-1)" />
              <stop offset="100%" stopColor="var(--brand-bezel-2)" />
            </linearGradient>
            <linearGradient
              id={blueId}
              x1="28"
              y1="32"
              x2="100"
              y2="96"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="var(--brand-blue-1)" />
              <stop offset="50%" stopColor="var(--brand-blue-2)" />
              <stop offset="100%" stopColor="var(--brand-blue-3)" />
            </linearGradient>
          </defs>
          <rect
            x="4"
            y="4"
            width="120"
            height="120"
            rx="26"
            fill={`url(#${bezelId})`}
            stroke={`url(#${chromeId})`}
            strokeWidth="3"
          />
          <circle
            cx="64"
            cy="64"
            r="46"
            stroke={`url(#${blueId})`}
            strokeWidth="2.5"
            strokeOpacity="0.85"
            fill="none"
          />
          <path
            d="M28 79 C34 52, 49 38, 64 38 C79 38, 94 52, 100 79"
            stroke={`url(#${chromeId})`}
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M42 78 L53 49 H67 C75 49 80 53 80 60 C80 66 75 70 67 71 L79 87 H69 L58 72 H51 L46 87 H37 L42 78 Z M54 64 H65 C69 64 72 62 72 59.5 C72 57 69 55.5 65 55.5 H57.5 L54 64 Z"
            fill={`url(#${chromeId})`}
          />
          <path d="M84 55 H93 L86 87 H77 L84 55 Z" fill={`url(#${blueId})`} />
          <rect x="37" y="92" width="54" height="3" rx="1.5" fill={`url(#${blueId})`} />
        </svg>
      )}

      {showWordmark && (
        <div className="skin-brand flex flex-col leading-none">
          <span className="whitespace-nowrap font-display text-title font-bold tracking-[0.12em]">
            <span className="brand-metallic">RAMTi</span>
          </span>
          <span className="mt-0.5 whitespace-nowrap font-sans text-[9px] font-semibold tracking-[0.28em] text-accent">
            AUTOSYNC
          </span>
        </div>
      )}
    </div>
  );
};
