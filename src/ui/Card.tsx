import React from 'react';
import { cn } from './cn';

export type CardTone = 'surface' | 'inset' | 'instrument';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** surface = raised panel · inset = well inside a panel · instrument = gauge/readout panel */
  tone?: CardTone;
  /** default true -> p-4 (16px); false for flush lists */
  padded?: boolean;
  /** adds the Concept-3 glass top highlight */
  glass?: boolean;
}

const TONES: Record<CardTone, string> = {
  surface: 'bg-surface',
  inset: 'bg-inset',
  instrument: 'bg-surface',
};

export const Card = React.forwardRef<HTMLDivElement, CardProps>(function Card(
  { tone = 'surface', padded = true, glass = false, className, children, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cn(
        'skin-card relative rounded-lg border border-line',
        TONES[tone],
        tone === 'instrument' ? 'instrument' : 'shadow-e1',
        glass && 'glass-edge',
        padded && 'p-4',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
});

/** A flush list inside a Card: rows separated by hairlines, no nesting of cards. */
export const CardList: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...rest
}) => (
  <div
    className={cn('divide-y divide-line overflow-hidden rounded-md border border-line', className)}
    {...rest}
  >
    {children}
  </div>
);
