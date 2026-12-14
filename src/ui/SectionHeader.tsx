import type { LucideIcon } from 'lucide-react';
import React from 'react';
import { cn } from './cn';

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  /** right-aligned meta text, e.g. "6 PIDs / 48 ACTIVE" */
  meta?: string;
  actions?: React.ReactNode;
  className?: string;
  /** tight variant for headers inside an already-titled panel */
  dense?: boolean;
}

/** One header pattern for every screen and panel. */
export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  icon: Icon,
  meta,
  actions,
  className,
  dense = false,
}) => (
  <div
    className={cn(
      'flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3',
      className,
    )}
  >
    <div className="min-w-0">
      <h2
        className={cn(
          'flex items-start gap-2 font-display font-semibold text-ink',
          dense ? 'text-body' : 'text-title',
        )}
      >
        {Icon && <Icon className={cn('mt-0.5 h-4 w-4 shrink-0 text-accent', dense && 'mt-0')} />}
        <span className="[text-wrap:pretty]">{title}</span>
      </h2>
      {subtitle && <p className="mt-1 text-body text-ink-2 [text-wrap:pretty]">{subtitle}</p>}
    </div>
    {(meta || actions) && (
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {meta && <span className="micro shrink-0 text-ink-3">{meta}</span>}
        {actions}
      </div>
    )}
  </div>
);
