import type { LucideIcon } from 'lucide-react';
import React from 'react';
import { cn } from './cn';

export type StatusTone = 'ok' | 'warn' | 'danger' | 'accent' | 'neutral';

export interface StatusPillProps {
  label: string;
  tone?: StatusTone;
  /** leading state dot; green = connected, amber = caution, red = fault */
  dot?: boolean;
  icon?: LucideIcon;
  mono?: boolean;
  className?: string;
}

const TONES: Record<StatusTone, { wrap: string; dot: string }> = {
  ok: { wrap: 'border-ok/35 bg-ok-soft text-ok', dot: 'bg-ok' },
  warn: { wrap: 'border-warn/35 bg-warn-soft text-warn', dot: 'bg-warn' },
  danger: { wrap: 'border-danger/35 bg-danger-soft text-danger', dot: 'bg-danger' },
  accent: { wrap: 'border-accent-line bg-accent-soft text-accent', dot: 'bg-accent' },
  neutral: { wrap: 'border-line bg-inset text-ink-2', dot: 'bg-ink-3' },
};

/** The single status language: colour always carries the same meaning. */
export const StatusPill: React.FC<StatusPillProps> = ({
  label,
  tone = 'neutral',
  dot = true,
  icon: Icon,
  mono = false,
  className,
}) => {
  const t = TONES[tone];
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5',
        mono ? 'tabular text-micro' : 'micro',
        t.wrap,
        className,
      )}
    >
      {Icon ? (
        <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : (
        dot && <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', t.dot)} aria-hidden="true" />
      )}
      <span className="truncate">{label}</span>
    </span>
  );
};
