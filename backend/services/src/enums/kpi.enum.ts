export enum KpiType {
	OUTPUT = "Output",
	OUTCOME = "Outcome",
	IMPACT = "Impact",
}

export const KPI_DESCRIPTION_MAX_LENGTH = 500;
export const KPI_VALUE_MAX = 99999999.99;
export const ACHIEVEMENT_INFO_MAX_LENGTH = 500;

/**
 * Progress of an activity against its KPIs (TRAN-280). The values are keys, not display text:
 * reports and charts translate them.
 */
export enum KpiProgressStatus {
	TARGET_MET = "targetMet",
	UNDERWAY = "underway",
	NO_PROGRESS = "noProgress",
	NO_KPIS = "noKpis",
}
