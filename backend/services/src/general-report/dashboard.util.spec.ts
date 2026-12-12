import { ActionStatus, ActionType } from "../enums/action.enum";
import { ActivityStatus, ImpleMeans } from "../enums/activity.enum";
import { RECEIVED_INSTRUMENT_COLUMNS, ReceivedInstrumentColumn } from "../enums/generalReport.enum";
import { KpiProgressStatus, KpiType } from "../enums/kpi.enum";
import { Sector } from "../enums/sector.enum";
import { FinanceNature, SupportDirection } from "../enums/support.enum";
import { KpiProgress } from "../util/kpiProgress.util";
import { DashboardGroup } from "./dashboard.types";
import {
	actionGap,
	buildDonorSummary,
	buildFinanceFlows,
	buildFinanceGaps,
	buildFinanceNeeds,
	buildKpiProgress,
	buildOverview,
	gapFigures,
	percentOf,
} from "./dashboard.util";
import { ActionReportRow, ActivityReportRow, SupportReportRow, SupportTotals } from "./generalReport.types";

const totals = (received = 0, committed = 0, needed = 0): SupportTotals => ({ received, committed, needed });

const action = (
	actionId: string,
	values: Partial<ActionReportRow> & { supportNeeded?: number | null; intl?: SupportTotals } = {}
): ActionReportRow => {
	const { supportNeeded = null, intl = totals(), ...rest } = values;
	return {
		actionId,
		title: `${actionId} title`,
		type: ActionType.MITIGATION,
		status: ActionStatus.PLANNED,
		sector: Sector.Energy,
		programmeCount: 0,
		projectCount: 0,
		activityCount: 0,
		supportCount: 0,
		supportTotals: intl,
		internationalSupportTotals: intl,
		investmentNeeds: {
			estimatedInvestmentNeeds: supportNeeded === null ? null : supportNeeded * 2,
			conditionality: supportNeeded === null ? null : 50,
			supportNeeded,
			exchangeRate: null,
			internationalSource: null,
		},
		...rest,
	} as ActionReportRow;
};

const noInstruments = () =>
	Object.fromEntries(RECEIVED_INSTRUMENT_COLUMNS.map((column) => [column, null])) as Record<
		ReceivedInstrumentColumn,
		number | null
	>;

const support = (
	supportId: string,
	kind: "received" | "committed" | "needed",
	amount: number,
	values: Partial<SupportReportRow> & { instrument?: ReceivedInstrumentColumn; nationalBudget?: number } = {}
): SupportReportRow => {
	const { instrument, nationalBudget = null, ...rest } = values;
	const international = rest.international ?? true;
	const receivedByInstrument = noInstruments();
	if (kind === "received" && international && instrument) receivedByInstrument[instrument] = amount;
	return {
		supportId,
		direction: kind === "needed" ? SupportDirection.NEEDED : SupportDirection.RECEIVED,
		financeNature: international ? FinanceNature.INTERNATIONAL : FinanceNature.NATIONAL,
		international,
		internationalSupportChannel: null,
		internationalFinancialInstrument: instrument ?? null,
		nationalFinancialInstrument: null,
		internationalSource: [],
		financingStatus: null,
		pipelineStatus: null,
		pipelineStatusOther: null,
		amounts: {
			receivedByInstrument,
			receivedTotal: kind === "received" ? amount : null,
			nationalBudgetTotal: nationalBudget,
			committedTotal: kind === "committed" ? amount : null,
			needed: kind === "needed" ? amount : null,
		},
		...rest,
	};
};

const activity = (activityId: string, values: Partial<ActivityReportRow> = {}): ActivityReportRow =>
	({
		activityId,
		title: `${activityId} title`,
		status: ActivityStatus.ONGOING,
		sector: Sector.Energy,
		type: ActionType.MITIGATION,
		actionId: "A1",
		meansOfImplementation: ImpleMeans.FINANCE,
		support: [],
		...values,
	} as ActivityReportRow);

describe("percentOf", () => {
	it("one decimal, null when the total is 0", () => {
		expect(percentOf(1, 3)).toBe(33.3);
		expect(percentOf(5, 0)).toBeNull();
	});
});

