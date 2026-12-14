/** Lightweight conditional className joiner with zero extra dependencies. */
export function cn(...inputs: Array<string | false | null | undefined>): string {
  return inputs.filter((v): v is string => typeof v === 'string' && v.length > 0).join(' ');
}
