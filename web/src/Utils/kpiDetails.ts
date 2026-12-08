import { KPI_VALUE_MAX, KpiType } from '../Enums/kpi.enum';

export type KpiDetails = {
  kpiType?: KpiType;
  baseline?: number;
  targetDescription?: string;
};

const isBlank = (value: unknown) => value === null || value === undefined || value === '';

/** Type of KPI, baseline and target description as returned by the KPI endpoints. */
export const kpiDetailsFromApi = (kpi: any): KpiDetails => ({
  kpiType: isBlank(kpi?.kpiType) ? undefined : kpi.kpiType,
  baseline: isBlank(kpi?.baseline) ? undefined : parseFloat(kpi.baseline),
  targetDescription: isBlank(kpi?.targetDescription) ? undefined : kpi.targetDescription,
});

/** The same three fields for a create or update payload; empty fields are sent as null. */
export const kpiDetailsPayload = (kpi: KpiDetails) => ({
  kpiType: kpi.kpiType ?? null,
  baseline: isBlank(kpi.baseline) || Number.isNaN(kpi.baseline) ? null : kpi.baseline,
  targetDescription: isBlank(kpi.targetDescription?.trim()) ? null : kpi.targetDescription?.trim(),
});

/** Converts a value typed into a KPI row to what the KPI lists hold. */
export const parseKpiInput = (property: string, value: any) => {
  if (property === 'expected') {
    return parseFloat(value);
  }
  if (property === 'baseline' || property === 'achieved') {
    return isBlank(value) ? undefined : parseFloat(value);
  }
  return value;
};

/** Baseline: optional; a number from 0 to the column limit with at most two decimals. */
export const isValidKpiBaseline = (value: any): boolean => {
  if (isBlank(value)) {
    return true;
  }
  const text = String(value);
  const number = Number(text);
  return (
    /^\d+(\.\d{1,2})?$/.test(text) &&
    !Number.isNaN(number) &&
    number >= 0 &&
    number <= KPI_VALUE_MAX
  );
};

/** The achieved value and additional information an activity gave for a KPI (TRAN-275). */
export const achievementFromApi = (
  kpi: any,
  activityId: string | undefined
): { achieved?: number; additionalInfo?: string } => {
  const achievement = (kpi?.achievements ?? []).find((a: any) => a.activityId === activityId);
  return {
    achieved: isBlank(achievement?.achieved) ? undefined : parseFloat(achievement.achieved),
    additionalInfo: isBlank(achievement?.additionalInfo) ? undefined : achievement.additionalInfo,
  };
};

const hasNumber = (value: unknown): value is number =>
  typeof value === 'number' && !Number.isNaN(value);

const infoOrNull = (value?: string) => (isBlank(value?.trim()) ? null : (value as string).trim());

/** An activity's own KPI for the activity payload, with its achieved value (empty: not reported). */
export const activityKpiPayload = (kpi: {
  id?: number;
  name: string;
  unit: string;
  expected: number;
  achieved?: number;
  additionalInfo?: string;
  kpiAction?: string;
  kpiType?: KpiType;
  baseline?: number;
  targetDescription?: string;
}) => ({
  ...(kpi.id ? { kpiId: kpi.id, kpiAction: kpi.kpiAction } : {}),
  name: kpi.name,
  kpiUnit: kpi.unit,
  creatorType: 'activity',
  expected: kpi.expected,
  ...kpiDetailsPayload(kpi),
  achieved: hasNumber(kpi.achieved) ? kpi.achieved : null,
  additionalInfo: infoOrNull(kpi.additionalInfo),
});

/**
 * Achieved value posted for a parent KPI. A KPI that was never reported and not changed on the
 * form is not sent while its value is 0 (the form shows 0 by default), so "not reported" does not
 * become "reported 0". Once reported or changed, it is sent, so a value can go back to 0 and
 * information can be cleared. Information without a value is sent with an empty value.
 */
export const parentAchievementPayload = (
  kpi: {
    id: number;
    achieved?: number;
    additionalInfo?: string;
    reported?: boolean;
    touched?: boolean;
  },
  activityId: string
) => {
  const additionalInfo = infoOrNull(kpi.additionalInfo);
  const achieved = hasNumber(kpi.achieved) ? kpi.achieved : null;
  if (achieved === null && additionalInfo === null) {
    return undefined;
  }
  const entered = (achieved !== null && achieved > 0) || additionalInfo !== null;
  if (!entered && !kpi.reported && !kpi.touched) {
    return undefined;
  }
  return { kpiId: kpi.id, activityId, achieved, additionalInfo };
};