describe("buildOverview", () => {
	const actions = [
		// activityCount (every status) is not what the Overview counts: it counts the activity rows.
		action("A1", { activityCount: 9, status: ActionStatus.INFORMATION_NOT_AVAILABLE }),
		action("A2", {
			activityCount: 4, // only Completed activities, which are not in the rows
			programmeCount: 1,
			type: ActionType.LOSS_AND_DAMAGE,
			sector: Sector.Health,
		}),
		action("A3"),
		...Array.from({ length: 11 }, (_, i) => action(`B${String(i).padStart(2, "0")}`)),
	];
	const activities = [
		activity("T1"),
		activity("T2", { status: ActivityStatus.INFORMATION_NOT_AVAILABLE, meansOfImplementation: null }),
		activity("T3", { actionId: null, type: null, sector: null }),
		activity("T4"),
		// B00 has 1 activity, B01 has 2, ... B10 has 11
		...Array.from({ length: 11 }, (_, i) =>
			Array.from({ length: i + 1 }, (_, n) =>
				activity(`B${String(i).padStart(2, "0")}-${n}`, { actionId: `B${String(i).padStart(2, "0")}` })
			)
		).flat(),
	];
	const overview = buildOverview(actions, activities);

	it("totals, and by sector split by status, with Information not available and not entered apart", () => {
		expect(overview.totals).toEqual({ actions: 14, activities: 70 });
		const energy = overview.bySector.find((s) => s.sector === Sector.Energy);
		// every status is listed, including "Information not available", also when it is 0
		expect(energy.actions).toEqual({
			[ActionStatus.PLANNED]: 12,
			[ActionStatus.ADOPTED]: 0,
			[ActionStatus.IMPLEMENTED]: 0,
			[ActionStatus.INFORMATION_NOT_AVAILABLE]: 1,
		});
		expect(energy.activities).toMatchObject({
			[ActivityStatus.ONGOING]: 68,
			[ActivityStatus.PLANNED]: 0,
			[ActivityStatus.INFORMATION_NOT_AVAILABLE]: 1,
		});
		expect(Object.keys(energy.activities).sort()).toEqual(Object.values(ActivityStatus).sort());
		expect(overview.bySector.map((s) => s.sector).pop()).toBe(DashboardGroup.NOT_ENTERED);
	});

	it("by type: every action type, Loss and Damage apart, activities without an action notLinked", () => {
		expect(overview.byType.map((t) => t.type)).toEqual([
			...Object.values(ActionType),
			DashboardGroup.NOT_LINKED,
		]);
		expect(overview.byType.find((t) => t.type === ActionType.LOSS_AND_DAMAGE).actions).toBe(1);
		expect(overview.byType.find((t) => t.type === DashboardGroup.NOT_LINKED)).toEqual({
			type: DashboardGroup.NOT_LINKED,
			actions: 0,
			activities: 1,
		});
	});

	it("actions without activities, and actions with nothing linked at all", () => {
		expect(overview.actionsWithoutActivities.count).toBe(2);
		expect(overview.actionsWithoutActivities.actions.map((a) => a.actionId)).toEqual(["A2", "A3"]);
		expect(overview.actionsWithoutChildren.map((a) => a.actionId)).toEqual(["A3"]);
	});

	it("top 10 actions by number of activities, largest first", () => {
		const top = overview.topActionsByActivities;
		expect(top).toHaveLength(10);
		expect(top[0]).toEqual({ actionId: "B10", title: "B10 title", activities: 11 });
		expect(top.map((a) => a.activities)).toEqual([11, 10, 9, 8, 7, 6, 5, 4, 3, 3]);
		expect(top.slice(8).map((a) => a.actionId)).toEqual(["A1", "B02"]); // a tie goes by id
	});

	it("activities by means of implementation, empty as not entered", () => {
		const means = overview.activitiesByMeansOfImplementation;
		expect(means.find((m) => m.meansOfImplementation === ImpleMeans.FINANCE).activities).toBe(69);
		expect(means[means.length - 1]).toEqual({
			meansOfImplementation: DashboardGroup.NOT_ENTERED,
			activities: 1,
		});
		expect(means.find((m) => m.meansOfImplementation === ImpleMeans.TRANSP).activities).toBe(0);
	});
});

