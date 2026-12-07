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
  if (property === 'baseline') {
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
