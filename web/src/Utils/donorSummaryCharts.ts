import {
  ApexSeries,
  KPI_PROGRESS_STATUSES,
  KpiProgressCounts,
} from '../Definitions/climateActionDashboard.definitions';
import { climateActionColors } from '../Definitions/dashboard.definitions';
import { ActivityStatus } from '../Enums/activity.enum';
import { formatChartAmount, formatPercent } from './financeFormat';

/**
 * One series per Activity status, in the usual order and colours, then any other status the data
 * holds, so that the columns always add up to the number of activities.
 */
export const activityStatusSeries = (
  rows: Record<string, number>[],
  statusLabel: (status: string) => string
): { series: ApexSeries[]; colors: string[] } => {
  const known: string[] = Object.values(ActivityStatus);
  const others = Array.from(new Set(rows.flatMap((row) => Object.keys(row)))).filter(
    (status) => !known.includes(status)
  );
  const spare = climateActionColors.statusOther;
  return {
    series: [...known, ...others].map((status) => ({
      name: statusLabel(status),
      data: rows.map((row) => row[status] ?? 0),
    })),
    colors: [
      ...known.map((_, index) => climateActionColors.status[index]),
      ...others.map((_, index) => spare[index % spare.length]),
    ],
  };
};

/** One series per progress status, in the order of kpiProgressColors. */
export const kpiProgressSeries = (
  rows: KpiProgressCounts[],
  labels: Record<keyof KpiProgressCounts, string>
): ApexSeries[] =>
  KPI_PROGRESS_STATUSES.map((status) => ({
    name: labels[status],
    data: rows.map((row) => row[status]),
  }));

/** Label of a count; none for 0. */
export const countLabel = (value: number): string => (value > 0 ? `${value}` : '');

/** Label of an amount; none for 0. */
export const amountLabel = (value: number): string => (value > 0 ? formatChartAmount(value) : '');

/** Label of an amount with its share, e.g. "1,500 (37.5%)"; none for 0. */
export const amountWithPercentLabel = (value: number, percent: number | null | undefined): string =>
  value > 0 ? `${formatChartAmount(value)} (${formatPercent(percent)})` : '';
