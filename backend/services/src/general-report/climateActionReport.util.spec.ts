import * as XLSX from "xlsx";
import { KpiType } from "../enums/kpi.enum";
import * as texts from "../i18n/en/generalReport.json";
import { ActivityReportKpi, ParentKpiRule, ReportKpi } from "../util/kpiProgress.util";
import { NOT_APPLICABLE, writeReportWorkbook } from "../util/reportWorkbook.util";
import {
	ClimateActionContext,
	climateActionSheets,
	table1Columns,
	table1Rows,
	table2Columns,
	table2Rows,
} from "./climateActionReport.util";
import { ActionReportRow, ActivityReportRow } from "./generalReport.types";

const INA = "Information not available";

const fill = (template: string, args: string[] = []) =>
	template.split("{}").reduce((out, part, i) => out + part + (i < args.length ? args[i] : ""), "");
const lookup = (key: string) =>
	key.split(".").reduce((node: any, part) => node[part], texts.climateAction) as string;
const ctx = (rule = ParentKpiRule.ACTIVITY_VALUE): ClimateActionContext => ({
	text: (key, args) => fill(lookup(key), args),
	filterLine: "Type of Support: All · Sector Affected: All · Downloaded: 2026-12-09",
	rule,
});

/** Headings of the client's sample sheets, with the extra "Target description" column. */
const SAMPLE_TABLE_1 = [
	"Action ID",
	"Type of Support",
	"Title of Action",
	"Action Status",
	"Short Description of Action",
	"Institution Responsible (Department, Ministry)",
	"National Implementing Entity(s)/Accredited Entity",
	"International Implementing Entity(s)/Accredited Entity",
	"Sector Affected",
	"Subsector",
	"Start Year",
	"Target Year",
	"Anchored in a National Strategy",
	"Policy Reference",
	"NSDP Reference",
	"Contribution to SDGs",
	"KPI Name",
	"KPI Unit",
	"Type of KPI",
	"Baseline Value",
	"Expected (Target Value)",
	"Target description",
	"Achieved (Value)",
	"Total number of programmes linked to the action",
	"Total number of projects linked to the action",
	"Total number of activities linked to the action",
];
const SAMPLE_TABLE_2 = [
	"Activity ID",
	"Title of Activity",
	"Short Description of Activity",
	"Title of Related Action",
	"Title of Related Programme",
	"Title of Related Project",
	"GIP – Activity code (budget activity)",
	"Project (GIP) code",
	"GIP – NPP code",
	"Additional Funding Proposal No. (GEF / GCF / NCFCP IDs)",
	"Project Location",
	"Activity Status",
	"National Implementing Entity (s)/Accredited Entity",
	"International Implementing Entity (s)/Accredited Entity",
	"Recipient Entity(s)",
	"Start Year",
	"End Year",
	"Expected Time Frame",
	"Expected Use, Impacts, and Estimated Results",
	"KPI Name",
	"KPI Unit",
	"Type of KPI",
	"Baseline Value",
	"Expected (Target Value)",
	"Target description",
	"Achieved (Value)",
];

const action = (values: Partial<ActionReportRow> = {}): ActionReportRow =>
	({
		actionId: "A1",
		type: "Mitigation",
		title: "M1 title",
		status: "Ongoing",
		description: "About M1",
		institutionResponsible: "Ministry of Climate Change",
		institutionResponsibleOther: null,
		nationalImplementingEntities: ["DoE", "MoCC"],
		internationalImplementingEntities: ["GGGI"],
		sector: "Energy",
		subSector: "Grid-Connected Generation (Power)",
		startYear: 2025,
		targetYear: 2030,
		natAnchor: ["NDC", "Other"],
		natAnchorOther: "Local plan",
		policyReference: ["NCFCP"],
		policyReferenceOther: null,
		nsdpReference: "ENV 5.5.1",
		contributionToSdgs: ["SDG 7", "SDG 13"],
		programmeCount: 2,
		projectCount: 3,
		activityCount: 4,
		activityIds: ["T1"],
		...values,
	} as ActionReportRow);

