import { RECEIVED_INSTRUMENT_COLUMNS } from "../enums/generalReport.enum";
import { INFORMATION_NOT_AVAILABLE, yearOrNotAvailable } from "../util/informationNotAvailable";
import { ActivityOwnKpi } from "../util/kpiProgress.util";
import { OTHER_CODES } from "../util/otherSpecify";
import {
	NOT_APPLICABLE,
	ReportCell,
	ReportColumn,
	ReportColumnType,
	ReportSheet,
} from "../util/reportWorkbook.util";
import { INSTRUMENT_KEYS, orNotApplicable, supportValues } from "./climateFinanceReport.util";
import { ActivityReportRow, SupportReportRow } from "./generalReport.types";

/**
 * The Donor report (TRAN-284): one sheet, laid out as in the client's sample sheet
 * (`DF Report Table 1 Sample`). One row per activity, support record and KPI: the activity's details
 * are repeated on every row, and the support record's amounts are shown once, on the first of its
 * KPI rows, so that adding up a column does not count them again. A cell that does not apply says
 * "Not applicable"; a value that was never entered says "Information not available".
 */

export type ReportText = (key: string, args?: string[]) => string;

export interface DonorReportContext {
	/** Heading and title texts of the Donor report (generalReport.donor.*). */
	text: ReportText;
	/** Headings shared with the Climate finance report (generalReport.climateFinance.*). */
	shared: ReportText;
	/** "Currency: USD · International Source: … · Downloaded: …" */
	filterLine: string;
	/** "All amounts shown in USD (selected currency)." */
	currencyLine: string;
}

/** A list of entities as one cell; "Other" is replaced by what the user typed for it. */
const entities = (values: string[], other: string | null): string[] =>
	values
		.map((value) => (OTHER_CODES.includes(value) && other?.trim() ? other.trim() : value))
		.filter((value) => !!value);

/** National and international implementing entities as one cell, e.g. "A; B", or Information not available. */
export const implementingEntities = (activity: ActivityReportRow): ReportCell => {
	const all = [
		...entities(activity.nationalImplementingEntity, activity.nationalImplementingEntityOther),
		...entities(activity.internationalImplementingEntity, activity.internationalImplementingEntityOther),
	];
	return all.length > 0 ? all.join("; ") : INFORMATION_NOT_AVAILABLE;
};

/** The cell for a value the user may have left empty: Information not available. */
const orNotAvailable = (value: string | number | null | undefined): ReportCell =>
	value === null || value === undefined || value === "" ? INFORMATION_NOT_AVAILABLE : value;

/**
 * The KPI columns, each with its heading text key, type, width and the cell it shows. The columns,
 * the cells of a KPI row and the cells of an activity without KPIs all come from this one list, so
 * they cannot get out of step.
 */
interface KpiField {
	key: string;
	type?: ReportColumnType;
	width?: number;
	cell: (kpi: ActivityOwnKpi) => ReportCell;
}

const KPI_FIELDS: KpiField[] = [
	{ key: "kpiName", width: 30, cell: (kpi) => kpi.name },
	{ key: "kpiUnit", width: 16, cell: (kpi) => kpi.unit },
	{ key: "kpiType", width: 22, cell: (kpi) => orNotAvailable(kpi.kpiType) },
	{ key: "kpiBaseline", type: ReportColumnType.AMOUNT, cell: (kpi) => orNotAvailable(kpi.baseline) },
	{ key: "kpiExpected", type: ReportColumnType.AMOUNT, cell: (kpi) => kpi.expected },
	{ key: "kpiTargetDescription", width: 40, cell: (kpi) => orNotAvailable(kpi.targetDescription) },
	// Not reported yet stays empty (TRAN-275), so the column stays numeric; a real 0 stays 0.
	{ key: "kpiAchieved", type: ReportColumnType.AMOUNT, cell: (kpi) => kpi.achieved },
];