describe("buildFinanceNeeds", () => {
	it("actions with support needed only; 0 is a real value; international received + committed", () => {
		const needs = buildFinanceNeeds([
			action("A1", { supportNeeded: 100, intl: totals(30, 20, 5) }),
			action("A2", { supportNeeded: 0, type: ActionType.ADAPTION, sector: Sector.Health, intl: totals(10) }),
			action("A3", { supportNeeded: null, intl: totals(999) }),
		]);
		expect(needs.total).toEqual({ investmentNeeds: 200, supportNeeded: 100, receivedAndCommitted: 60 });
		expect(needs.actionsWithoutSupportNeeded).toBe(1);
		expect(needs.bySector.map((s) => s.sector)).toEqual([Sector.Energy, Sector.Health]);
		expect(needs.byType.find((t) => t.type === ActionType.ADAPTION).receivedAndCommitted).toBe(10);
		expect(needs.byType.find((t) => t.type === ActionType.LOSS_AND_DAMAGE).supportNeeded).toBe(0);
	});
});

describe("buildFinanceGaps", () => {
	it("each action's gap first, then added: one action's overfunding does not hide another's shortfall", () => {
		const over = action("A1", { supportNeeded: 100, intl: totals(80, 30, 0) }); // 10 over
		const short = action("A2", { supportNeeded: 100, intl: totals(50, 20, 20) }); // 10 short
		expect(actionGap(over)).toMatchObject({ gap: 0, overfunded: 10 });
		expect(actionGap(short)).toMatchObject({ gap: 10, overfunded: 0 });
		const total = gapFigures([over, short]);
		expect(total).toMatchObject({ supportNeeded: 200, gap: 10, overfunded: 10 });
		expect(total.received + total.committed + total.needed + total.gap).toBe(
			total.supportNeeded + total.overfunded
		);
		expect(total.receivedAndCommittedPercent).toBe(90);
	});

	it("within need: each action's funding up to its own need, so that it plus the gap is the support needed", () => {
		// A needs 100 and has 150 (received 90, committed 60); B needs 100 and has nothing
		const a = action("A1", { supportNeeded: 100, intl: totals(90, 60, 0) });
		const b = action("A2", { supportNeeded: 100, intl: totals(0, 0, 0) });
		expect(actionGap(a)).toMatchObject({
			receivedWithinNeed: 90,
			committedWithinNeed: 10,
			neededWithinNeed: 0,
			overfunded: 50,
		});
		const total = gapFigures([a, b]);
		expect(total).toMatchObject({ supportNeeded: 200, gap: 100, overfunded: 50 });
		expect(total.withinNeed).toEqual({ received: 90, committed: 10, needed: 0 });
		const { received, committed, needed } = total.withinNeed;
		expect(received + committed + needed + total.gap).toBe(total.supportNeeded);
		// The existing figures are as before
		expect(total).toMatchObject({ received: 90, committed: 60, needed: 0 });
	});

	it("within need: the pipeline fills what received and committed leave, and no more", () => {
		const a = action("A1", { supportNeeded: 100, intl: totals(40, 30, 50) }); // 20 of the pipeline is over
		expect(actionGap(a)).toMatchObject({
			receivedWithinNeed: 40,
			committedWithinNeed: 30,
			neededWithinNeed: 30,
			gap: 0,
			overfunded: 20,
		});
	});

	it("within need and the gap add up to the support needed to the cent, with cent amounts", () => {
		const actions = [
			action("A1", { supportNeeded: 100.1, intl: totals(33.33, 33.33, 33.33) }),
			action("A2", { supportNeeded: 0.1, intl: totals(0.05, 0.02, 0) }),
			action("A3", { supportNeeded: 10.07, intl: totals(0.01, 0, 0.02) }),
		];
		const total = gapFigures(actions);
		const { received, committed, needed } = total.withinNeed;
		expect(Math.round((received + committed + needed + total.gap) * 100)).toBe(Math.round(total.supportNeeded * 100));
	});

	it("support needed of 0: all funding is overfunded; no percentage", () => {
		const gaps = gapFigures([action("A1", { supportNeeded: 0, intl: totals(5) })]);
		expect(gaps).toMatchObject({ gap: 0, overfunded: 5, receivedAndCommittedPercent: null });
	});

	it("actions without support needed are left out of the gap, with their support", () => {
		const gaps = buildFinanceGaps([
			action("A1", { supportNeeded: 100, intl: totals(40) }),
			action("A2", { supportNeeded: null, intl: totals(500) }),
		]);
		expect(gaps.total).toMatchObject({ supportNeeded: 100, received: 40, gap: 60 });
		expect(gaps.actionsWithoutSupportNeeded).toBe(1);
	});

	it("by type and by sector are sums of the actions' own gaps", () => {
		const gaps = buildFinanceGaps([
			action("A1", { supportNeeded: 100, intl: totals(150) }),
			action("A2", { supportNeeded: 100, intl: totals(0) }),
			action("A3", { supportNeeded: 50, sector: Sector.Health, type: ActionType.ADAPTION }),
		]);
		expect(gaps.bySector.find((s) => s.sector === Sector.Energy)).toMatchObject({ gap: 100, overfunded: 50 });
		expect(gaps.byType.find((t) => t.type === ActionType.ADAPTION)).toMatchObject({ gap: 50 });
		expect(gaps.total).toMatchObject({ gap: 150, overfunded: 50 });
	});

	it("actions and sectors with an international need and no international support", () => {
		const gaps = buildFinanceGaps([
			action("A1", { supportNeeded: 100, intl: totals(10, 0, 0) }),
			action("A2", { supportNeeded: 100, intl: totals(0, 5, 0) }),
			action("A3", { supportNeeded: 100, sector: Sector.Health, intl: totals(0, 0, 0) }),
			// No international need: support needed 0 (paid nationally) or not entered.
			action("A4", { supportNeeded: 0, sector: Sector.Transport }),
			action("A5", { supportNeeded: null, sector: Sector.Transport }),
		]);
		const without = gaps.withoutInternationalSupport;
		expect(without.noReceived).toEqual({ actions: 2, sectors: 1 });
		expect(without.noNeeded).toEqual({ actions: 3, sectors: 2 });
		expect(without.list.map((a) => a.actionId)).toEqual(["A1", "A2", "A3"]);
		expect(without.list.find((a) => a.actionId === "A3")).toMatchObject({
			noReceived: true,
			noCommitted: true,
			noNeeded: true,
		});
	});
});