const activity = (values: Partial<ActivityReportRow> = {}): ActivityReportRow =>
	({
		activityId: "T1",
		title: "RESSET",
		description: "Solar and storage",
		status: "Planned",
		actionTitle: "M1 title",
		programmeTitle: null,
		projectTitle: null,
		gipActivityCode: null,
		gipProjectCode: "25G863",
		gipNppCode: null,
		additionalFundingProposalNo: "NCFCP M4",
		projectLocation: "National",
		nationalImplementingEntity: ["DoE"],
		nationalImplementingEntityOther: null,
		internationalImplementingEntity: [],
		internationalImplementingEntityOther: null,
		recipientEntities: ["Ministry of Climate Change (MoCC)"],
		startYear: 2025,
		endYear: null,
		expectedTimeFrame: 2,
		expectedUseImpactsResults: null,
		...values,
	} as ActivityReportRow);

const kpi = (values: Partial<ReportKpi> = {}): ReportKpi => ({
	kpiId: 1,
	name: "Capacity installed",
	unit: "MW",
	kpiType: KpiType.OUTCOME,
	baseline: 1,
	expected: 100,
	targetDescription: "By 2030",
	achieved: 40,
	...values,
});

const activityKpi = (values: Partial<ActivityReportKpi> = {}): ActivityReportKpi => ({
	...kpi(),
	level: "activity",
	own: true,
	parentTotal: null,
	...values,
});

const byHeading = (headings: string[]) => (row: unknown[]) =>
	Object.fromEntries(headings.map((h, i) => [h, row[i]]));
const t1 = byHeading(SAMPLE_TABLE_1);
const t2 = byHeading(SAMPLE_TABLE_2);

