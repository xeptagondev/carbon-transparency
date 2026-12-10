import { KpiProgressStatus, KpiType } from "../enums/kpi.enum";

/** One KPI of an activity, with the activity's achieved value for it (null when not reported). */
export interface ActivityKpiValue {
	kpiType?: KpiType | null;
	expected: number;
	achieved: number | null;
	/** True for the activity's own KPIs, false for those of its action, programme or project. */
	own: boolean;
	/** Parent KPIs: the achieved values of all the parent's activities added up (null when none). */
	parentTotal?: number | null;
}

/** A KPI with all the fields the Donor and Climate action reports show (TRAN-284, TRAN-283). */
export interface ReportKpi {
	kpiId: number;
	name: string;
	/** The typed name of a KPI named "Others" (TRAN-296); null for any other name. */
	nameOther?: string | null;
	unit: string;
	/** Null for KPIs created before the type, baseline and description existed (TRAN-274). */
	kpiType: KpiType | null;
	baseline: number | null;
	expected: number;
	targetDescription: string | null;
	/** The achieved value; null when not reported (not the same as 0). */
	achieved: number | null;
}

/** One KPI of an activity's own, for the Donor report (TRAN-284); achieved is the activity's value. */
export interface ActivityOwnKpi extends ReportKpi {
	activityId: string;
}

/** Where a KPI of an activity is held: its action, programme or project, or the activity itself. */
export type KpiLevel = "action" | "programme" | "project" | "activity";

/**
 * A KPI of an activity for the Climate action report (TRAN-283): the KPIs of its action, programme
 * and project (the same set TRAN-280 uses for the status) and its own. `achieved` is the activity's
 * own value; `parentTotal` (parent KPIs only) the total of all the parent's validated activities.
 */
export interface ActivityReportKpi extends ReportKpi {
	level: KpiLevel;
	own: boolean;
	parentTotal: number | null;
}

/** The achieved value of a parent KPI in the Climate action report, under the rule in use. */
export const reportAchieved = (kpi: ActivityReportKpi, rule: ParentKpiRule): number | null =>
	!kpi.own && rule === ParentKpiRule.PARENT_TOTAL ? kpi.parentTotal : kpi.achieved;

/** The KPIs shown in the Climate action report for an activity: parent KPIs are left out under rule C. */
export const reportKpis = (kpis: ActivityReportKpi[], rule: ParentKpiRule): ActivityReportKpi[] =>
	rule === ParentKpiRule.OWN_ONLY ? kpis.filter((kpi) => kpi.own) : kpis;

/** Status overall and for each type of KPI. KPIs without a type count only in the overall status. */
export interface KpiProgress {
	/** Target met, Underway or No progress; an activity with no KPIs (in this set) is No progress (TRAN-297). */
	overall: KpiProgressStatus;
	/** The number of KPIs the overall status is worked out from; 0 means the activity has none. */
	kpiCount: number;
	byType: Record<KpiType, KpiProgressStatus>;
}

export interface ActivityKpiProgress {
	activityId: string;
	/** All the activity's KPIs, its parents' and its own: Climate action progress report and dashboard. */
	all: KpiProgress;
	/** Only the activity's own KPIs: Donor report. */
	own: KpiProgress;
}

/**
 * Overall status of an activity that has no KPIs (for the Donor figures: no KPIs of its own): No
 * progress (Phase 2 Clarifications 3 and 4, "blank KPIs count as no progress", confirmed 2026-12-10,
 * TRAN-297).
 */
export const NO_KPIS_STATUS = KpiProgressStatus.NO_PROGRESS;
export const NO_OWN_KPIS_STATUS = NO_KPIS_STATUS;

/**
 * How a KPI of the activity's action, programme or project counts towards the activity's status.
 * Rule A is live (agreed 2026-12-03). The client is asked again on 2026-12-10 whether it stays (see
 * TRAN-280); until they answer, A is the rule. B and C are ready to switch to, with one caveat for B:
 * its parent total adds up all the parent's validated activities, whatever the user's sectors, so a
 * sector-restricted user's status could include other sectors' achievements.
 */
export enum ParentKpiRule {
	/** A: the activity's own achieved value against the parent's full target (rule agreed 2026-12-03). */
	ACTIVITY_VALUE = "activityValue",
	/** B: the parent's total (all its activities together) against the target. */
	PARENT_TOTAL = "parentTotal",
	/** C: parent KPIs do not count; only the activity's own KPIs do. */
	OWN_ONLY = "ownOnly",
}

/** The rule in use (A). The one setting to change if the client answers differently; the reports and dashboard follow it. */
export const PARENT_KPI_RULE: ParentKpiRule = ParentKpiRule.ACTIVITY_VALUE;

/** The KPIs that count towards the status of all the activity's KPIs, under the given rule. */
export const countedKpis = (kpis: ActivityKpiValue[], rule: ParentKpiRule): ActivityKpiValue[] => {
	if (rule === ParentKpiRule.OWN_ONLY) return kpis.filter((kpi) => kpi.own);
	if (rule === ParentKpiRule.PARENT_TOTAL) {
		return kpis.map((kpi) => (kpi.own ? kpi : { ...kpi, achieved: kpi.parentTotal ?? null }));
	}
	return kpis;
};

/** A KPI is met when an achieved value is entered and is equal to or above the target. */
export const isKpiMet = (kpi: Pick<ActivityKpiValue, "expected" | "achieved">): boolean =>
	kpi.achieved !== null && kpi.achieved !== undefined && Number(kpi.achieved) >= Number(kpi.expected);

/**
 * Target met when every KPI is met, No progress when none is, Underway otherwise. The baseline is
 * not used (rule agreed with the client, TRAN-280). With no KPIs at all it returns `whenNoKpis`:
 * by default No KPIs, which the status for each type of KPI keeps (an activity without KPIs of a
 * type is not counted under it); the overall status passes No progress (TRAN-297).
 */
export const kpiProgressStatus = (
	kpis: Pick<ActivityKpiValue, "expected" | "achieved">[],
	whenNoKpis: KpiProgressStatus = KpiProgressStatus.NO_KPIS
): KpiProgressStatus => {
	if (kpis.length === 0) return whenNoKpis;
	const met = kpis.filter(isKpiMet).length;
	if (met === kpis.length) return KpiProgressStatus.TARGET_MET;
	if (met === 0) return KpiProgressStatus.NO_PROGRESS;
	return KpiProgressStatus.UNDERWAY;
};

const progressOf = (kpis: ActivityKpiValue[], whenNoKpis: KpiProgressStatus): KpiProgress => {
	const byType = {} as Record<KpiType, KpiProgressStatus>;
	for (const type of Object.values(KpiType)) {
		byType[type] = kpiProgressStatus(kpis.filter((kpi) => kpi.kpiType === type));
	}
	return { overall: kpiProgressStatus(kpis, whenNoKpis), kpiCount: kpis.length, byType };
};

/** The progress of one activity, for both sets of KPIs. */
export const activityKpiProgress = (
	activityId: string,
	kpis: ActivityKpiValue[],
	rule: ParentKpiRule = PARENT_KPI_RULE
): ActivityKpiProgress => ({
	activityId,
	all: progressOf(countedKpis(kpis, rule), NO_KPIS_STATUS),
	own: progressOf(kpis.filter((kpi) => kpi.own), NO_OWN_KPIS_STATUS),
});
