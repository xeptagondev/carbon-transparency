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
		{ header: t("kpiName"), width: 30 },
		{ header: t("kpiUnit"), width: 16 },
		{ header: t("kpiType"), width: 22 },
		{ header: t("kpiBaseline"), type: ReportColumnType.AMOUNT },
		{ header: t("kpiExpected"), type: ReportColumnType.AMOUNT },
		{ header: t("kpiTargetDescription"), width: 40 },
		{ header: t("kpiAchieved"), type: ReportColumnType.AMOUNT },
	];
};

/** The ten instrument columns, Amount Received – Total and Amount Committed – Total. */
const AMOUNT_COLUMNS = RECEIVED_INSTRUMENT_COLUMNS.length + 2;

const activityCells = (activity: ActivityReportRow): ReportCell[] => [
	activity.activityId,
	activity.title,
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

const kpiCells = (kpi: ActivityOwnKpi): ReportCell[] => [
	kpi.name,
	kpi.unit,
	orNotAvailable(kpi.kpiType),
	orNotAvailable(kpi.baseline),
	kpi.expected,
	orNotAvailable(kpi.targetDescription),
	// Not reported yet stays empty (TRAN-275), so the column stays numeric; a real 0 stays 0.
	kpi.achieved,
];

/** KPI columns of an activity without KPIs of its own. */
const NO_KPI_CELLS: ReportCell[] = Array(7).fill(NOT_APPLICABLE);

/**
 * The rows of one activity: for each support record (there is at least one when a donor is chosen)
 * one row per own KPI. The amounts are on the first row of each record only; an activity without
 * KPIs gets one row per record with "Not applicable" in the KPI columns.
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
				...(first ? part.amounts : Array<ReportCell>(AMOUNT_COLUMNS).fill(null)),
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
