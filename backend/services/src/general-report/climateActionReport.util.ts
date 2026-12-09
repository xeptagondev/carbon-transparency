import { INFORMATION_NOT_AVAILABLE, yearOrNotAvailable } from "../util/informationNotAvailable";
import {
	ActivityReportKpi,
	ParentKpiRule,
	ReportKpi,
	reportAchieved,
	reportKpis,
} from "../util/kpiProgress.util";
import { ReportCell, ReportColumn, ReportColumnType, ReportSheet, NOT_APPLICABLE } from "../util/reportWorkbook.util";
import { ActionReportRow, ActivityReportRow } from "./generalReport.types";
import { entityNames } from "./generalReportRows.util";
import { kpiCells, kpiColumns, noKpiCells } from "./reportKpiColumns.util";

/**
 * The Climate action progress report (TRAN-283): Table 1, one row per action and KPI, and Table 2,
 * one row per activity and KPI, laid out as in the client's sample sheets (`CA Report Table 1
 * Sample`, `CA Report Table 2 Sample`), with a column of its own for the target description.
 *
 * The record's details repeat on every one of its KPI rows. In Table 1 the counts of programmes,
 * projects and activities are shown once, on the action's first KPI row, so that adding up a count
 * column gives the right total. A record without KPIs has one row, with Not applicable in the KPI
 * columns. A value never entered says "Information not available".
 */

export type ReportText = (key: string, args?: string[]) => string;

export interface ClimateActionContext {
	/** Texts of the report (generalReport.climateAction.*). */
	text: ReportText;
	/** "Type of Support: … · Sector Affected: … · Downloaded: …" (there are no amounts, so no currency). */
	filterLine: string;
	/** How a parent KPI's achieved value is shown in Table 2 (PARENT_KPI_RULE). */
	rule: ParentKpiRule;
}

const orNotAvailable = (value: string | number | null | undefined): ReportCell =>
	value === null || value === undefined || value === "" ? INFORMATION_NOT_AVAILABLE : value;

/** A list as one cell, "A; B"; Information not available when empty. */
const list = (values: string[]): ReportCell => (values.length > 0 ? values.join("; ") : INFORMATION_NOT_AVAILABLE);

/** A list with an "Other" value: the user's text replaces "Other". */
const listWithOther = (values: string[] | null | undefined, other: string | null | undefined): ReportCell =>
	list(entityNames(values, other));

// MARK: Table 1

export const table1Columns = (ctx: ClimateActionContext): ReportColumn[] => {
	const t = (key: string) => ctx.text(key);
	const count = (key: string): ReportColumn => ({ header: t(key), type: ReportColumnType.COUNT });
	return [
		{ header: t("actionId"), width: 12 },
		{ header: t("typeOfSupport"), width: 18 },
		{ header: t("actionTitle"), width: 50 },
		{ header: t("actionStatus"), width: 22 },
		{ header: t("actionDescription"), width: 40 },
		{ header: t("institutionResponsible"), width: 30 },
		{ header: t("nationalEntities"), width: 36 },
		{ header: t("internationalEntities"), width: 36 },
		{ header: t("sector"), width: 18 },
		{ header: t("subSector"), width: 22 },
		{ header: t("startYear"), width: 26 },
		{ header: t("targetYear"), width: 26 },
		{ header: t("natAnchor"), width: 30 },
		{ header: t("policyReference"), width: 30 },
		{ header: t("nsdpReference"), width: 26 },
		{ header: t("sdgs"), width: 30 },
		...kpiColumns(t),
		count("programmeCount"),
		count("projectCount"),
		count("activityCount"),
	];
};

/** The cells of an action that repeat on every one of its rows. */
const actionCells = (action: ActionReportRow): ReportCell[] => [
	action.actionId,
	orNotAvailable(action.type),
	action.title,
	orNotAvailable(action.status),
	orNotAvailable(action.description),
	listWithOther(action.institutionResponsible ? [action.institutionResponsible] : [], action.institutionResponsibleOther),
	list(action.nationalImplementingEntities),
	list(action.internationalImplementingEntities),
	orNotAvailable(action.sector),
	// A subsector exists for some sectors only: for the others it does not apply.
	action.subSector ?? NOT_APPLICABLE,
	yearOrNotAvailable(action.startYear),
	yearOrNotAvailable(action.targetYear),
	listWithOther(action.natAnchor, action.natAnchorOther),
	listWithOther(action.policyReference, action.policyReferenceOther),
	orNotAvailable(action.nsdpReference),
	list(action.contributionToSdgs),
];