describe("buildFinanceFlows", () => {
	const activities = [
		activity("T1", {
			support: [
				support("S1", "received", 100, {
					instrument: "Grant",
					internationalSupportChannel: "Multilateral",
					internationalSource: ["GCF", "Australia"],
				}),
				support("S2", "committed", 50, {
					internationalSupportChannel: "Bilateral",
					internationalSource: ["GCF"],
				}),
				support("S3", "needed", 50, { pipelineStatus: "Concept note" }),
				support("S4", "received", 30, { international: false, nationalBudget: 30 }),
				support("S5", "needed", 20, { international: false }),
			],
		}),
		activity("T2", {
			actionId: null,
			type: null,
			support: [support("S6", "received", 10, { instrument: "Equity" })],
		}),
	];
	const flows = buildFinanceFlows(activities);

	it("international and national apart, with the international percentages", () => {
		expect(flows.international).toEqual({
			received: 110,
			committed: 50,
			needed: 50,
			receivedPercent: 52.4,
			committedPercent: 23.8,
			neededPercent: 23.8,
		});
		expect(flows.national).toEqual({ received: 30, committed: 0, needed: 20, nationalBudget: 30 });
	});

	it("the pipeline columns add up to the needed figures above", () => {
		const column = (key: "international" | "national") =>
			flows.neededByPipelineStatus.reduce((total, row) => total + row[key], 0);
		expect(column("international")).toBe(flows.international.needed);
		expect(column("national")).toBe(flows.national.needed);
	});

	it("needed by pipeline status, empty as not entered", () => {
		expect(flows.neededByPipelineStatus).toEqual([
			{ pipelineStatus: "Concept note", international: 50, national: 0, total: 50, percent: 71.4 },
			{ pipelineStatus: DashboardGroup.NOT_ENTERED, international: 0, national: 20, total: 20, percent: 28.6 },
		]);
	});

	it("received + committed by channel and by source (a record under each of its sources)", () => {
		expect(flows.receivedAndCommittedByChannel).toEqual([
			{ channel: "Multilateral", amount: 100 },
			{ channel: "Bilateral", amount: 50 },
			{ channel: DashboardGroup.NOT_ENTERED, amount: 10 },
		]);
		expect(flows.bySource).toEqual([
			{ source: "GCF", received: 100, committed: 50 },
			{ source: "Australia", received: 100, committed: 0 },
		]);
	});

	it("received by instrument (the ten columns), and the support of activities without an action", () => {
		expect(flows.receivedByInstrument).toHaveLength(10);
		expect(flows.receivedByInstrument.find((i) => i.instrument === "Grant").amount).toBe(100);
		expect(flows.receivedByInstrument.find((i) => i.instrument === "Equity").amount).toBe(10);
		expect(flows.notLinked).toEqual({ received: 10, committed: 0, needed: 0 });
	});
});

