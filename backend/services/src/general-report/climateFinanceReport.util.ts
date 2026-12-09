import { RECEIVED_INSTRUMENT_COLUMNS, ReceivedInstrumentColumn } from "../enums/generalReport.enum";
import { SupportDirection } from "../enums/support.enum";
import { INFORMATION_NOT_AVAILABLE } from "../util/informationNotAvailable";
import {
	NOT_APPLICABLE,
	ReportCell,
	ReportColumn,
	ReportColumnType,
	ReportSheet,
} from "../util/reportWorkbook.util";
import { ActionReportRow, ActivityReportRow, SupportReportRow } from "./generalReport.types";

/**
 * The Climate finance report (TRAN-282): Table 1, one row per action, and Table 2, one row per
 * activity and support record, laid out as in the client's sample sheets (`CF Report Table 1 Sample`,
 * `CF Report Table 2 Sample`). A cell that does not apply says "Not applicable".
 */

/** The report's texts, looked up by key (generalReport.climateFinance.*), with {} placeholders. */
export type ReportText = (key: string, args?: string[]) => string;

export interface ClimateFinanceContext {
	currency: string;
	/** "Currency: … · Type of Support: … · Sector Affected: … · Downloaded: …" */
	filterLine: string;
	/** "All amounts shown in USD (selected currency)." */
	currencyLine: string;
	text: ReportText;
}

export const INSTRUMENT_KEYS: Record<ReceivedInstrumentColumn, string> = {
	Grant: "receivedGrant",
	"Concessional Loan": "receivedConcessionalLoan",
	"Non-concessional Loan": "receivedNonConcessionalLoan",
	Equity: "receivedEquity",
	Guarantee: "receivedGuarantee",
	Insurance: "receivedInsurance",
	"Aid-in-kind": "receivedAidInKind",
	"Loan (type not stated)": "receivedLoan",
	"Multiple instruments": "receivedMultipleInstruments",
	Other: "receivedOther",
};

export const orNotApplicable = (value: ReportCell): ReportCell =>
	value === null || value === undefined ? NOT_APPLICABLE : value;

/** Investment needs not entered (null) are "Information not available"; 0 stays 0. */
const orNotAvailable = (value: number | null): ReportCell =>
	value === null ? INFORMATION_NOT_AVAILABLE : value;

// MARK: Table 1

export const table1Columns = (ctx: ClimateFinanceContext): ReportColumn[] => {
	const t = (key: string, args?: string[]) => ctx.text(key, args);
	const note = t("totalNote");
	return [
		{ header: t("actionId"), width: 12 },
		{ header: t("typeOfSupport"), width: 18 },
		{ header: t("actionTitle"), width: 50 },
		{ header: t("sector"), width: 18 },
		{ header: t("subSector"), width: 24 },
		{ header: t("estimatedInvestmentNeeds", [ctx.currency]), type: ReportColumnType.AMOUNT },
		{ header: t("conditionality"), type: ReportColumnType.PERCENT },
		{ header: t("supportNeeded", [ctx.currency]), type: ReportColumnType.AMOUNT },
		{ header: t("activityCount"), type: ReportColumnType.COUNT, width: 16 },
		{ header: t("supportCount"), type: ReportColumnType.COUNT, width: 16 },
		{ header: t("totalReceived") + note, type: ReportColumnType.AMOUNT, width: 30 },
		{ header: t("totalCommitted") + note, type: ReportColumnType.AMOUNT, width: 30 },
		{ header: t("totalNeeded") + note, type: ReportColumnType.AMOUNT, width: 30 },
	];
};

/**
 * One row per action. The three totals follow the workbook (sheet `Climate Finance`, C20 to C22):
 * the sums of Table 2's "Amount Received – Total" (international support received: the ten
 * instrument columns), "Amount Committed – Total" and "Amount Needed" for the action's activities.
 */
export const table1Row = (action: ActionReportRow): ReportCell[] => {
	const needs = action.investmentNeeds;
	return [
		action.actionId,
		action.type,
		action.title,
		action.sector,
		action.subSector,
		orNotAvailable(needs.estimatedInvestmentNeeds),
		needs.conditionality === null ? INFORMATION_NOT_AVAILABLE : needs.conditionality / 100,
		orNotAvailable(needs.supportNeeded),
		action.activityCount,
		action.supportCount,
		action.internationalSupportTotals.received,
		action.supportTotals.committed,
		action.supportTotals.needed,
	];
};

// MARK: Table 2

