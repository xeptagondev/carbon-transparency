import { KpiProgressStatus, KpiType } from "../enums/kpi.enum";
import {
	ActivityKpiValue,
	PARENT_KPI_RULE,
	ParentKpiRule,
	activityKpiProgress,
	isKpiMet,
	kpiProgressStatus,
} from "./kpiProgress.util";

const kpi = (
	expected: number,
	achieved: number | null,
	own = false,
	kpiType: KpiType | null = KpiType.OUTPUT
): ActivityKpiValue => ({ expected, achieved, own, kpiType });

describe("isKpiMet", () => {
	it("is met when achieved is equal to or above the target", () => {
		expect(isKpiMet(kpi(10, 10))).toBe(true);
		expect(isKpiMet(kpi(10, 12.5))).toBe(true);
		expect(isKpiMet(kpi(10, 9.99))).toBe(false);
	});

	it("is not met when no achieved value is entered", () => {
		expect(isKpiMet(kpi(10, null))).toBe(false);
		expect(isKpiMet({ expected: 10, achieved: undefined })).toBe(false);
	});

	it("a target of 0 is met by any entered value, also 0, but not by an empty one", () => {
		expect(isKpiMet(kpi(0, 0))).toBe(true);
		expect(isKpiMet(kpi(0, null))).toBe(false);
	});
});

describe("kpiProgressStatus: the ticket's examples", () => {
	it("1. two KPIs, both achieved >= target: Target met", () => {
		expect(kpiProgressStatus([kpi(10, 10), kpi(5, 8)])).toBe(KpiProgressStatus.TARGET_MET);
	});

	it("2. two KPIs, one met and one below: Underway", () => {
		expect(kpiProgressStatus([kpi(10, 10), kpi(5, 4)])).toBe(KpiProgressStatus.UNDERWAY);
	});

	it("3. two KPIs, both below target: No progress", () => {
		expect(kpiProgressStatus([kpi(10, 9), kpi(5, 0)])).toBe(KpiProgressStatus.NO_PROGRESS);
	});

	it("4. one empty and one met: Underway; both empty: No progress", () => {
		expect(kpiProgressStatus([kpi(10, null), kpi(5, 5)])).toBe(KpiProgressStatus.UNDERWAY);
		expect(kpiProgressStatus([kpi(10, null), kpi(5, null)])).toBe(KpiProgressStatus.NO_PROGRESS);
	});

	it("no KPIs: the function's own default stays No KPIs (the status for each type of KPI uses it)", () => {
		expect(kpiProgressStatus([])).toBe(KpiProgressStatus.NO_KPIS);
	});

	it("the baseline plays no part: a value above the baseline but below the target is not met", () => {
		const aboveBaseline = { ...kpi(100, 60), baseline: 50 } as ActivityKpiValue;
		expect(kpiProgressStatus([aboveBaseline])).toBe(KpiProgressStatus.NO_PROGRESS);
	});
});