/** One row per KPI of the action; an action without KPIs has one row. The counts are on the first row only. */
export const table1Rows = (action: ActionReportRow, kpis: ReportKpi[]): ReportCell[][] => {
	const counts: ReportCell[] = [action.programmeCount, action.projectCount, action.activityCount];
	const kpiRows = kpis.length > 0 ? kpis.map(kpiCells) : [noKpiCells()];
	return kpiRows.map((kpi, index) => [
		...actionCells(action),
		...kpi,
		...(index === 0 ? counts : counts.map(() => null)),
	]);
};

// MARK: Table 2

export const table2Columns = (ctx: ClimateActionContext): ReportColumn[] => {
	const t = (key: string) => ctx.text(key);
	return [
		{ header: t("activityId"), width: 12 },
		{ header: t("activityTitle"), width: 40 },
		{ header: t("activityDescription"), width: 40 },
		{ header: t("relatedAction"), width: 40 },
		{ header: t("relatedProgramme"), width: 30 },
		{ header: t("relatedProject"), width: 30 },
		{ header: t("gipActivityCode"), width: 22 },
		{ header: t("gipProjectCode"), width: 22 },
		{ header: t("gipNppCode"), width: 22 },
		{ header: t("additionalFundingProposalNo"), width: 26 },
		{ header: t("projectLocation"), width: 26 },
		{ header: t("activityStatus"), width: 22 },
		// The client's sheets space "(s)" differently in the two tables; the headings follow them.
		{ header: t("activityNationalEntities"), width: 36 },
		{ header: t("activityInternationalEntities"), width: 36 },
		{ header: t("recipientEntities"), width: 30 },
		{ header: t("startYear"), width: 26 },
		{ header: t("endYear"), width: 26 },
		{ header: t("expectedTimeFrame"), width: 22 },
		{ header: t("expectedUse"), width: 40 },
		...kpiColumns(t),
	];
};

const activityCells = (activity: ActivityReportRow): ReportCell[] => [
	activity.activityId,
	activity.title,
	orNotAvailable(activity.description),
	// An activity without an action, programme or project has no title for it: it does not apply.
	activity.actionTitle ?? NOT_APPLICABLE,
	activity.programmeTitle ?? NOT_APPLICABLE,
	activity.projectTitle ?? NOT_APPLICABLE,
	orNotAvailable(activity.gipActivityCode),
	orNotAvailable(activity.gipProjectCode),
	orNotAvailable(activity.gipNppCode),
	orNotAvailable(activity.additionalFundingProposalNo),
	orNotAvailable(activity.projectLocation),
	orNotAvailable(activity.status),
	list(entityNames(activity.nationalImplementingEntity, activity.nationalImplementingEntityOther)),
	list(entityNames(activity.internationalImplementingEntity, activity.internationalImplementingEntityOther)),
	list(activity.recipientEntities ?? []),
	yearOrNotAvailable(activity.startYear),
	yearOrNotAvailable(activity.endYear),
	orNotAvailable(activity.expectedTimeFrame),
	orNotAvailable(activity.expectedUseImpactsResults),
];

/**
 * One row per KPI of the activity: its action's, programme's and project's KPIs, then its own (the
 * set of the KPI status, TRAN-280). A parent KPI shows what the rule in use says (reportAchieved).
 * An activity without KPIs has one row.
 */
export const table2Rows = (
	activity: ActivityReportRow,
	kpis: ActivityReportKpi[],
	rule: ParentKpiRule
): ReportCell[][] => {
	const shown = reportKpis(kpis, rule);
	const kpiRows =
		shown.length > 0
			? shown.map((kpi) => kpiCells({ ...kpi, achieved: reportAchieved(kpi, rule) }))
			: [noKpiCells()];
	return kpiRows.map((kpi) => [...activityCells(activity), ...kpi]);
};

// MARK: Workbook

/** The two sheets: actions by Action ID, activities by Activity ID. */
export const climateActionSheets = (
	actions: ActionReportRow[],
	actionKpis: Map<string, ReportKpi[]>,
	activities: ActivityReportRow[],
	activityKpis: Map<string, ActivityReportKpi[]>,
	ctx: ClimateActionContext
): ReportSheet[] => {
	const t = (key: string) => ctx.text(key);
	return [
		{
			name: t("table1Sheet"),
			title: t("table1Title"),
			lines: [t("table1Row"), t("table1Note"), ctx.filterLine],
			columns: table1Columns(ctx),
			rows: actions.flatMap((action) => table1Rows(action, actionKpis.get(action.actionId) ?? [])),
		},
		{
			name: t("table2Sheet"),
			title: t("table2Title"),
			lines: [t("table2Row"), t(`parentKpiNote.${ctx.rule}`), ctx.filterLine],
			columns: table2Columns(ctx),
			rows: activities.flatMap((activity) =>
				table2Rows(activity, activityKpis.get(activity.activityId) ?? [], ctx.rule)
			),
		},
	];
};