export const donorColumns = (ctx: DonorReportContext): ReportColumn[] => {
	const t = (key: string) => ctx.text(key);
	const s = (key: string) => ctx.shared(key);
	const amount = (header: string): ReportColumn => ({ header, type: ReportColumnType.AMOUNT });
	return [
		{ header: s("activityId"), width: 12 },
		{ header: s("activityTitle"), width: 40 },
		{ header: s("typeOfSupport"), width: 18 },
		{ header: s("sector"), width: 18 },
		{ header: t("additionalFundingProposalNo"), width: 20 },
		{ header: t("activityStatus"), width: 22 },
		{ header: t("implementingEntities"), width: 36 },
		{ header: t("recipientEntities"), width: 30 },
		{ header: t("startYear"), width: 26 },
		{ header: t("endYear"), width: 26 },
		{ header: t("meansOfImplementation"), width: 30 },
		{ header: s("direction"), width: 16 },
		{ header: s("internationalInstrument"), width: 24 },
		{ header: s("financingStatus"), width: 16 },
		...RECEIVED_INSTRUMENT_COLUMNS.map((column) => amount(s(INSTRUMENT_KEYS[column]))),
		amount(s("receivedTotal")),
		amount(s("committedTotal")),
		{ header: s("pipelineStatus"), width: 24 },
		amount(s("amountNeeded")),
		...KPI_FIELDS.map((field) => ({ header: t(field.key), type: field.type, width: field.width })),
	];
};

const activityCells = (activity: ActivityReportRow): ReportCell[] => [
	activity.activityId,
	activity.title,
	// The type of support is that of the activity's action: an activity without an action has none,
	// so "Not applicable" (as in the Climate finance report), unlike the values left empty by the user.
	orNotApplicable(activity.type),
	orNotAvailable(activity.sector),
	orNotAvailable(activity.additionalFundingProposalNo),
	activity.status,
	implementingEntities(activity),
	activity.recipientEntities.length > 0 ? activity.recipientEntities.join("; ") : INFORMATION_NOT_AVAILABLE,
	yearOrNotAvailable(activity.startYear),
	yearOrNotAvailable(activity.endYear),
	orNotAvailable(activity.meansOfImplementation),
];

/** Support record: the descriptive cells (repeated on each KPI row) and the amounts (shown once). */
const supportParts = (support: SupportReportRow) => {
	const v = supportValues(support);
	return {
		before: [v.direction, v.internationalInstrument, v.financingStatus],
		amounts: [...v.receivedByInstrument, v.receivedTotal, v.committedTotal],
		pipelineStatus: v.pipelineStatus,
		amountNeeded: v.amountNeeded,
	};
};

const kpiCells = (kpi: ActivityOwnKpi): ReportCell[] => KPI_FIELDS.map((field) => field.cell(kpi));

/** KPI columns of an activity without KPIs of its own. */
const NO_KPI_CELLS: ReportCell[] = KPI_FIELDS.map(() => NOT_APPLICABLE);

/**
 * The rows of one activity: for each support record one row per own KPI. The amounts are on the
 * first row of each record only; an activity without KPIs gets one row per record with
 * "Not applicable" in the KPI columns.
 *
 * The report is the donor's support records, so an activity without any (none from the chosen
 * source) has no rows. The activity rows already leave such activities out (buildActivityRows,
 * with the source filter); this does not add them back.
 */
export const donorRows = (activity: ActivityReportRow, kpis: ActivityOwnKpi[]): ReportCell[][] => {
	const rows: ReportCell[][] = [];
	for (const support of activity.support) {
		const part = supportParts(support);
		const kpiRows = kpis.length > 0 ? kpis.map(kpiCells) : [NO_KPI_CELLS];
		kpiRows.forEach((kpi, index) => {
			const first = index === 0;
			rows.push([
				...activityCells(activity),
				...part.before,
				...(first ? part.amounts : part.amounts.map(() => null)),
				part.pipelineStatus,
				first ? part.amountNeeded : null,
				...kpi,
			]);
		});
	}
	return rows;
};

/** The one sheet of the report, rows ordered by Activity ID (as the activity rows already are). */
export const donorSheets = (
	activities: ActivityReportRow[],
	kpisByActivity: Map<string, ActivityOwnKpi[]>,
	ctx: DonorReportContext
): ReportSheet[] => [
	{
		name: ctx.text("sheet"),
		title: ctx.text("title"),
		lines: [ctx.text("row"), ctx.text("amountsNote"), ctx.text("sharedSourcesNote"), ctx.filterLine, ctx.currencyLine],
		columns: donorColumns(ctx),
		rows: activities.flatMap((activity) => donorRows(activity, kpisByActivity.get(activity.activityId) ?? [])),
	},
];