describe("Climate action report (TRAN-283)", () => {
	it("Table 1 and Table 2 have the headings of the client's sample sheets, in order", () => {
		expect(table1Columns(ctx()).map((c) => c.header)).toEqual(SAMPLE_TABLE_1);
		expect(table2Columns(ctx()).map((c) => c.header)).toEqual(SAMPLE_TABLE_2);
	});

	describe("Table 1", () => {
		it("one row per KPI of the action, the action's details on every row", () => {
			const rows = table1Rows(action(), [kpi(), kpi({ kpiId: 2, name: "Second", achieved: null })]);
			expect(rows).toHaveLength(2);
			const [first, second] = rows.map(t1);
			for (const row of [first, second]) {
				expect(row["Action ID"]).toBe("A1");
				expect(row["Short Description of Action"]).toBe("About M1");
				expect(row["Institution Responsible (Department, Ministry)"]).toBe("Ministry of Climate Change");
				expect(row["National Implementing Entity(s)/Accredited Entity"]).toBe("DoE; MoCC");
				expect(row["International Implementing Entity(s)/Accredited Entity"]).toBe("GGGI");
				expect(row["Anchored in a National Strategy"]).toBe("NDC; Local plan");
				expect(row["Policy Reference"]).toBe("NCFCP");
				expect(row["Contribution to SDGs"]).toBe("SDG 7; SDG 13");
				expect(row["Start Year"]).toBe(2025);
			}
			expect(first["KPI Name"]).toBe("Capacity installed");
			expect(second["KPI Name"]).toBe("Second");
			expect(first["Achieved (Value)"]).toBe(40);
			expect(second["Achieved (Value)"]).toBeNull();
		});

		it("the counts are shown once per action, so adding up a count column gives the right total", () => {
			const kpis = [kpi(), kpi({ kpiId: 2 }), kpi({ kpiId: 3 })];
			const rows = [...table1Rows(action(), kpis), ...table1Rows(action({ actionId: "A2", programmeCount: 1, projectCount: 0, activityCount: 5 }), kpis)];
			const column = (heading: string) => rows.map(t1).map((row) => row[heading]);
			expect(column("Total number of programmes linked to the action")).toEqual([2, null, null, 1, null, null]);
			expect(column("Total number of projects linked to the action")).toEqual([3, null, null, 0, null, null]);
			expect(column("Total number of activities linked to the action")).toEqual([4, null, null, 5, null, null]);
		});

		it("an action without KPIs has one row with Not applicable in the KPI columns and its counts", () => {
			const rows = table1Rows(action(), []);
			expect(rows).toHaveLength(1);
			const row = t1(rows[0]);
			for (const heading of SAMPLE_TABLE_1.slice(16, 23)) expect(row[heading]).toBe(NOT_APPLICABLE);
			expect(row["Total number of activities linked to the action"]).toBe(4);
		});

		it("values never entered say Information not available; the subsector that does not apply says Not applicable", () => {
			const row = t1(
				table1Rows(
					action({
						status: "Information not available",
						description: "",
						institutionResponsible: null,
						nationalImplementingEntities: [],
						internationalImplementingEntities: [],
						sector: null,
						subSector: null,
						startYear: null,
						targetYear: null,
						natAnchor: [],
						policyReference: [],
						nsdpReference: null,
						contributionToSdgs: [],
					}),
					[kpi({ kpiType: null, baseline: null, targetDescription: null, achieved: null })]
				)[0]
			);
			for (const heading of [
				"Short Description of Action",
				"Institution Responsible (Department, Ministry)",
				"National Implementing Entity(s)/Accredited Entity",
				"International Implementing Entity(s)/Accredited Entity",
				"Sector Affected",
				"Start Year",
				"Target Year",
				"Anchored in a National Strategy",
				"Policy Reference",
				"NSDP Reference",
				"Contribution to SDGs",
				"Type of KPI",
				"Baseline Value",
				"Target description",
			]) {
				expect([heading, row[heading]]).toEqual([heading, INA]);
			}
			expect(row["Subsector"]).toBe(NOT_APPLICABLE);
			expect(row["Achieved (Value)"]).toBeNull(); // not reported: empty, so the column stays numeric
		});

		it("an empty subsector says Not applicable, not a blank cell", () => {
			expect(t1(table1Rows(action({ subSector: "" }), [])[0])["Subsector"]).toBe(NOT_APPLICABLE);
		});

		it("an Others institution or entity with no text says Information not available, never the code", () => {
			const row = t1(
				table1Rows(
					action({ institutionResponsible: "Others", institutionResponsibleOther: "  ", natAnchor: ["Other"], natAnchorOther: null }),
					[]
				)[0]
			);
			expect(row["Institution Responsible (Department, Ministry)"]).toBe(INA);
			expect(row["Anchored in a National Strategy"]).toBe(INA);
		});

		it("an Others institution shows the typed text", () => {
			const row = t1(table1Rows(action({ institutionResponsible: "Others", institutionResponsibleOther: "Local council" }), [])[0]);
			expect(row["Institution Responsible (Department, Ministry)"]).toBe("Local council");
		});
	});

	describe("Table 2", () => {
		const parent = (values: Partial<ActivityReportKpi> = {}) =>
			activityKpi({ kpiId: 10, name: "Action KPI", level: "action", own: false, achieved: 5, parentTotal: 250, ...values });

		it("one row per KPI: the parent KPIs first, then the activity's own; the activity's details on every row", () => {
			const rows = table2Rows(activity(), [parent(), activityKpi()], ParentKpiRule.ACTIVITY_VALUE);
			expect(rows).toHaveLength(2);
			const [first, second] = rows.map(t2);
			expect(first["KPI Name"]).toBe("Action KPI");
			expect(second["KPI Name"]).toBe("Capacity installed");
			for (const row of [first, second]) {
				expect(row["Activity ID"]).toBe("T1");
				expect(row["Short Description of Activity"]).toBe("Solar and storage");
				expect(row["Title of Related Action"]).toBe("M1 title");
				expect(row["Project (GIP) code"]).toBe("25G863");
				expect(row["Activity Status"]).toBe("Planned");
				expect(row["National Implementing Entity (s)/Accredited Entity"]).toBe("DoE");
				expect(row["Recipient Entity(s)"]).toBe("Ministry of Climate Change (MoCC)");
				expect(row["Expected Time Frame"]).toBe(2);
			}
		});

		it("an activity without a programme or project says Not applicable; values never entered say Information not available", () => {
			const row = t2(table2Rows(activity(), [], ParentKpiRule.ACTIVITY_VALUE)[0]);
			expect(row["Title of Related Programme"]).toBe(NOT_APPLICABLE);
			expect(row["Title of Related Project"]).toBe(NOT_APPLICABLE);
			expect(row["GIP – Activity code (budget activity)"]).toBe(INA);
			expect(row["GIP – NPP code"]).toBe(INA);
			expect(row["End Year"]).toBe(INA);
			expect(row["International Implementing Entity (s)/Accredited Entity"]).toBe(INA);
			expect(row["Expected Use, Impacts, and Estimated Results"]).toBe(INA);
		});

		it("an activity without KPIs has one row with Not applicable in the KPI columns", () => {
			const rows = table2Rows(activity(), [], ParentKpiRule.ACTIVITY_VALUE);
			expect(rows).toHaveLength(1);
			const row = t2(rows[0]);
			for (const heading of SAMPLE_TABLE_2.slice(19)) expect(row[heading]).toBe(NOT_APPLICABLE);
		});

		it("rule A (live): a parent KPI shows this activity's own value; rule B the parent's total; rule C leaves parent KPIs out", () => {
			const kpis = [parent(), activityKpi()];
			const achieved = (rule: ParentKpiRule) =>
				table2Rows(activity(), kpis, rule).map((row) => [t2(row)["KPI Name"], t2(row)["Achieved (Value)"]]);
			expect(achieved(ParentKpiRule.ACTIVITY_VALUE)).toEqual([["Action KPI", 5], ["Capacity installed", 40]]);
			expect(achieved(ParentKpiRule.PARENT_TOTAL)).toEqual([["Action KPI", 250], ["Capacity installed", 40]]);
			expect(achieved(ParentKpiRule.OWN_ONLY)).toEqual([["Capacity installed", 40]]);
			// only parent KPIs and rule C: the activity has no KPI to show
			expect(table2Rows(activity(), [parent()], ParentKpiRule.OWN_ONLY).map((row) => t2(row)["KPI Name"])).toEqual([NOT_APPLICABLE]);
		});
	});

	describe("workbook", () => {
		it("two sheets with the sample titles, the note for the rule in use, and every row as wide as the headings", () => {
			for (const rule of Object.values(ParentKpiRule)) {
				const sheets = climateActionSheets(
					[action(), action({ actionId: "A2" })],
					new Map([["A1", [kpi(), kpi({ kpiId: 2 })]]]),
					[activity()],
					new Map([["T1", [activityKpi(), activityKpi({ kpiId: 3 })]]]),
					ctx(rule)
				);
				expect(sheets.map((s) => s.title)).toEqual([
					"Table 1: Progress against NDC actions",
					"Table 2: Status of climate projects",
				]);
				expect(sheets[0].lines[0]).toContain("Action Level Data");
				expect(sheets[1].lines[0]).toContain("Activity Level Data");
				expect(sheets[1].lines).toContain(lookup(`parentKpiNote.${rule}`));
				expect(sheets[0].lines).toContain(texts.climateAction.table1Note);
				for (const sheet of sheets) {
					expect(sheet.rows.length).toBeGreaterThan(0);
					for (const row of sheet.rows) expect(row).toHaveLength(sheet.columns.length);
				}
				expect(sheets[0].rows).toHaveLength(3); // A1: 2 KPIs, A2: none
			}
		});

		it("in the written file the count columns are numbers and add up to the actions' counts", () => {
			const sheets = climateActionSheets(
				[action(), action({ actionId: "A2", activityCount: 5 })],
				new Map([["A1", [kpi(), kpi({ kpiId: 2 }), kpi({ kpiId: 3 })]]]),
				[],
				new Map(),
				ctx()
			);
			const sheet = XLSX.read(writeReportWorkbook(sheets), { type: "buffer" }).Sheets[sheets[0].name];
			const column = SAMPLE_TABLE_1.indexOf("Total number of activities linked to the action");
			const first = 1 + sheets[0].lines.length + 1 + 1;
			let sum = 0;
			for (let row = first; row < first + 4; row++) {
				const cell = sheet[XLSX.utils.encode_cell({ r: row, c: column })];
				if (cell) {
					expect(cell.t).toBe("n");
					sum += cell.v;
				}
			}
			expect(sum).toBe(9);
		});
	});
});
