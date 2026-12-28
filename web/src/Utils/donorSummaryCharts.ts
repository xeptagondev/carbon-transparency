import {
  ApexSeries,
  KPI_PROGRESS_STATUSES,
  KpiProgressCounts,
  NOT_LINKED,
} from '../Definitions/climateActionDashboard.definitions';
import { climateActionColors } from '../Definitions/dashboard.definitions';
import { ActionType } from '../Enums/action.enum';
import { ActivityStatus } from '../Enums/activity.enum';
import { formatChartAmount, formatPercent } from './financeFormat';

/** Translation keys of the stored (English) Activity statuses. */
const STATUS_LABEL_KEYS: Record<string, string> = {
  [ActivityStatus.PLANNED]: 'report:general.donorSummary.statusPlanned',
  [ActivityStatus.ONGOING]: 'report:general.donorSummary.statusOngoing',
  [ActivityStatus.COMPLETED]: 'report:general.donorSummary.statusCompleted',
  [ActivityStatus.INFORMATION_NOT_AVAILABLE]: 'common:informationNotAvailable',
};

/** Translation keys of the stored (English) types of support, and of the activities without an action. */
const TYPE_LABEL_KEYS: Record<string, string> = {
  [ActionType.MITIGATION]: 'report:general.donorSummary.typeMitigation',
  [ActionType.ADAPTION]: 'report:general.donorSummary.typeAdaptation',
  [ActionType.CROSSCUT]: 'report:general.donorSummary.typeCrossCutting',
  [ActionType.TRANSPARENCY]: 'report:general.donorSummary.typeTransparency',
  [ActionType.LOSS_AND_DAMAGE]: 'report:general.donorSummary.typeLossAndDamage',
  [ActionType.OTHER]: 'report:general.donorSummary.typeOther',
  [NOT_LINKED]: 'dashboard:activityWithoutAction',
};

/** An Activity status in the user's language; one that is not a known status is shown as stored. */
export const activityStatusLabel = (t: any, status: string): string =>
  STATUS_LABEL_KEYS[status] ? t(STATUS_LABEL_KEYS[status]) : status;

/** A type of support in the user's language; one that is not a known type is shown as stored. */
export const supportTypeLabel = (t: any, type: string): string =>
  TYPE_LABEL_KEYS[type] ? t(TYPE_LABEL_KEYS[type]) : type;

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
