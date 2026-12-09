import { ActionEntity } from "../entities/action.entity";
import { ActivityEntity } from "../entities/activity.entity";
import { ProgrammeEntity } from "../entities/programme.entity";
import { ProjectEntity } from "../entities/project.entity";
import { SupportEntity } from "../entities/support.entity";
import { ActionType } from "../enums/action.enum";
import { ReportCurrency, RECEIVED_INSTRUMENT_COLUMNS } from "../enums/generalReport.enum";
import { Sector } from "../enums/sector.enum";
import { FinanceNature, FinancingStatus, SupportDirection } from "../enums/support.enum";
import { GeneralReportFilter } from "./generalReport.types";
import {
	GeneralReportData,
	buildActionRows,
	buildActivityRows,
	instrumentColumn,
	pathParts,
	actionInvestmentNeeds,
	supportAmounts,
	supportKind,
} from "./generalReportRows.util";


const USD = { currency: ReportCurrency.USD } as GeneralReportFilter;
const VUV = { currency: ReportCurrency.VUV } as GeneralReportFilter;

// Decimal columns arrive from Postgres as strings, so the fixtures use strings too.
const support = (values: { [K in keyof SupportEntity]?: unknown }): SupportEntity =>
	Object.assign(new SupportEntity(), {
		supportId: "S1",
		financeNature: FinanceNature.INTERNATIONAL,
		direction: SupportDirection.RECEIVED,
		financingStatus: FinancingStatus.RECEIVED,
		internationalFinancialInstrument: "Grant",
		internationalSource: ["Green Climate Fund (GCF)"],
		receivedAmount: "100.00",
		receivedAmountDomestic: "11900.00",
		requiredAmount: "0.00",
		requiredAmountDomestic: "0.00",
		exchangeRate: "119.00",
		...values,
	});

const filledColumns = (amounts: ReturnType<typeof supportAmounts>) =>
	RECEIVED_INSTRUMENT_COLUMNS.filter((column) => amounts.receivedByInstrument[column] !== null);

describe("pathParts", () => {
	it("reads action, programme and project, '_' meaning none", () => {
		expect(pathParts("A1.P1.J1")).toEqual({ actionId: "A1", programmeId: "P1", projectId: "J1" });
		expect(pathParts("A1._._")).toEqual({ actionId: "A1", programmeId: null, projectId: null });
		expect(pathParts("_._._")).toEqual({ actionId: null, programmeId: null, projectId: null });
		expect(pathParts(null)).toEqual({ actionId: null, programmeId: null, projectId: null });
	});
});

describe("supportKind and instrumentColumn", () => {
	it("needed, committed and received", () => {
		expect(supportKind({ direction: SupportDirection.NEEDED, financingStatus: null })).toBe("needed");
		const committed = {
			direction: SupportDirection.RECEIVED,
			financingStatus: FinancingStatus.COMMITTED,
		};
		expect(supportKind(committed)).toBe("committed");
		const received = { direction: SupportDirection.RECEIVED, financingStatus: FinancingStatus.RECEIVED };
		expect(supportKind(received)).toBe("received");
	});

	it("a received record saved without a financing status counts as received", () => {
		expect(supportKind({ direction: SupportDirection.RECEIVED, financingStatus: null })).toBe("received");
	});

	it("an instrument outside the ten report columns goes under Other", () => {
		expect(instrumentColumn("Aid-in-kind")).toBe("Aid-in-kind");
		expect(instrumentColumn("Loan (type not stated)")).toBe("Loan (type not stated)");
		expect(instrumentColumn("Blended finance")).toBe("Other");
		expect(instrumentColumn(null)).toBe("Other");
	});
});