const progress = (
	overall: KpiProgressStatus,
	byType: Partial<Record<KpiType, KpiProgressStatus>> = {},
	kpiCount = 1
) =>
	({
		overall,
		kpiCount,
		byType: {
			[KpiType.OUTPUT]: KpiProgressStatus.NO_KPIS,
			[KpiType.OUTCOME]: KpiProgressStatus.NO_KPIS,
			[KpiType.IMPACT]: KpiProgressStatus.NO_KPIS,
			...byType,
		},
	} as KpiProgress);

describe("buildKpiProgress", () => {
	const activities = [
		activity("T1"),
		activity("T2", { sector: Sector.Health }),
		activity("T3"),
		activity("T4"),
	];
	const result = buildKpiProgress(
		activities,
		new Map([
			[
				"T1",
				progress(KpiProgressStatus.UNDERWAY, {
					[KpiType.OUTPUT]: KpiProgressStatus.TARGET_MET,
					[KpiType.OUTCOME]: KpiProgressStatus.NO_PROGRESS,
				}),
			],
			["T2", progress(KpiProgressStatus.TARGET_MET, { [KpiType.OUTPUT]: KpiProgressStatus.TARGET_MET })],
			// T3 has no KPIs (No progress, no KPI counted); T4 has no progress entry at all
			["T3", progress(KpiProgressStatus.NO_PROGRESS, {}, 0)],
		])
	);

	it("overall: activities without KPIs (or without a progress entry) count as No progress, and are counted for the note", () => {
		expect(result.overall).toEqual({ targetMet: 1, underway: 1, noProgress: 2 });
		expect(result.activitiesWithoutKpis).toBe(2);
	});

	it("by KPI type an activity counts under each type it has", () => {
		expect(result.byKpiType).toEqual([
			{ kpiType: KpiType.OUTPUT, targetMet: 2, underway: 0, noProgress: 0 },
			{ kpiType: KpiType.OUTCOME, targetMet: 0, underway: 0, noProgress: 1 },
			{ kpiType: KpiType.IMPACT, targetMet: 0, underway: 0, noProgress: 0 },
		]);
	});

	it("by sector: activities without KPIs in No progress for their sector", () => {
		expect(result.bySector).toEqual([
			{ sector: Sector.Energy, targetMet: 0, underway: 1, noProgress: 2 },
			{ sector: Sector.Health, targetMet: 1, underway: 0, noProgress: 0 },
		]);
	});

	it("the ticket's example: 2 Target met, 3 Underway, 1 No progress and 4 without KPIs give 2 / 3 / 5 (10 activities)", () => {
		const statuses = [
			...Array(2).fill(KpiProgressStatus.TARGET_MET),
			...Array(3).fill(KpiProgressStatus.UNDERWAY),
			KpiProgressStatus.NO_PROGRESS,
		];
		const list = Array.from({ length: 10 }, (_, i) => activity(`E${i}`));
		const map = new Map(
			list.map((a, i) =>
				i < statuses.length
					? [a.activityId, progress(statuses[i], { [KpiType.OUTPUT]: statuses[i] })]
					: [a.activityId, progress(KpiProgressStatus.NO_PROGRESS, {}, 0)]
			)
		);
		const example = buildKpiProgress(list, map);
		expect(example.overall).toEqual({ targetMet: 2, underway: 3, noProgress: 5 });
		const total = example.overall.targetMet + example.overall.underway + example.overall.noProgress;
		expect(total).toBe(10);
		expect(example.activitiesWithoutKpis).toBe(4);
		expect(example.bySector).toEqual([{ sector: Sector.Energy, targetMet: 2, underway: 3, noProgress: 5 }]);
		// by type of KPI: only the 6 activities with Output KPIs, unchanged
		expect(example.byKpiType[0]).toEqual({ kpiType: KpiType.OUTPUT, targetMet: 2, underway: 3, noProgress: 1 });
		expect(example.byKpiType.slice(1).every((t) => t.targetMet + t.underway + t.noProgress === 0)).toBe(true);
	});

	it("an activity with only Output KPIs counts under Output only in the by-type figures", () => {
		const only = buildKpiProgress(
			[activity("O1")],
			new Map([["O1", progress(KpiProgressStatus.NO_PROGRESS, { [KpiType.OUTPUT]: KpiProgressStatus.NO_PROGRESS })]])
		);
		expect(only.byKpiType).toEqual([
			{ kpiType: KpiType.OUTPUT, targetMet: 0, underway: 0, noProgress: 1 },
			{ kpiType: KpiType.OUTCOME, targetMet: 0, underway: 0, noProgress: 0 },
			{ kpiType: KpiType.IMPACT, targetMet: 0, underway: 0, noProgress: 0 },
		]);
		expect(only.activitiesWithoutKpis).toBe(0);
	});
});

