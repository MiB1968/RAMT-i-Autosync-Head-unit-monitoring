import type { LucideIcon } from 'lucide-react';
import { Loader2 } from 'lucide-react';
import React from 'react';
import { cn } from './cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  trailingIcon?: LucideIcon;
  loading?: boolean;
  fullWidth?: boolean;
}

/**
 * The only button in the product.
 *   primary   = the single accent fill (one primary action per view)
 *   secondary = hairline + surface, for peers of the primary action
 *   ghost     = icon-only / low-emphasis actions
 *   danger    = destructive confirmation
 */
const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-accent-fg border border-accent hover:bg-accent-hover hover:border-accent-hover shadow-[var(--shadow-glow)]',
  secondary:
    'bg-surface text-ink border border-line hover:border-line-strong hover:bg-raised',
  ghost:
    'bg-transparent text-ink-2 border border-transparent hover:text-ink hover:bg-raised',
  danger: 'bg-danger text-danger-fg border border-danger hover:opacity-90',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-micro uppercase gap-1.5',
  md: 'h-11 px-4 text-body gap-2',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    icon: Icon,
    trailingIcon: Trailing,
    loading = false,
    fullWidth = false,
    className,
    children,
    disabled,
    type = 'button',
    ...rest
  },
  ref,
) {
  const iconOnly = !children;
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex shrink-0 cursor-pointer select-none items-center justify-center rounded-md font-semibold',
        'transition-colors duration-150',
        'disabled:pointer-events-none disabled:opacity-45',
        VARIANTS[variant],
        SIZES[size],
        iconOnly && (size === 'sm' ? 'w-8 px-0' : 'w-11 px-0'),
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Loader2 className={cn('shrink-0 animate-spin', size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4')} />
      ) : (
        Icon && <Icon className={cn('shrink-0', size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4')} />
      )}
      {children && <span className="truncate">{children}</span>}
      {Trailing && (
        <Trailing className={cn('shrink-0', size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4')} />
      )}
    </button>
  );
});
