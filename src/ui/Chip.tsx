import type { LucideIcon } from 'lucide-react';
import React from 'react';
import { cn } from './cn';

export interface ChipProps {
  label: string;
  active?: boolean;
  onClick?: () => void;
  icon?: LucideIcon;
  /** small colour key dot, e.g. a chart series colour */
  swatch?: string;
  title?: string;
  className?: string;
}

/** Selectable / tappable chip: series toggles, quick commands, filters. */
export const Chip: React.FC<ChipProps> = ({
  label,
  active = false,
  onClick,
  icon: Icon,
  swatch,
  title,
  className,
}) => {
  const Element = onClick ? 'button' : 'span';
  return (
    <Element
      {...(onClick ? { type: 'button' as const, onClick, title } : { title })}
      aria-pressed={onClick ? active : undefined}
      className={cn(
        'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5',
        'text-body transition-colors duration-150',
        onClick && 'cursor-pointer',
        active
          ? 'border-accent-line bg-accent-soft text-accent'
          : 'border-line bg-inset text-ink-2',
        onClick && !active && 'hover:border-line-strong hover:text-ink',
        className,
      )}
    >
      {swatch && (
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: swatch }}
          aria-hidden="true"
        />
      )}
      {Icon && <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />}
      <span className="whitespace-nowrap">{label}</span>
    </Element>
  );
};
