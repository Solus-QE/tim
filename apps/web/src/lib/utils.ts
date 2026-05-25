import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Format a fraction (0.123) as a signed percent string ("+12.30%").
 *  For metrics like return where direction matters and a leading "+" reads as a win. */
export function fmtPct(value: number | null | undefined, fractionDigits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const pct = value * 100;
  const sign = pct > 0 ? '+' : pct < 0 ? '' : '';
  return `${sign}${pct.toFixed(fractionDigits)}%`;
}

/** Unsigned percent ("12.30%"). For ratios where a "+" doesn't make sense
 *  (win rate, max drawdown). Negative values still get a "−" prefix. */
export function fmtPctUnsigned(value: number | null | undefined, fractionDigits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const pct = value * 100;
  return `${pct.toFixed(fractionDigits)}%`;
}

/** Format USD with grouping and 0 decimal places (or 2 if cents matter). */
export function fmtUsd(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Format a Sharpe-like ratio with one decimal place, including sign. */
export function fmtRatio(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return value.toFixed(2);
}

/** Shorten a 64-char hex hash for display: "abcd…0123". */
export function shortHash(hash: string, head = 6, tail = 4): string {
  if (hash.length <= head + tail + 1) return hash;
  return `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}
