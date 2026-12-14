import type { LucideIcon } from 'lucide-react';
import React from 'react';
import { cn } from './cn';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
}

export interface SegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  /** accessible group name, e.g. "Live data filter" */
  ariaLabel: string;
  fullWidth?: boolean;
  className?: string;
}

/**
 * In-page filter / view switch. Deliberately lighter than the bottom TabBar:
 * an inset well with a raised surface thumb — never an accent fill.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex rounded-md border border-line bg-inset p-0.5',
        fullWidth && 'w-full',
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={active}
            className={cn(
              'inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-sm px-2.5',
              'text-micro font-semibold uppercase leading-none tracking-[0.06em]',
              'transition-colors duration-150',
              active ? 'bg-raised text-ink shadow-e1' : 'text-ink-3 hover:text-ink-2',
            )}
          >
            {Icon && <Icon className="h-3 w-3 shrink-0" />}
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