describe("supportAmounts", () => {
	it("received international: only its instrument's column, plus the received total", () => {
		const loan = support({ internationalFinancialInstrument: "Concessional Loan" });
		const amounts = supportAmounts(loan, ReportCurrency.USD);
		expect(filledColumns(amounts)).toEqual(["Concessional Loan"]);
		expect(amounts.receivedByInstrument["Concessional Loan"]).toBe(100);
		expect(amounts.receivedByInstrument.Grant).toBeNull();
		expect(amounts.receivedTotal).toBe(100);
		expect(amounts.committedTotal).toBeNull();
		expect(amounts.needed).toBeNull();
		expect(amounts.nationalBudgetTotal).toBeNull();
	});

	it("VUV uses the stored VUV amount (converted with the record's own rate)", () => {
		const amounts = supportAmounts(support({}), ReportCurrency.VUV);
		expect(amounts.receivedByInstrument.Grant).toBe(11900);
		expect(amounts.receivedTotal).toBe(11900);
	});

	it("committed: the committed total only, every instrument column N/A", () => {
		const committed = support({ financingStatus: FinancingStatus.COMMITTED });
		const amounts = supportAmounts(committed, ReportCurrency.USD);
		expect(filledColumns(amounts)).toEqual([]);
		expect(amounts.committedTotal).toBe(100);
		expect(amounts.receivedTotal).toBeNull();
	});

	it("needed: the amount needed only", () => {
		const needed = support({
			direction: SupportDirection.NEEDED,
			financingStatus: null,
			receivedAmount: "0.00",
			requiredAmount: "250.50",
			requiredAmountDomestic: "29809.50",
		});
		expect(supportAmounts(needed, ReportCurrency.USD).needed).toBe(250.5);
		expect(supportAmounts(needed, ReportCurrency.VUV).needed).toBe(29809.5);
		expect(filledColumns(supportAmounts(needed, ReportCurrency.USD))).toEqual([]);
	});

	it("national: N/A in every instrument column, received total and national budget filled", () => {
		const national = support({
			financeNature: FinanceNature.NATIONAL,
			internationalFinancialInstrument: null,
			nationalFinancialInstrument: "National Budget",
			internationalSource: null,
			nationallyBudgetSupported: true,
			nationalBudgetTotal: "50.00",
			nationalBudgetTotalDomestic: "5950.00",
		});
		const usd = supportAmounts(national, ReportCurrency.USD);
		expect(filledColumns(usd)).toEqual([]);
		expect(usd.receivedTotal).toBe(100);
		expect(usd.nationalBudgetTotal).toBe(50);
		expect(supportAmounts(national, ReportCurrency.VUV).nationalBudgetTotal).toBe(5950);
	});

	it("national budget is empty when the record is not budget supported", () => {
		const national = support({ financeNature: FinanceNature.NATIONAL, nationallyBudgetSupported: false });
		expect(supportAmounts(national, ReportCurrency.USD).nationalBudgetTotal).toBeNull();
	});
});

const action = (actionId: string, values: Partial<ActionEntity> = {}): ActionEntity =>
	Object.assign(new ActionEntity(), {
		actionId,
		title: `${actionId} title`,
		type: ActionType.MITIGATION,
		sector: Sector.Energy,
		validated: true,
		...values,
	});

const activity = (activityId: string, path: string, values: Partial<ActivityEntity> = {}): ActivityEntity =>
	Object.assign(new ActivityEntity(), {
		activityId,
		title: `${activityId} title`,
		path,
		sector: Sector.Energy,
		validated: true,
		support: [],
		...values,
	});

const programme = (programmeId: string, validated: boolean): ProgrammeEntity =>
	Object.assign(new ProgrammeEntity(), {
		programmeId,
		title: `${programmeId} title`,
		path: "A1",
		sector: Sector.Energy,
		validated,
	});

const data = (): GeneralReportData => ({
	actions: [
		action("A1"),
		action("A2", { type: ActionType.ADAPTION, sector: Sector.Health }),
		action("A3", { validated: false }),
	],
	programmes: [
		programme("P1", true),
		programme("P2", false),
	],
	projects: [
		Object.assign(new ProjectEntity(), {
			projectId: "J1",
			title: "J1 title",
			path: "A1.P1",
			sector: Sector.Energy,
			validated: true,
		}),
	],
	activities: [
		activity("T3", "A1.P1.J1", {
			support: [
				support({
					supportId: "S2",
					internationalFinancialInstrument: "Equity",
					internationalSource: ["ADB"],
				}),
				support({
					supportId: "S1",
					financingStatus: FinancingStatus.COMMITTED,
					receivedAmount: "40.00",
				}),
			],
		}),
		activity("T1", "A1._._", {
			support: [
				support({
					supportId: "S3",
					financeNature: FinanceNature.NATIONAL,
					internationalFinancialInstrument: null,
					internationalSource: null,
					receivedAmount: "30.00",
				}),
				support({
					supportId: "S4",
					direction: SupportDirection.NEEDED,
					financingStatus: null,
					receivedAmount: "0.00",
					requiredAmount: "70.00",
				}),
			],
		}),
		activity("T2", "A2._._", { sector: Sector.Health }),
		activity("T4", "_._._", { sector: null }),
	],
});

