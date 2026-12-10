import * as XLSX from "xlsx";
import { RECEIVED_INSTRUMENT_COLUMNS, ReceivedInstrumentColumn } from "../enums/generalReport.enum";
import { KpiType } from "../enums/kpi.enum";
import { FinanceNature, SupportDirection } from "../enums/support.enum";
import * as texts from "../i18n/en/generalReport.json";
import { ActivityOwnKpi } from "../util/kpiProgress.util";
import { NOT_APPLICABLE, writeReportWorkbook } from "../util/reportWorkbook.util";
import { DonorReportContext, donorColumns, donorRows, donorSheets } from "./donorReport.util";
import { ActivityReportRow, SupportReportRow } from "./generalReport.types";

const INA = "Information not available";

const fill = (template: string, args: string[] = []) =>
	template.split("{}").reduce((out, part, i) => out + part + (i < args.length ? args[i] : ""), "");
const ctx: DonorReportContext = {
	text: (key, args) => fill((texts.donor as Record<string, string>)[key], args),
	shared: (key, args) => fill((texts.climateFinance as Record<string, string>)[key], args),
	filterLine: "Currency: USD · International Source: GCF · Downloaded: 2026-12-09",
	currencyLine: "All amounts shown in USD (selected currency).",
};

/** The columns of the ticket, in order. */
const HEADINGS = [
	"Activity ID",
	"Title of Activity",
	"Type of Support",
	"Sector Affected",
	"Additional Funding Proposal No. (GEF / GCF / NCFCP IDs)",
	"Activity Status",
	"National Implementing Entity (s)/Accredited Entity",
	"International Implementing Entity (s)/Accredited Entity",
	"Recipient Entity(s)",
	"Start Year",
	"End Year",
	"Contributes to the following means of implementation",
	"Support Needed or Received",
	"International Financial Instrument",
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
	"Amount Committed – Total",
	"Pipeline Status",
	"Amount Needed",
	"KPI Name",
	"KPI Unit",
	"Type of KPI",
	"Baseline Value",
	"Expected (Target Value)",
	"Target description",
	"Achieved (Value)",
];

const instruments = (column?: ReceivedInstrumentColumn, amount?: number) =>
	Object.fromEntries(RECEIVED_INSTRUMENT_COLUMNS.map((c) => [c, c === column ? amount : null])) as Record<
		ReceivedInstrumentColumn,
		number | null
	>;

const received = (supportId: string, amount: number, values: Partial<SupportReportRow> = {}) =>
	({
		supportId,
		direction: SupportDirection.RECEIVED,
		financeNature: FinanceNature.INTERNATIONAL,
		international: true,
		internationalSupportChannel: "Bilateral",
		internationalFinancialInstrument: "Grant",
		nationalFinancialInstrument: null,
		internationalSource: ["GCF"],
		financingStatus: "Received",
		pipelineStatus: null,
		pipelineStatusOther: null,
		amounts: {
			receivedByInstrument: instruments("Grant", amount),
			receivedTotal: amount,
			nationalBudgetTotal: null,
			committedTotal: null,
			needed: null,
		},
		...values,
	} as SupportReportRow);

const activity = (values: Partial<ActivityReportRow> = {}): ActivityReportRow =>
	({
		activityId: "T1",
		title: "RESSET",
		status: "Ongoing",
		type: "Mitigation",
		sector: "Energy",
		additionalFundingProposalNo: "AFP-1",
		nationalImplementingEntity: ["DoE"],
		nationalImplementingEntityOther: null,
		internationalImplementingEntity: ["UNDP"],
		internationalImplementingEntityOther: null,
		recipientEntities: ["Vanuatu Government", "Provinces"],
		startYear: 2024,
		endYear: 2027,
		meansOfImplementation: "Technology transfer",
		support: [received("S1", 100)],
		...values,
	} as ActivityReportRow);

const kpi = (values: Partial<ActivityOwnKpi> = {}): ActivityOwnKpi => ({
	activityId: "T1",
	kpiId: 1,
	name: "Solar panels",
	unit: "units",
	kpiType: KpiType.OUTPUT,
	baseline: 10,
	expected: 100,
	targetDescription: "Install by 2027",
	achieved: 40,
	...values,
});

/** One row as { heading: value }. */
const byHeading = (row: unknown[]) => Object.fromEntries(HEADINGS.map((h, i) => [h, row[i]]));

