import { formatNumberWithThousandSeparators } from './utilServices';

/** Full amount for tooltips, cards and tables: thousand separators, two decimals, currency code. */
export const formatAmount = (value: number | null | undefined, currency: string): string =>
  `${formatNumberWithThousandSeparators(value ?? 0)} ${currency}`;

/** Shorter amount for bar labels and axes: thousand separators, no decimals from 1,000 upwards. */
export const formatChartAmount = (value: number | null | undefined): string => {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: Math.abs(amount) >= 1000 ? 0 : 2,
  }).format(amount);
};

/** A percentage with one decimal; a dash when there is none (e.g. no support needed). */
export const formatPercent = (value: number | null | undefined): string =>
  value === null || value === undefined || isNaN(value) ? '–' : `${value.toFixed(1)}%`;

/** part as a % of total, one decimal; null when the total is 0. */
export const percentOfTotal = (part: number, total: number): number | null =>
  total > 0 ? Math.round((part / total) * 1000) / 10 : null;
