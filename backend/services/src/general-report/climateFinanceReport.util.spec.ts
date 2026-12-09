import { RECEIVED_INSTRUMENT_COLUMNS, ReceivedInstrumentColumn } from "../enums/generalReport.enum";
import { FinanceNature, SupportDirection } from "../enums/support.enum";
import { NOT_APPLICABLE, ReportColumnType } from "../util/reportWorkbook.util";
import * as texts from "../i18n/en/generalReport.json";
import {
	ClimateFinanceContext,
	climateFinanceSheets,
	table1Columns,
	table1Row,
	table2Columns,
	table2Rows,
} from "./climateFinanceReport.util";
import { ActionReportRow, ActivityReportRow, SupportReportRow } from "./generalReport.types";

const INA = "Information not available";

/** The English texts, with {} filled in order, as HelperService.formatReqMessagesString does. */
const text = (key: string, args: string[] = []) => {
	const parts = (texts.climateFinance as Record<string, string>)[key].split("{}");
	return parts.reduce((out, part, i) => out + part + (i < args.length ? args[i] : ""), "");
};
const ctx = (currency = "USD"): ClimateFinanceContext => ({
	currency,
	filterLine: "Currency: USD · Type of Support: All · Sector Affected: All · Downloaded: 2026-12-08",
	currencyLine: `All amounts shown in ${currency} (selected currency).`,
	text,
});

const NOTE =
	" (Note: This value is not comparable to the Estimated Investment Needs or Support Needed values, " +
	"as this activity may be linked to more than one action)";

/** Headings of the client's sample sheets (trailing spaces trimmed). */
const SAMPLE_TABLE_1 = [
	"Action ID",
	"Type of Support",
	"Title of Action",
	"Sector Affected",
	"Subsector",
	"Estimated investment needs (USD)",
	"Conditionality (% of estimated investment needs expected to come as support)",
	"Support Needed (USD)",
	"Total number of activities linked to the action",
	"Total number of support linked to the action",
	"Total value of support linked to the action - Received" + NOTE,
	"Total value of support linked to the action - Committed" + NOTE,
	"Total value of support linked to the action - Needed" + NOTE,
];
const SAMPLE_TABLE_2 = [
	"Activity ID",
	"Title of Activity",
	"Title of Related Action",
	"Title of Related Programme",
	"Title of Related Project",
	"Type of Support",
	"Sector Affected",
	"Support Needed or Received",
	"Channel of Support",
	"International Financial Instrument",
	"National Financial Instrument",
	"International Source",
	"Financing Status",
	"Amount Received – Grant",
	"Amount Received – Concessional Loan",
	"Amount Received – Non-concessional Loan",
	"Amount Received – Equity",
	"Amount Received – Guarantee",
	"Amount Received – Insurance",
	"Amount Received – Aid-in-kind",
	"Amount Received – Loan",
	"Amount Received – Multiple instruments",
	"Amount Received – Other",
	"Amount Received – Total",
	"National Budget Allocation – Total",
	"Amount Committed – Total",
	"Pipeline Status",
	"Amount Needed",
];

const action = (values: Partial<ActionReportRow> = {}): ActionReportRow =>
	({
		actionId: "A1",
		type: "Adaptation",
		title: "A1 title",
		sector: "Agriculture",
		subSector: "Agriculture",
		investmentNeeds: {
			estimatedInvestmentNeeds: 28500000,
			conditionality: 95,
			supportNeeded: 27075000,
			exchangeRate: 119,
			internationalSource: null,
		},
		activityCount: 2,
		supportCount: 3,
		supportTotals: { received: 150, committed: 40, needed: 70 },
		internationalSupportTotals: { received: 100, committed: 30, needed: 50 },
		...values,
	} as ActionReportRow);

const instruments = (column?: ReceivedInstrumentColumn, amount?: number) =>
	Object.fromEntries(
		RECEIVED_INSTRUMENT_COLUMNS.map((c) => [c, c === column ? amount : null])
	) as Record<ReceivedInstrumentColumn, number | null>;

type SupportValues = Partial<Omit<SupportReportRow, "amounts">> & {
	amounts?: Partial<SupportReportRow["amounts"]>;
};

const support = (values: SupportValues) =>
	({
		supportId: "S1",
		direction: SupportDirection.RECEIVED,
		financeNature: FinanceNature.INTERNATIONAL,
		international: true,
		internationalSupportChannel: "Bilateral",
		internationalFinancialInstrument: "Aid-in-kind",
		nationalFinancialInstrument: null,
		internationalSource: ["New Zealand (MFAT)", "Australia (DFAT / ACIAR)"],
		financingStatus: "Received",
		pipelineStatus: null,
		pipelineStatusOther: null,
		...values,
		amounts: {
			receivedByInstrument: instruments(),
			receivedTotal: null,
			nationalBudgetTotal: null,
			committedTotal: null,
			needed: null,
			...values.amounts,
		},
	} as SupportReportRow);