export const table2Columns = (ctx: ClimateFinanceContext): ReportColumn[] => {
	const t = (key: string) => ctx.text(key);
	const amount = (key: string): ReportColumn => ({ header: t(key), type: ReportColumnType.AMOUNT });
	return [
		{ header: t("activityId"), width: 12 },
		{ header: t("activityTitle"), width: 40 },
		{ header: t("relatedAction"), width: 40 },
		{ header: t("relatedProgramme"), width: 30 },
		{ header: t("relatedProject"), width: 30 },
		{ header: t("typeOfSupport"), width: 18 },
		{ header: t("sector"), width: 18 },
		{ header: t("direction"), width: 16 },
		{ header: t("channel"), width: 18 },
		{ header: t("internationalInstrument"), width: 24 },
		{ header: t("nationalInstrument"), width: 24 },
		{ header: t("internationalSource"), width: 30 },
		{ header: t("financingStatus"), width: 16 },
		...RECEIVED_INSTRUMENT_COLUMNS.map((column) => amount(INSTRUMENT_KEYS[column])),
		amount("receivedTotal"),
		amount("nationalBudgetTotal"),
		amount("committedTotal"),
		{ header: t("pipelineStatus"), width: 24 },
		amount("amountNeeded"),
	];
};

/** A value the user may not have entered for a record it applies to: Information not available. */
const textOrNotAvailable = (value: string | null | undefined): string => value || INFORMATION_NOT_AVAILABLE;

/** The cells of one support record, by name. Shared by the Climate finance and Donor reports. */
export const supportValues = (support: SupportReportRow) => {
	const { amounts, international } = support;
	const needed = support.direction === SupportDirection.NEEDED;
	return {
		direction: support.direction as ReportCell,
		// Not applicable for the other kind of record; Information not available when the column
		// applies but nothing was entered.
		channel: (international ? textOrNotAvailable(support.internationalSupportChannel) : NOT_APPLICABLE) as ReportCell,
		internationalInstrument: (international
			? textOrNotAvailable(support.internationalFinancialInstrument)
			: NOT_APPLICABLE) as ReportCell,
		nationalInstrument: (international
			? NOT_APPLICABLE
			: textOrNotAvailable(support.nationalFinancialInstrument)) as ReportCell,
		internationalSource: (international
			? textOrNotAvailable(support.internationalSource.join("; "))
			: NOT_APPLICABLE) as ReportCell,
		financingStatus: (needed ? NOT_APPLICABLE : support.financingStatus) as ReportCell,
		receivedByInstrument: RECEIVED_INSTRUMENT_COLUMNS.map((column) =>
			orNotApplicable(amounts.receivedByInstrument[column])
		),
		// "Amount Received – Total" is the total of the ten international instrument columns.
		receivedTotal: orNotApplicable(international ? amounts.receivedTotal : null),
		nationalBudgetTotal: orNotApplicable(amounts.nationalBudgetTotal),
		committedTotal: orNotApplicable(amounts.committedTotal),
		pipelineStatus: (needed ? support.pipelineStatusOther || support.pipelineStatus : NOT_APPLICABLE) as ReportCell,
		amountNeeded: orNotApplicable(amounts.needed),
	};
};

/** The 21 support columns of one record, from "Support Needed or Received" to "Amount Needed". */
export const supportCells = (support: SupportReportRow): ReportCell[] => {
	const v = supportValues(support);
	return [
		v.direction,
		v.channel,
		v.internationalInstrument,
		v.nationalInstrument,
		v.internationalSource,
		v.financingStatus,
		...v.receivedByInstrument,
		v.receivedTotal,
		v.nationalBudgetTotal,
		v.committedTotal,
		v.pipelineStatus,
		v.amountNeeded,
	];
};

/** One row per support record; an activity without support gets one row with the support columns empty. */
export const table2Rows = (activity: ActivityReportRow): ReportCell[][] => {
	const activityCells: ReportCell[] = [
		activity.activityId,
		activity.title,
		orNotApplicable(activity.actionTitle),
		orNotApplicable(activity.programmeTitle),
		orNotApplicable(activity.projectTitle),
		orNotApplicable(activity.type),
		activity.sector,
	];
	if (activity.support.length === 0) return [activityCells];
	return activity.support.map((support) => [...activityCells, ...supportCells(support)]);
};

// MARK: Workbook

/** The two sheets, in the report's order: action rows by Action ID, activity rows by Activity ID. */
export const climateFinanceSheets = (
	actions: ActionReportRow[],
	activities: ActivityReportRow[],
	ctx: ClimateFinanceContext
): ReportSheet[] => {
	const t = (key: string) => ctx.text(key);
	return [
		{
			name: t("table1Sheet"),
			title: t("table1Title"),
			lines: [t("table1Row"), ctx.filterLine],
			columns: table1Columns(ctx),
			rows: actions.map(table1Row),
		},
		{
			name: t("table2Sheet"),
			title: t("table2Title"),
			lines: [t("table2Row"), ctx.filterLine, ctx.currencyLine],
			columns: table2Columns(ctx),
			rows: activities.flatMap(table2Rows),
		},
	];
};
