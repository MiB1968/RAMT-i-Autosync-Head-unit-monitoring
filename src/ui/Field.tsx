import React from 'react';
import { cn } from './cn';

/* ---------------------------------------------------------------------------
   Field — label + control + hint/error. Every form control sits in one.
--------------------------------------------------------------------------- */

export interface FieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string | null;
  /** optional right-aligned extra (e.g. "Forgot password?") */
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const Field: React.FC<FieldProps> = ({
  label,
  htmlFor,
  hint,
  error,
  aside,
  children,
  className,
}) => (
  <div className={cn('min-w-0', className)}>
    <div className="mb-1 flex items-baseline justify-between gap-2">
      <label htmlFor={htmlFor} className="micro text-ink-3">
        {label}
      </label>
      {aside}
    </div>
    {children}
    {error ? (
      <p className="mt-1 text-micro text-danger">{error}</p>
    ) : (
      hint && <p className="mt-1 text-micro text-ink-3">{hint}</p>
    )}
  </div>
);

const CONTROL =
  'w-full rounded-md border border-line bg-inset px-3 text-body text-ink placeholder:text-ink-3 ' +
  'transition-colors duration-150 hover:border-line-strong ' +
  'focus:border-accent-line focus:outline-none focus:ring-2 focus:ring-accent/20 ' +
  'disabled:opacity-50';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...rest }, ref) {
    return <input ref={ref} className={cn(CONTROL, 'h-11', className)} {...rest} />;
  },
);

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(function Select({ className, children, ...rest }, ref) {
  return (
    <select ref={ref} className={cn(CONTROL, 'h-11 pr-8', className)} {...rest}>
      {children}
    </select>
  );
});

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, ...rest }, ref) {
  return (
    <textarea ref={ref} className={cn(CONTROL, 'py-2 leading-relaxed', className)} {...rest} />
  );
});

/** Search input with a leading icon, used by matrix + inbox filters. */
export const SearchInput = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { icon: React.ComponentType<{ className?: string }> }
>(function SearchInput({ icon: Icon, className, ...rest }, ref) {
  return (
    <div className="relative min-w-0">
      <Icon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" />
      <input ref={ref} className={cn(CONTROL, 'h-9 pl-8', className)} {...rest} />
    </div>
  );
});

/** Inline row: label + description on the left, control on the right. */
export interface SettingRowProps {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}

export const SettingRow: React.FC<SettingRowProps> = ({
  title,
  description,
  children,
  className,
}) => (
  <div className={cn('flex items-center justify-between gap-3 py-2', className)}>
    <div className="min-w-0">
      <div className="truncate text-body font-medium text-ink">{title}</div>
      {description && (
        <div className="mt-0.5 text-micro text-ink-3 [text-wrap:pretty]">{description}</div>
      )}
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);