describe("buildDonorSummary", () => {
	it("the donor's activities, its support, means of implementation and KPI progress", () => {
		const summary = buildDonorSummary(
			"GCF",
			[
				activity("T1", { support: [support("S1", "received", 100, { instrument: "Grant" })] }),
				activity("T2", {
					status: ActivityStatus.PLANNED,
					sector: Sector.Health,
					type: ActionType.ADAPTION,
					meansOfImplementation: ImpleMeans.CAPACITY_BUILD,
					support: [support("S2", "needed", 40, { pipelineStatus: "Concept note" })],
				}),
				activity("T3", { meansOfImplementation: null, support: [support("S3", "received", 5)] }),
			],
			new Map([["T1", progress(KpiProgressStatus.NO_PROGRESS)]])
		);
		expect(summary.source).toBe("GCF");
		expect(summary.activities.total).toBe(3);
		expect(summary.activities.byStatus).toMatchObject({
			[ActivityStatus.ONGOING]: 2,
			[ActivityStatus.PLANNED]: 1,
			[ActivityStatus.COMPLETED]: 0,
		});
		// Chart 1: by sector, stacked by status
		const stacks = summary.activities.bySector.map((s) => [s.sector, s.activities, s.byStatus.Ongoing]);
		expect(stacks).toEqual([
			[Sector.Energy, 2, 2],
			[Sector.Health, 1, 0],
		]);
		// Chart 2: by type of support
		expect(summary.activities.byType.filter((t) => t.activities > 0)).toEqual([
			{ type: ActionType.MITIGATION, activities: 2 },
			{ type: ActionType.ADAPTION, activities: 1 },
		]);
		// Charts 3 and 4
		expect(summary.finance).toMatchObject({ received: 105, committed: 0, needed: 40 });
		expect(summary.finance.receivedByInstrument.find((i) => i.instrument === "Grant").amount).toBe(100);
		expect(summary.finance.neededByPipelineStatus).toEqual([
			{ pipelineStatus: "Concept note", amount: 40, percent: 100 },
		]);
		// Chart 5: activities and amount received by means of implementation
		const means = (key: string) => summary.byMeansOfImplementation.find((m) => m.meansOfImplementation === key);
		expect(means(ImpleMeans.FINANCE)).toEqual({
			meansOfImplementation: ImpleMeans.FINANCE,
			activities: 1,
			received: 100,
		});
		expect(means(ImpleMeans.CAPACITY_BUILD)).toMatchObject({ activities: 1, received: 0 });
		expect(means(DashboardGroup.NOT_ENTERED)).toMatchObject({ activities: 1, received: 5 });
		// Chart 6: T1 No progress; T2 and T3 have no KPIs of their own, so No progress too (TRAN-297)
		expect(summary.kpiProgress.overall).toEqual({ targetMet: 0, underway: 0, noProgress: 3 });
		expect(summary.kpiProgress.activitiesWithoutKpis).toBe(2);
	});
});