describe("activityKpiProgress", () => {
	it("5. a met parent KPI and an unmet own KPI: Underway for all KPIs, No progress for own KPIs", () => {
		const progress = activityKpiProgress("A1", [kpi(10, 10, false), kpi(5, 1, true)]);
		expect(progress.activityId).toBe("A1");
		expect(progress.all.overall).toBe(KpiProgressStatus.UNDERWAY);
		expect(progress.own.overall).toBe(KpiProgressStatus.NO_PROGRESS);
	});

	it("6. an activity without KPIs is No progress overall (TRAN-297), and in no type of KPI", () => {
		const progress = activityKpiProgress("A1", []);
		expect(progress.all.overall).toBe(KpiProgressStatus.NO_PROGRESS);
		expect(progress.own.overall).toBe(KpiProgressStatus.NO_PROGRESS);
		expect([progress.all.kpiCount, progress.own.kpiCount]).toEqual([0, 0]);
		expect(Object.values(progress.all.byType)).toEqual([
			KpiProgressStatus.NO_KPIS,
			KpiProgressStatus.NO_KPIS,
			KpiProgressStatus.NO_KPIS,
		]);
	});

	it("7. met Output KPI, unmet Outcome KPI: Target met under Output, No progress under Outcome", () => {
		const progress = activityKpiProgress("A1", [
			kpi(10, 10, false, KpiType.OUTPUT),
			kpi(5, 1, false, KpiType.OUTCOME),
		]);
		expect(progress.all.byType[KpiType.OUTPUT]).toBe(KpiProgressStatus.TARGET_MET);
		expect(progress.all.byType[KpiType.OUTCOME]).toBe(KpiProgressStatus.NO_PROGRESS);
		expect(progress.all.byType[KpiType.IMPACT]).toBe(KpiProgressStatus.NO_KPIS);
		expect(progress.all.overall).toBe(KpiProgressStatus.UNDERWAY);
	});

	it("only parent KPIs: the own-KPI status (Donor figures) is No progress, and in no type of KPI", () => {
		const progress = activityKpiProgress("A1", [kpi(10, 10, false)]);
		expect(progress.all.overall).toBe(KpiProgressStatus.TARGET_MET);
		expect(progress.all.kpiCount).toBe(1);
		expect(progress.own.overall).toBe(KpiProgressStatus.NO_PROGRESS);
		expect(progress.own.kpiCount).toBe(0);
		expect(progress.own.byType[KpiType.OUTPUT]).toBe(KpiProgressStatus.NO_KPIS);
	});

	it("only Output KPIs: Outcome and Impact stay No KPIs (not No progress), so the by-type figures are unchanged", () => {
		const progress = activityKpiProgress("A1", [kpi(10, 1, false, KpiType.OUTPUT)]);
		expect(progress.all.overall).toBe(KpiProgressStatus.NO_PROGRESS);
		expect(progress.all.byType).toEqual({
			[KpiType.OUTPUT]: KpiProgressStatus.NO_PROGRESS,
			[KpiType.OUTCOME]: KpiProgressStatus.NO_KPIS,
			[KpiType.IMPACT]: KpiProgressStatus.NO_KPIS,
		});
	});

	it("a KPI without a type counts in the overall status but in no type", () => {
		const progress = activityKpiProgress("A1", [
			kpi(10, 10, false, KpiType.OUTPUT),
			kpi(5, 1, false, null),
		]);
		expect(progress.all.overall).toBe(KpiProgressStatus.UNDERWAY);
		expect(progress.all.byType[KpiType.OUTPUT]).toBe(KpiProgressStatus.TARGET_MET);
		expect(progress.all.byType[KpiType.OUTCOME]).toBe(KpiProgressStatus.NO_KPIS);
		expect(progress.all.byType[KpiType.IMPACT]).toBe(KpiProgressStatus.NO_KPIS);
	});

	it("per type within the own KPIs only", () => {
		const progress = activityKpiProgress("A1", [
			kpi(10, 1, false, KpiType.IMPACT),
			kpi(5, 5, true, KpiType.IMPACT),
		]);
		expect(progress.all.byType[KpiType.IMPACT]).toBe(KpiProgressStatus.UNDERWAY);
		expect(progress.own.byType[KpiType.IMPACT]).toBe(KpiProgressStatus.TARGET_MET);
	});
});

describe("parent KPI rule (client meeting of 2026-12-10)", () => {
	// The mangrove example: target 100 ha, this activity 50 ha, the action's two activities 100 ha.
	const parent: ActivityKpiValue = { ...kpi(100, 50), parentTotal: 100 };
	const own = kpi(10, 4, true);

	it("A is the rule in force", () => {
		expect(PARENT_KPI_RULE).toBe(ParentKpiRule.ACTIVITY_VALUE);
	});

	it("A: the activity's own value against the parent's target", () => {
		const progress = activityKpiProgress("A1", [parent], ParentKpiRule.ACTIVITY_VALUE);
		expect(progress.all.overall).toBe(KpiProgressStatus.NO_PROGRESS);
	});

	it("B: the parent's total against the target; nothing reported by any activity is not met", () => {
		expect(activityKpiProgress("A1", [parent], ParentKpiRule.PARENT_TOTAL).all.overall).toBe(
			KpiProgressStatus.TARGET_MET
		);
		const unreported: ActivityKpiValue = { ...kpi(100, null), parentTotal: null };
		expect(activityKpiProgress("A1", [unreported], ParentKpiRule.PARENT_TOTAL).all.overall).toBe(
			KpiProgressStatus.NO_PROGRESS
		);
	});

	it("C: only the activity's own KPIs count; with none it is No progress", () => {
		expect(activityKpiProgress("A1", [parent, own], ParentKpiRule.OWN_ONLY).all.overall).toBe(
			KpiProgressStatus.NO_PROGRESS
		);
		expect(activityKpiProgress("A1", [parent], ParentKpiRule.OWN_ONLY).all.overall).toBe(
			KpiProgressStatus.NO_PROGRESS
		);
	});

	it("own KPIs (Donor report) are the same under every rule", () => {
		for (const rule of Object.values(ParentKpiRule)) {
			expect(activityKpiProgress("A1", [parent, own], rule).own.overall).toBe(KpiProgressStatus.NO_PROGRESS);
		}
	});
});