const activity = (values: Partial<ActivityReportRow> = {}): ActivityReportRow =>
	({
		activityId: "T1",
		title: "RESSET",
		actionTitle: "M1 title",
		programmeTitle: null,
		projectTitle: null,
		type: "Mitigation",
		sector: "Energy",
		support: [],
		...values,
	} as ActivityReportRow);

/** Table 2 row as { heading: value }, to read the 28 columns by name. */
const byHeading = (row: unknown[]) => Object.fromEntries(SAMPLE_TABLE_2.map((h, i) => [h, row[i]]));

describe("Climate finance report (TRAN-282)", () => {
	it("Table 1 and Table 2 have the client's sample headings, in order", () => {
		expect(table1Columns(ctx()).map((c) => c.header)).toEqual(SAMPLE_TABLE_1);
		expect(table2Columns(ctx()).map((c) => c.header)).toEqual(SAMPLE_TABLE_2);
		expect(table2Columns(ctx())).toHaveLength(28);
	});

	it("the currency is in the Table 1 headings and the Table 2 currency line", () => {
		const headers = table1Columns(ctx("VUV")).map((c) => c.header);
		expect(headers).toContain("Estimated investment needs (VUV)");
		expect(headers).toContain("Support Needed (VUV)");
		const [, table2] = climateFinanceSheets([], [], ctx("VUV"));
		expect(table2.lines).toContain("All amounts shown in VUV (selected currency).");
	});

	it("number columns are typed: amounts, counts, conditionality as a percentage", () => {
		const types = table1Columns(ctx()).map((c) => c.type ?? ReportColumnType.TEXT);
		const { AMOUNT, PERCENT } = ReportColumnType;
		expect(types.slice(5, 8)).toEqual([AMOUNT, PERCENT, AMOUNT]);
		expect(types.slice(8, 10)).toEqual([ReportColumnType.COUNT, ReportColumnType.COUNT]);
		const amounts = table2Columns(ctx()).filter((c) => c.type === ReportColumnType.AMOUNT);
		expect(amounts).toHaveLength(14);
	});

	describe("Table 1", () => {
		it("investment needs; conditionality 95 becomes 0.95; totals as in the workbook", () => {
			expect(table1Row(action())).toEqual([
				"A1",
				"Adaptation",
				"A1 title",
				"Agriculture",
				"Agriculture",
				28500000,
				0.95,
				27075000,
				2,
				3,
				100, // Received: international only (sum of "Amount Received – Total")
				40, // Committed: all records
				70, // Needed: all records
			]);
		});

		it("investment needs not entered are 'Information not available'; 0 stays 0", () => {
			const none = action({
				investmentNeeds: {
					estimatedInvestmentNeeds: null,
					conditionality: null,
					supportNeeded: null,
					exchangeRate: null,
					internationalSource: null,
				},
			});
			expect(table1Row(none).slice(5, 8)).toEqual([INA, INA, INA]);
			const zero = action({
				investmentNeeds: {
					estimatedInvestmentNeeds: 0,
					conditionality: 0,
					supportNeeded: 0,
					exchangeRate: 1,
					internationalSource: null,
				},
			});
			expect(table1Row(zero).slice(5, 8)).toEqual([0, 0, 0]);
		});
	});

	describe("Table 2", () => {
		it("received international: amount in its instrument column, others Not applicable", () => {
			const record = support({
				amounts: { receivedByInstrument: instruments("Aid-in-kind", 500), receivedTotal: 500 },
			});
			const row = byHeading(table2Rows(activity({ support: [record] }))[0]);
			expect(row["Amount Received – Aid-in-kind"]).toBe(500);
			expect(row["Amount Received – Grant"]).toBe(NOT_APPLICABLE);
			expect(row["Amount Received – Total"]).toBe(500);
			expect(row["National Budget Allocation – Total"]).toBe(NOT_APPLICABLE);
			expect(row["Amount Committed – Total"]).toBe(NOT_APPLICABLE);
			expect(row["Pipeline Status"]).toBe(NOT_APPLICABLE);
			expect(row["Amount Needed"]).toBe(NOT_APPLICABLE);
			expect(row["International Source"]).toBe("New Zealand (MFAT); Australia (DFAT / ACIAR)");
			expect(row["National Financial Instrument"]).toBe(NOT_APPLICABLE);
			expect(row["Financing Status"]).toBe("Received");
			expect(row["Title of Related Programme"]).toBe(NOT_APPLICABLE);
			expect(row["Title of Related Project"]).toBe(NOT_APPLICABLE);
		});

		it("needed: Financing Status Not applicable, the 'Others' pipeline text, the amount needed", () => {
			const record = support({
				direction: SupportDirection.NEEDED,
				financingStatus: null,
				pipelineStatus: "Others",
				pipelineStatusOther: "Awaiting board approval",
				amounts: { needed: 55210 },
			});
			const row = byHeading(table2Rows(activity({ support: [record] }))[0]);
			expect(row["Support Needed or Received"]).toBe("Needed");
			expect(row["Financing Status"]).toBe(NOT_APPLICABLE);
			expect(row["Pipeline Status"]).toBe("Awaiting board approval");
			expect(row["Amount Needed"]).toBe(55210);
			expect(row["Amount Received – Total"]).toBe(NOT_APPLICABLE);
		});

		it("committed: only Amount Committed – Total", () => {
			const record = support({ financingStatus: "Committed", amounts: { committedTotal: 2000 } });
			const row = byHeading(table2Rows(activity({ support: [record] }))[0]);
			expect(row["Amount Committed – Total"]).toBe(2000);
			expect(row["Amount Received – Total"]).toBe(NOT_APPLICABLE);
		});

		it("national: international columns Not applicable, received total Not applicable, budget filled", () => {
			const record = support({
				financeNature: FinanceNature.NATIONAL,
				international: false,
				internationalSupportChannel: null,
				internationalFinancialInstrument: null,
				nationalFinancialInstrument: "National Budget",
				internationalSource: [],
				amounts: { receivedTotal: 500, nationalBudgetTotal: 500 },
			});
			const row = byHeading(table2Rows(activity({ support: [record] }))[0]);
			expect(row["Channel of Support"]).toBe(NOT_APPLICABLE);
			expect(row["International Financial Instrument"]).toBe(NOT_APPLICABLE);
			expect(row["International Source"]).toBe(NOT_APPLICABLE);
			expect(row["National Financial Instrument"]).toBe("National Budget");
			const instrumentCells = SAMPLE_TABLE_2.slice(13, 23).map((heading) => row[heading]);
			expect(instrumentCells).toEqual(Array(10).fill(NOT_APPLICABLE));
			expect(row["Amount Received – Total"]).toBe(NOT_APPLICABLE);
			expect(row["National Budget Allocation – Total"]).toBe(500);
		});

		it("a cell that applies but was not entered says Information not available, not blank", () => {
			const international = support({
				internationalSupportChannel: null,
				internationalFinancialInstrument: null,
				internationalSource: [],
			});
			const row = byHeading(table2Rows(activity({ support: [international] }))[0]);
			expect(row["Channel of Support"]).toBe(INA);
			expect(row["International Financial Instrument"]).toBe(INA);
			expect(row["International Source"]).toBe(INA);
			expect(row["National Financial Instrument"]).toBe(NOT_APPLICABLE);

			const national = support({
				financeNature: FinanceNature.NATIONAL,
				international: false,
				nationalFinancialInstrument: null,
			});
			const nationalRow = byHeading(table2Rows(activity({ support: [national] }))[0]);
			expect(nationalRow["National Financial Instrument"]).toBe(INA);
			expect(nationalRow["Channel of Support"]).toBe(NOT_APPLICABLE);
		});

		it("one row per record; an activity without support: one row; without action: Not applicable", () => {
			const records = [support({ supportId: "S1" }), support({ supportId: "S2" })];
			const two = table2Rows(activity({ support: records }));
			expect(two).toHaveLength(2);
			const alone = table2Rows(activity({ actionTitle: null, type: null, support: [] }));
			const NA = NOT_APPLICABLE;
			expect(alone).toEqual([["T1", "RESSET", NA, NA, NA, NA, "Energy"]]);
		});

		it("Table 1 Received equals the sum of Table 2 'Amount Received – Total' for the action", () => {
			const records = [
				support({
					supportId: "S1",
					amounts: { receivedByInstrument: instruments("Grant", 60), receivedTotal: 60 },
				}),
				support({
					supportId: "S2",
					amounts: { receivedByInstrument: instruments("Equity", 40), receivedTotal: 40 },
				}),
				support({
					supportId: "S3",
					international: false,
					financeNature: FinanceNature.NATIONAL,
					amounts: { receivedTotal: 50, nationalBudgetTotal: 50 },
				}),
			];
			const rows = table2Rows(activity({ support: records })).map(byHeading);
			const sum = rows
				.map((r) => r["Amount Received – Total"])
				.filter((v): v is number => typeof v === "number")
				.reduce((a, b) => a + b, 0);
			const totals = action({ internationalSupportTotals: { received: 100, committed: 0, needed: 0 } });
			expect(table1Row(totals)[10]).toBe(sum);
		});
	});

	it("the two sheets with their titles, row descriptions, filter line and rows", () => {
		const activities = [activity(), activity({ activityId: "T2" })];
		const [table1, table2] = climateFinanceSheets([action()], activities, ctx());
		expect([table1.name, table1.title, table1.lines[0]]).toEqual([
			"Table 1",
			"Table 1: Climate Finance Needs",
			"Each Row Represents: Action Level Data",
		]);
		expect(table1.lines[1]).toContain("Currency: USD");
		expect([table2.name, table2.title, table2.lines[0]]).toEqual([
			"Table 2",
			"Table 2: Climate Finance Flows",
			"Each Row Represents: Activity + Support Combination.",
		]);
		expect(table1.rows).toHaveLength(1);
		expect(table2.rows).toHaveLength(2);
	});
});