describe("buildActivityRows", () => {
	it("one row per activity, sorted, with parent titles and the action's type", () => {
		const rows = buildActivityRows(data(), USD, null);
		expect(rows.map((row) => row.activityId)).toEqual(["T1", "T2", "T3", "T4"]);
		const t3 = rows.find((row) => row.activityId === "T3");
		expect(t3).toMatchObject({
			actionTitle: "A1 title",
			programmeTitle: "P1 title",
			projectTitle: "J1 title",
			type: ActionType.MITIGATION,
		});
		expect(t3.support.map((record) => record.supportId)).toEqual(["S1", "S2"]);
		const t4 = rows.find((row) => row.activityId === "T4");
		expect(t4).toMatchObject({ actionId: null, actionTitle: null, type: null, support: [] });
	});

	it("type filter: matches the action's type; activities without an action are left out", () => {
		const rows = buildActivityRows(data(), { ...USD, types: [ActionType.ADAPTION] }, null);
		expect(rows.map((row) => row.activityId)).toEqual(["T2"]);
	});

	it("sector scope: only the scope's sectors, and no records without a sector", () => {
		const rows = buildActivityRows(data(), USD, [Sector.Energy]);
		expect(rows.map((row) => row.activityId)).toEqual(["T1", "T3"]);
	});

	it("international source: only that source's support records; other activities left out", () => {
		const rows = buildActivityRows(data(), { ...USD, internationalSource: "ADB" }, null);
		expect(rows.map((row) => row.activityId)).toEqual(["T3"]);
		expect(rows[0].support.map((record) => record.supportId)).toEqual(["S2"]);
	});

	it("a record with two sources appears for each of them", () => {
		const twoSources = data();
		twoSources.activities[0].support[0].internationalSource = ["ADB", "Australia"];
		for (const source of ["ADB", "Australia"]) {
			const rows = buildActivityRows(twoSources, { ...USD, internationalSource: source }, null);
			expect(rows[0].support.map((record) => record.supportId)).toEqual(["S2"]);
		}
	});

	it("the source filter ignores spaces around the name and its case (the donor list does the same)", () => {
		const d = data();
		d.activities[0].support[0].internationalSource = [" adb "];
		for (const source of ["ADB", " adb", "Adb "]) {
			const rows = buildActivityRows(d, { ...USD, internationalSource: source }, null);
			expect(rows.map((row) => row.activityId)).toEqual(["T3"]);
			expect(rows[0].support.map((record) => record.supportId)).toEqual(["S2"]);
		}
		expect(buildActivityRows(d, { ...USD, internationalSource: "ADBX" }, null)).toEqual([]);
		// the action rows count the same records
		const [a1] = buildActionRows(d, { ...USD, internationalSource: "ADB" }, null);
		expect(a1.supportCount).toBe(1);
	});

	it("support rows carry the amounts in the chosen currency", () => {
		const rows = buildActivityRows(data(), VUV, null);
		const t3 = rows.find((row) => row.activityId === "T3");
		const s2 = t3.support.find((record) => record.supportId === "S2");
		expect(s2.amounts.receivedByInstrument.Equity).toBe(11900);
		expect(s2.international).toBe(true);
	});
});