describe("Donor report (TRAN-284)", () => {
	it("has the columns of the ticket, in order, and one sheet", () => {
		expect(donorColumns(ctx).map((c) => c.header)).toEqual(HEADINGS);
		const sheets = donorSheets([], new Map(), ctx);
		expect(sheets).toHaveLength(1);
		expect(sheets[0].lines).toContain(texts.donor.amountsNote);
		expect(sheets[0].lines).toContain(texts.donor.sharedSourcesNote);
		expect(sheets[0].lines).toContain(ctx.filterLine);
		expect(sheets[0].lines).toContain(ctx.currencyLine);
	});

	it("one row per KPI of a support record, with the activity's details on every row", () => {
		const rows = donorRows(activity(), [kpi(), kpi({ kpiId: 2, name: "Training", unit: "people" })]);
		expect(rows).toHaveLength(2);
		const [first, second] = rows.map(byHeading);
		for (const row of [first, second]) {
			expect(row["Activity ID"]).toBe("T1");
			expect(row["Additional Funding Proposal No. (GEF / GCF / NCFCP IDs)"]).toBe("AFP-1");
			expect(row["Activity Status"]).toBe("Ongoing");
			expect(row["National Implementing Entity (s)/Accredited Entity"]).toBe("DoE");
			expect(row["International Implementing Entity (s)/Accredited Entity"]).toBe("UNDP");
			expect(row["Recipient Entity(s)"]).toBe("Vanuatu Government; Provinces");
			expect(row["Start Year"]).toBe(2024);
			expect(row["Support Needed or Received"]).toBe("Received");
			expect(row["International Financial Instrument"]).toBe("Grant");
		}
		expect(first["KPI Name"]).toBe("Solar panels");
		expect(second["KPI Name"]).toBe("Training");
		expect(second["KPI Unit"]).toBe("people");
	});

	it("follows \"Others\" with the typed KPI name (TRAN-296)", () => {
		const [row] = donorRows(activity(), [kpi({ name: "Others", nameOther: "Rainwater tanks" })]).map(byHeading);
		expect(row["KPI Name"]).toBe("Others – Rainwater tanks");
	});

	it("the amounts are shown once per support record, on its first KPI row, so a column adds up correctly", () => {
		const act = activity({ support: [received("S1", 100), received("S2", 50)] });
		const rows = donorRows(act, [kpi(), kpi({ kpiId: 2 }), kpi({ kpiId: 3 })]);
		expect(rows).toHaveLength(6);
		const total = (row: unknown[]) => byHeading(row)["Amount Received – Total"];
		const grant = (row: unknown[]) => byHeading(row)["Amount Received – Grant"];
		expect(rows.map(total)).toEqual([100, null, null, 50, null, null]);
		expect(rows.map(grant)).toEqual([100, null, null, 50, null, null]);
		expect(rows.map(total).reduce((sum: number, v) => sum + ((v as number) ?? 0), 0)).toBe(150);
		// the cells that are N/A for the record stay N/A on the first row, and are empty on the others
		expect(byHeading(rows[0])["Amount Received – Equity"]).toBe(NOT_APPLICABLE);
		expect(byHeading(rows[1])["Amount Received – Equity"]).toBeNull();
		expect(byHeading(rows[0])["Amount Committed – Total"]).toBe(NOT_APPLICABLE);
	});

	it("an activity without KPIs of its own has one row per support record with Not applicable in the KPI columns", () => {
		const act = activity({ support: [received("S1", 100), received("S2", 50)] });
		const rows = donorRows(act, []);
		expect(rows).toHaveLength(2);
		for (const row of rows.map(byHeading)) {
			for (const heading of HEADINGS.slice(-7)) expect(row[heading]).toBe(NOT_APPLICABLE);
		}
		expect(rows.map((row) => byHeading(row)["Amount Received – Total"])).toEqual([100, 50]);
	});

	it("KPI values never entered say Information not available; an achieved value not reported is empty; 0 stays 0", () => {
		const old = kpi({ kpiType: null, baseline: null, targetDescription: null, achieved: null });
		const [oldRow, zeroRow] = donorRows(activity({ support: [received("S1", 100)] }), [
			old,
			kpi({ kpiId: 2, baseline: 0, achieved: 0 }),
		]).map(byHeading);
		expect(oldRow["Type of KPI"]).toBe(INA);
		expect(oldRow["Baseline Value"]).toBe(INA);
		expect(oldRow["Target description"]).toBe(INA);
		expect(oldRow["Achieved (Value)"]).toBeNull();
		expect(oldRow["Expected (Target Value)"]).toBe(100);
		expect(zeroRow["Baseline Value"]).toBe(0);
		expect(zeroRow["Achieved (Value)"]).toBe(0);
	});

	it("activity details never entered say Information not available; Other entities show the typed text", () => {
		const act = activity({
			startYear: null,
			endYear: null,
			additionalFundingProposalNo: null,
			meansOfImplementation: null,
			recipientEntities: [],
			nationalImplementingEntity: ["Other"],
			nationalImplementingEntityOther: " Local NGO ",
			internationalImplementingEntity: [],
		});
		const [row] = donorRows(act, []).map(byHeading);
		expect(row["Start Year"]).toBe(INA);
		expect(row["End Year"]).toBe(INA);
		expect(row["Additional Funding Proposal No. (GEF / GCF / NCFCP IDs)"]).toBe(INA);
		expect(row["Contributes to the following means of implementation"]).toBe(INA);
		expect(row["Recipient Entity(s)"]).toBe(INA);
		expect(row["National Implementing Entity (s)/Accredited Entity"]).toBe("Local NGO");
		expect(row["International Implementing Entity (s)/Accredited Entity"]).toBe(INA);
	});

	it("the national and the international entities are separate columns, each Information not available when none", () => {
		const entities = (values: Partial<ActivityReportRow>) => {
			const [row] = donorRows(activity(values), []).map(byHeading);
			return [
				row["National Implementing Entity (s)/Accredited Entity"],
				row["International Implementing Entity (s)/Accredited Entity"],
			];
		};
		expect(entities({ nationalImplementingEntity: [], internationalImplementingEntity: [] })).toEqual([INA, INA]);
		expect(entities({ nationalImplementingEntity: ["Other"], nationalImplementingEntityOther: "", internationalImplementingEntity: [] })).toEqual([INA, INA]);
		expect(entities({ nationalImplementingEntity: ["DoE"], internationalImplementingEntity: [] })).toEqual(["DoE", INA]);
		expect(
			entities({ nationalImplementingEntity: [], internationalImplementingEntity: ["UNDP", "Other"], internationalImplementingEntityOther: "GGGI" })
		).toEqual([INA, "UNDP; GGGI"]);
		expect(entities({ nationalImplementingEntity: ["DoE", "MoCC"], internationalImplementingEntity: ["UNDP"] })).toEqual(["DoE; MoCC", "UNDP"]);
	});

	it("a needed record shows its pipeline status and amount needed, with the received cells Not applicable", () => {
		const needed = received("S3", 0, {
			direction: SupportDirection.NEEDED,
			financingStatus: null,
			pipelineStatus: "Concept note",
			amounts: {
				receivedByInstrument: instruments(),
				receivedTotal: null,
				nationalBudgetTotal: null,
				committedTotal: null,
				needed: 75,
			},
		});
		const [row] = donorRows(activity({ support: [needed] }), [kpi()]).map(byHeading);
		expect(row["Support Needed or Received"]).toBe("Needed");
		expect(row["Financing Status"]).toBe(NOT_APPLICABLE);
		expect(row["Pipeline Status"]).toBe("Concept note");
		expect(row["Amount Needed"]).toBe(75);
		expect(row["Amount Received – Total"]).toBe(NOT_APPLICABLE);
	});

	it("every row has one cell per column, whatever the number of records and KPIs", () => {
		const width = donorColumns(ctx).length;
		const cases: [ActivityReportRow, ActivityOwnKpi[]][] = [
			[activity(), []],
			[activity(), [kpi()]],
			[activity({ support: [received("S1", 100), received("S2", 50)] }), [kpi(), kpi({ kpiId: 2 })]],
			[activity({ support: [received("S1", 100, { direction: SupportDirection.NEEDED })] }), [kpi(), kpi({ kpiId: 2 })]],
		];
		for (const [act, kpis] of cases) {
			for (const row of donorRows(act, kpis)) expect(row).toHaveLength(width);
		}
	});

	it("an activity without any support record has no rows (the report is the donor's support records)", () => {
		expect(donorRows(activity({ support: [] }), [kpi()])).toEqual([]);
		expect(donorSheets([activity({ support: [] })], new Map([["T1", [kpi()]]]), ctx)[0].rows).toEqual([]);
	});

	it("an activity without an action has no type of support: Not applicable, not Information not available", () => {
		const [row] = donorRows(activity({ type: null }), []).map(byHeading);
		expect(row["Type of Support"]).toBe(NOT_APPLICABLE);
	});

	it("a support cell that applies but was not entered says Information not available", () => {
		const record = received("S1", 100, { internationalFinancialInstrument: null });
		const [row] = donorRows(activity({ support: [record] }), []).map(byHeading);
		expect(row["International Financial Instrument"]).toBe(INA);
	});

	it("in the written file the amount columns are numbers and add up to the support records' amounts", () => {
		const acts = [
			activity({ activityId: "T1", support: [received("S1", 100), received("S2", 50)] }),
			activity({ activityId: "T2", support: [received("S3", 25)] }),
		];
		const kpis = new Map<string, ActivityOwnKpi[]>([
			["T1", [kpi(), kpi({ kpiId: 2 })]],
			["T2", [kpi({ activityId: "T2", kpiId: 3 }), kpi({ activityId: "T2", kpiId: 4 })]],
		]);
		const sheets = donorSheets(acts, kpis, ctx);
		const workbook = XLSX.read(writeReportWorkbook(sheets), { type: "buffer" });
		const sheet = workbook.Sheets[sheets[0].name];
		const column = HEADINGS.indexOf("Amount Received – Total");
		const first = 1 + sheets[0].lines.length + 1 + 1;
		let sum = 0;
		for (let row = first; row < first + 6; row++) {
			const cell = sheet[XLSX.utils.encode_cell({ r: row, c: column })];
			if (cell) {
				expect(cell.t).toBe("n");
				sum += cell.v;
			}
		}
		expect(sum).toBe(175);
	});
});
