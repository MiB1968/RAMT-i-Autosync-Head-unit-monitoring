import type { LucideIcon } from 'lucide-react';
import React from 'react';
import { cn } from './cn';

export interface TabItem {
  id: string;
  label: string;
  icon: LucideIcon;
}

export interface TabBarProps {
  items: ReadonlyArray<TabItem>;
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  /** rail = desktop left icon rail · dock = fixed mobile bottom bar */
  variant: 'rail' | 'dock';
  /** rail only: hide text labels (compact 72px rail) */
  labelsHidden?: boolean;
  className?: string;
}

/**
 * Primary navigation. Selection is the single accent fill — the same fill the
 * primary Button uses. This is the "first tab bar" of the hierarchy: the
 * SegmentedControl inside pages is the second, and it never uses accent fill.
 */
export const TabBar: React.FC<TabBarProps> = ({
  items,
  value,
  onChange,
  ariaLabel,
  variant,
  labelsHidden = false,
  className,
}) => {
  if (variant === 'rail') {
    return (
      <nav aria-label={ariaLabel} className={cn('flex flex-col gap-1', className)}>
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.id === value;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              aria-current={active ? 'page' : undefined}
              title={labelsHidden ? item.label : undefined}
              className={cn(
                'group flex h-10 w-full cursor-pointer items-center gap-3 rounded-sm px-3 text-left',
                'transition-colors duration-150',
                active
                  ? 'bg-accent text-accent-fg shadow-[var(--shadow-glow)]'
                  : 'text-ink-2 hover:bg-raised hover:text-ink',
                labelsHidden && 'justify-center px-0',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!labelsHidden && <span className="truncate text-body font-medium">{item.label}</span>}
            </button>
          );
        })}
      </nav>
    );
  }

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        'dock-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md',
        className,
      )}
    >
      <div
        className="grid h-14 items-center"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.id === value;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
              title={item.label}
              className="relative flex h-14 cursor-pointer items-center justify-center px-0.5"
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-accent"
                />
              )}
              <span
                className={cn(
                  'flex h-8 w-full max-w-11 items-center justify-center rounded-sm transition-colors duration-150',
                  active ? 'bg-accent text-accent-fg' : 'text-ink-3 active:bg-raised',
                )}
              >
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