describe("buildActionRows", () => {
	it("validated actions only, with counts and totals of everything below them", () => {
		const rows = buildActionRows(data(), USD, null);
		expect(rows.map((row) => row.actionId)).toEqual(["A1", "A2"]);
		const a1 = rows[0];
		expect(a1).toMatchObject({
			programmeCount: 1, // P2 is not validated
			projectCount: 1,
			activityCount: 2, // T1 directly, T3 through P1 and J1
			supportCount: 4,
			supportTotals: { received: 130, committed: 40, needed: 70 },
			internationalSupportTotals: { received: 100, committed: 40, needed: 70 },
		});
		expect(rows[1]).toMatchObject({
			activityCount: 1,
			supportCount: 0,
			supportTotals: { received: 0, committed: 0, needed: 0 },
		});
	});

	it("lists the counted activities and their implementing entities, without duplicates and sorted", () => {
		const d = data();
		d.activities[0].nationalImplementingEntity = ["Zeta Ministry", "Other"];
		d.activities[0].nationalImplementingEntityOther = " Local NGO ";
		d.activities[0].internationalImplementingEntity = ["UNDP"];
		d.activities[1].nationalImplementingEntity = ["Zeta Ministry", "Alpha Dept"];
		d.activities[1].internationalImplementingEntity = ["UNDP", "GGGI"];
		const [a1, a2] = buildActionRows(d, USD, null);
		expect(a1.activityIds).toEqual(["T1", "T3"]);
		expect(a1.nationalImplementingEntities).toEqual(["Alpha Dept", "Local NGO", "Zeta Ministry"]);
		expect(a1.internationalImplementingEntities).toEqual(["GGGI", "UNDP"]);
		expect(a2.activityIds).toEqual(["T2"]);
		expect(a2.nationalImplementingEntities).toEqual([]);
	});

	it("an Other entity without text is left out: its internal code never shows", () => {
		const d = data();
		d.activities[0].nationalImplementingEntity = ["Other", "DoE"];
		d.activities[0].nationalImplementingEntityOther = "  ";
		d.activities[1].nationalImplementingEntity = ["Others"];
		d.activities[1].nationalImplementingEntityOther = null;
		const [a1] = buildActionRows(d, USD, null);
		expect(a1.nationalImplementingEntities).toEqual(["DoE"]);
	});

	it("the activities, and so the entities, follow the sector scope", () => {
		const d = data();
		d.activities[2].nationalImplementingEntity = ["Health Dept"];
		const [a1, a2] = buildActionRows(d, USD, [Sector.Energy]);
		expect(a1.activityIds).toEqual(["T1", "T3"]);
		expect(buildActionRows(d, USD, null)[1].nationalImplementingEntities).toEqual(["Health Dept"]);
		expect(a2).toBeUndefined();
	});

	it("investment needs in the chosen currency; not entered stays null, 0 stays 0", () => {
		const entered = action("A9", {
			exchangeRate: 119,
			estimatedInvestmentNeedsUsd: 1000,
			estimatedInvestmentNeedsVuv: 119000,
			conditionality: 0,
			supportNeededUsd: 0,
			supportNeededVuv: 0,
			internationalSource: "GCF",
		} as Partial<ActionEntity>);
		expect(actionInvestmentNeeds(entered, ReportCurrency.USD)).toEqual({
			estimatedInvestmentNeeds: 1000,
			conditionality: 0,
			supportNeeded: 0,
			exchangeRate: 119,
			internationalSource: "GCF",
		});
		expect(actionInvestmentNeeds(entered, ReportCurrency.VUV).estimatedInvestmentNeeds).toBe(119000);
		expect(actionInvestmentNeeds(action("A8"), ReportCurrency.USD)).toEqual({
			estimatedInvestmentNeeds: null,
			conditionality: null,
			supportNeeded: null,
			exchangeRate: null,
			internationalSource: null,
		});
		expect(buildActionRows(data(), USD, null)[0].investmentNeeds.supportNeeded).toBeNull();
	});

	it("totals in VUV", () => {
		const a1 = buildActionRows(data(), VUV, null)[0];
		expect(a1.internationalSupportTotals.received).toBe(11900);
	});

	it("sector scope also applies to what is counted below the action", () => {
		const other = data();
		other.activities.push(
			activity("T5", "A1._._", {
				sector: Sector.Agriculture,
				support: [support({ supportId: "S9", receivedAmount: "500.00" })],
			})
		);
		other.programmes.push(Object.assign(programme("P3", true), { sector: Sector.Agriculture }));
		other.projects.push(
			Object.assign(new ProjectEntity(), {
				projectId: "J2",
				path: "A1._",
				sector: Sector.Agriculture,
				validated: true,
			})
		);
		const everything = buildActionRows(other, USD, null)[0];
		expect(everything).toMatchObject({ programmeCount: 2, projectCount: 2, activityCount: 3, supportCount: 5 });
		const energyOnly = buildActionRows(other, USD, [Sector.Energy])[0];
		expect(energyOnly).toMatchObject({ programmeCount: 1, projectCount: 1, activityCount: 2, supportCount: 4 });
		expect(energyOnly.supportTotals.received).toBe(130); // the Agriculture activity's 500 is not in it
	});

	it("international source: only that source's support records and the activities that have one", () => {
		const [a1, a2] = buildActionRows(data(), { ...USD, internationalSource: "ADB" }, null);
		expect(a1).toMatchObject({
			activityCount: 1, // T3; T1 has no ADB record
			supportCount: 1,
			supportTotals: { received: 100, committed: 0, needed: 0 },
		});
		expect(a2).toMatchObject({ activityCount: 0, supportCount: 0 });
	});

	it("type filter and sector scope apply to the action", () => {
		const adaptation = buildActionRows(data(), { ...USD, types: [ActionType.ADAPTION] }, null);
		expect(adaptation.map((r) => r.actionId)).toEqual(["A2"]);
		expect(buildActionRows(data(), USD, [Sector.Energy]).map((r) => r.actionId)).toEqual(["A1"]);
	});
});
