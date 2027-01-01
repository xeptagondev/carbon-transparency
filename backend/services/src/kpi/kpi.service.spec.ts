import { Test, TestingModule } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import { EntityManager } from "typeorm";
import { KpiService } from "./kpi.service";
import { KpiEntity } from "../entities/kpi.entity";
import { AchievementEntity } from "../entities/achievement.entity";
import { ActivityEntity } from "../entities/activity.entity";
import { ActionEntity } from "../entities/action.entity";
import { ProgrammeEntity } from "../entities/programme.entity";
import { ProjectEntity } from "../entities/project.entity";
import { HelperService } from "../util/helpers.service";
import { PayloadValidator } from "../validation/payload.validator";
import { KpiProgressStatus, KpiType } from "../enums/kpi.enum";
import { EntityType } from "../enums/shared.enum";
import { RecordHashService } from "../util/recordHash.service";

describe("KpiService.getActivityKpiProgress (TRAN-280)", () => {
	let kpiRepo: { query: jest.Mock };
	let service: KpiService;

	beforeEach(async () => {
		kpiRepo = { query: jest.fn() };
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				KpiService,
				{ provide: EntityManager, useValue: {} },
				{ provide: getRepositoryToken(KpiEntity), useValue: kpiRepo },
				{ provide: getRepositoryToken(AchievementEntity), useValue: {} },
				{ provide: getRepositoryToken(ActivityEntity), useValue: {} },
				{ provide: getRepositoryToken(ActionEntity), useValue: {} },
				{ provide: getRepositoryToken(ProgrammeEntity), useValue: {} },
				{ provide: getRepositoryToken(ProjectEntity), useValue: {} },
				{ provide: RecordHashService, useValue: { assertUnchanged: jest.fn(), hashOf: jest.fn() } },
				{ provide: HelperService, useValue: {} },
				{ provide: PayloadValidator, useValue: {} },
			],
		}).compile();
		service = module.get<KpiService>(KpiService);
	});

	it("asks for nothing when no activities are given", async () => {
		expect(await service.getActivityKpiProgress([])).toEqual([]);
		expect(await service.getActivityKpiProgress(undefined)).toEqual([]);
		expect(kpiRepo.query).not.toHaveBeenCalled();
	});

	it("passes each activity once, with the four creator types", async () => {
		kpiRepo.query.mockResolvedValue([]);
		await service.getActivityKpiProgress(["A1", "A1", "", "A2"]);
		const [, params] = kpiRepo.query.mock.calls[0];
		expect(params).toEqual([
			["A1", "A2"],
			EntityType.ACTIVITY,
			EntityType.ACTION,
			EntityType.PROGRAMME,
			EntityType.PROJECT,
		]);
	});

	it("reads the decimal strings, counts empty values as not met and keeps the given order", async () => {
		const row = (
			activityId: string,
			creatorType: string,
			kpiType: KpiType | null,
			expected: string,
			achieved: string | null
		) => ({ activityId, creatorType, kpiType, expected, achieved, parentTotal: null });
		kpiRepo.query.mockResolvedValue([
			row("A2", EntityType.ACTION, KpiType.OUTPUT, "10.00", "10.00"),
			row("A2", EntityType.ACTIVITY, KpiType.OUTCOME, "5.50", null),
			row("A1", EntityType.PROJECT, null, "3.00", "2.99"),
		]);

		const result = await service.getActivityKpiProgress(["A1", "A2", "A3"]);

		expect(result.map((r) => r.activityId)).toEqual(["A1", "A2", "A3"]);

		const [a1, a2, a3] = result;
		expect(a1.all.overall).toBe(KpiProgressStatus.NO_PROGRESS);
		expect(a1.all.byType[KpiType.OUTPUT]).toBe(KpiProgressStatus.NO_KPIS);
		// only a parent KPI: no KPIs of its own, so No progress for the Donor figures (TRAN-297)
		expect(a1.own.overall).toBe(KpiProgressStatus.NO_PROGRESS);
		expect(a1.own.kpiCount).toBe(0);

		expect(a2.all.overall).toBe(KpiProgressStatus.UNDERWAY);
		expect(a2.all.byType[KpiType.OUTPUT]).toBe(KpiProgressStatus.TARGET_MET);
		expect(a2.all.byType[KpiType.OUTCOME]).toBe(KpiProgressStatus.NO_PROGRESS);
		expect(a2.own.overall).toBe(KpiProgressStatus.NO_PROGRESS);

		// no KPIs at all: No progress (TRAN-297), with no KPI counted
		expect(a3.all.overall).toBe(KpiProgressStatus.NO_PROGRESS);
		expect(a3.all.kpiCount).toBe(0);
	});

	it("totals each parent KPI over the parent's validated activities, for the parent KPI rule", async () => {
		kpiRepo.query.mockResolvedValue([]);
		await service.getActivityKpiProgress(["A1"]);
		const [sql] = kpiRepo.query.mock.calls[0];
		expect(sql).toContain('SUM(pa."achieved") AS "parentTotal"');
		expect(sql).toContain('pact.validated = true');
	});
});

describe("KpiService KPIs for the Climate action report (TRAN-283)", () => {
	let kpiRepo: { query: jest.Mock };
	let service: KpiService;

	beforeEach(async () => {
		kpiRepo = { query: jest.fn() };
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				KpiService,
				{ provide: EntityManager, useValue: {} },
				{ provide: getRepositoryToken(KpiEntity), useValue: kpiRepo },
				{ provide: getRepositoryToken(AchievementEntity), useValue: {} },
				{ provide: getRepositoryToken(ActivityEntity), useValue: {} },
				{ provide: getRepositoryToken(ActionEntity), useValue: {} },
				{ provide: getRepositoryToken(ProgrammeEntity), useValue: {} },
				{ provide: getRepositoryToken(ProjectEntity), useValue: {} },
				{ provide: RecordHashService, useValue: { assertUnchanged: jest.fn(), hashOf: jest.fn() } },
				{ provide: HelperService, useValue: {} },
				{ provide: PayloadValidator, useValue: {} },
			],
		}).compile();
		service = module.get<KpiService>(KpiService);
	});

	const row = (values: Record<string, unknown>) => ({
		activityId: "A1",
		creatorType: EntityType.ACTIVITY,
		kpiId: 1,
		name: "KPI",
		kpiUnit: "units",
		kpiType: KpiType.OUTPUT,
		baseline: "5.00",
		expected: "100.00",
		targetDescription: "Described",
		achieved: "40.00",
		parentTotal: null,
		...values,
	});

	it("activity KPIs: nothing asked for no activities; the same query and parameters as the status", async () => {
		expect((await service.getActivityKpisForReport([])).size).toBe(0);
		expect(kpiRepo.query).not.toHaveBeenCalled();
		kpiRepo.query.mockResolvedValue([]);
		await service.getActivityKpisForReport(["A1", "A1", ""]);
		await service.getActivityKpiProgress(["A1"]);
		const [first, second] = kpiRepo.query.mock.calls;
		expect(first[1]).toEqual([["A1"], EntityType.ACTIVITY, EntityType.ACTION, EntityType.PROGRAMME, EntityType.PROJECT]);
		expect(first[0]).toBe(second[0]);
		expect(first[0]).toContain('ORDER BY ak."activityId", ak."level", ak."kpiId"');
	});

	it("activity KPIs: the level, the own flag, decimals read as numbers, unreported stays null", async () => {
		kpiRepo.query.mockResolvedValue([
			row({ creatorType: EntityType.ACTION, kpiId: 7, name: "Action KPI", achieved: "0.00", parentTotal: "250.00" }),
			row({ creatorType: EntityType.PROJECT, kpiId: 8, kpiType: null, baseline: null, targetDescription: null, achieved: null }),
			row({ kpiId: 9, name: "Own KPI" }),
		]);
		const result = await service.getActivityKpisForReport(["A1", "A2"]);
		expect(result.get("A2")).toEqual([]);
		const kpis = result.get("A1");
		expect(kpis.map((k) => [k.kpiId, k.level, k.own])).toEqual([
			[7, "action", false],
			[8, "project", false],
			[9, "activity", true],
		]);
		expect(kpis[0]).toMatchObject({ name: "Action KPI", unit: "units", baseline: 5, expected: 100, achieved: 0, parentTotal: 250 });
		expect(kpis[1]).toMatchObject({ kpiType: null, baseline: null, targetDescription: null, achieved: null });
	});

	it("action KPIs: nothing asked for no actions; each action's own KPIs only", async () => {
		expect((await service.getActionKpisForReport([])).size).toBe(0);
		expect(kpiRepo.query).not.toHaveBeenCalled();
		kpiRepo.query.mockResolvedValueOnce([]);
		const result = await service.getActionKpisForReport([
			{ actionId: "A1", activityIds: ["T1"] },
			{ actionId: "A2", activityIds: [] },
		]);
		expect(kpiRepo.query).toHaveBeenCalledTimes(1);
		expect(kpiRepo.query.mock.calls[0][1]).toEqual([EntityType.ACTION, ["A1", "A2"]]);
		expect([...result.entries()]).toEqual([["A1", []], ["A2", []]]);
	});

	it("action KPIs: achieved is the total of the listed activities only; none reported stays null, not 0", async () => {
		const kpi = (kpiId: number, creatorId: string, extra: Record<string, unknown> = {}) => ({
			creatorId,
			kpiId,
			name: `KPI ${kpiId}`,
			kpiUnit: "units",
			kpiType: KpiType.OUTCOME,
			baseline: null,
			expected: "100.00",
			targetDescription: null,
			...extra,
		});
		kpiRepo.query
			.mockResolvedValueOnce([kpi(1, "A1"), kpi(2, "A1"), kpi(3, "A2")])
			.mockResolvedValueOnce([
				{ kpiId: 1, activityId: "T1", achieved: "10.10" },
				{ kpiId: 1, activityId: "T2", achieved: "20.20" },
				{ kpiId: 1, activityId: "OTHER", achieved: "500.00" }, // not in the user's scope
				{ kpiId: 3, activityId: "T9", achieved: "0.00" },
			]);
		const result = await service.getActionKpisForReport([
			{ actionId: "A1", activityIds: ["T1", "T2"] },
			{ actionId: "A2", activityIds: ["T9"] },
		]);
		// only the achievements of the listed activities are read, in one query
		expect(kpiRepo.query.mock.calls[1][1]).toEqual([[1, 2, 3], ["T1", "T2", "T9"]]);
		expect(kpiRepo.query.mock.calls[1][0]).toContain('ach."activityId" = ANY($2)');
		expect(result.get("A1").map((k) => [k.kpiId, k.achieved])).toEqual([[1, 30.3], [2, null]]);
		expect(result.get("A2").map((k) => [k.kpiId, k.achieved])).toEqual([[3, 0]]);
		expect(result.get("A1")[0]).toMatchObject({ unit: "units", kpiType: KpiType.OUTCOME, baseline: null, expected: 100 });
	});
});

describe("KpiService.getActionKpisForReport without activities (TRAN-283)", () => {
	it("an action with no activities in scope has its KPIs with no achieved value, and no achievements are read", async () => {
		const kpiRepo = { query: jest.fn() };
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				KpiService,
				{ provide: EntityManager, useValue: {} },
				{ provide: getRepositoryToken(KpiEntity), useValue: kpiRepo },
				{ provide: getRepositoryToken(AchievementEntity), useValue: {} },
				{ provide: getRepositoryToken(ActivityEntity), useValue: {} },
				{ provide: getRepositoryToken(ActionEntity), useValue: {} },
				{ provide: getRepositoryToken(ProgrammeEntity), useValue: {} },
				{ provide: getRepositoryToken(ProjectEntity), useValue: {} },
				{ provide: RecordHashService, useValue: { assertUnchanged: jest.fn(), hashOf: jest.fn() } },
				{ provide: HelperService, useValue: {} },
				{ provide: PayloadValidator, useValue: {} },
			],
		}).compile();
		const service = module.get<KpiService>(KpiService);
		kpiRepo.query.mockResolvedValueOnce([
			{ creatorId: "A1", kpiId: 1, name: "K", kpiUnit: "u", kpiType: null, baseline: null, expected: "10.00", targetDescription: null },
		]);
		const result = await service.getActionKpisForReport([{ actionId: "A1", activityIds: [] }]);
		expect(kpiRepo.query).toHaveBeenCalledTimes(1);
		expect(result.get("A1")).toHaveLength(1);
		expect(result.get("A1")[0].achieved).toBeNull();
	});
});

describe("KpiService.getOwnKpisOfActivities (TRAN-284)", () => {
	let kpiRepo: { query: jest.Mock };
	let service: KpiService;

	beforeEach(async () => {
		kpiRepo = { query: jest.fn() };
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				KpiService,
				{ provide: EntityManager, useValue: {} },
				{ provide: getRepositoryToken(KpiEntity), useValue: kpiRepo },
				{ provide: getRepositoryToken(AchievementEntity), useValue: {} },
				{ provide: getRepositoryToken(ActivityEntity), useValue: {} },
				{ provide: getRepositoryToken(ActionEntity), useValue: {} },
				{ provide: getRepositoryToken(ProgrammeEntity), useValue: {} },
				{ provide: getRepositoryToken(ProjectEntity), useValue: {} },
				{ provide: RecordHashService, useValue: { assertUnchanged: jest.fn(), hashOf: jest.fn() } },
				{ provide: HelperService, useValue: {} },
				{ provide: PayloadValidator, useValue: {} },
			],
		}).compile();
		service = module.get<KpiService>(KpiService);
	});

	it("asks for nothing when no activities are given", async () => {
		expect((await service.getOwnKpisOfActivities([])).size).toBe(0);
		expect((await service.getOwnKpisOfActivities(undefined)).size).toBe(0);
		expect(kpiRepo.query).not.toHaveBeenCalled();
	});

	it("looks only at the activities' own KPIs, once per activity", async () => {
		kpiRepo.query.mockResolvedValue([]);
		await service.getOwnKpisOfActivities(["A1", "A1", "", "A2"]);
		const [sql, params] = kpiRepo.query.mock.calls[0];
		expect(params).toEqual([EntityType.ACTIVITY, ["A1", "A2"]]);
		expect(sql).toContain('k."creatorType" = $1');
	});

	it("reads the decimal strings, keeps an unreported value null (not 0) and gives every activity a list", async () => {
		kpiRepo.query.mockResolvedValue([
			{
				activityId: "A1",
				kpiId: 5,
				name: "Panels",
				kpiUnit: "units",
				kpiType: KpiType.OUTPUT,
				baseline: "10.00",
				expected: "100.00",
				targetDescription: "By 2027",
				achieved: "0.00",
			},
			{
				activityId: "A1",
				kpiId: 6,
				name: "Others",
				nameOther: "Training",
				kpiUnit: "people",
				kpiType: null,
				baseline: null,
				expected: "20.50",
				targetDescription: null,
				achieved: null,
			},
		]);
		const result = await service.getOwnKpisOfActivities(["A1", "A2"]);
		expect(result.get("A2")).toEqual([]);
		expect(result.get("A1")).toEqual([
			{
				activityId: "A1",
				kpiId: 5,
				name: "Panels",
				nameOther: null,
				unit: "units",
				kpiType: KpiType.OUTPUT,
				baseline: 10,
				expected: 100,
				targetDescription: "By 2027",
				achieved: 0,
			},
			{
				activityId: "A1",
				kpiId: 6,
				name: "Others",
				nameOther: "Training",
				unit: "people",
				kpiType: null,
				baseline: null,
				expected: 20.5,
				targetDescription: null,
				achieved: null,
			},
		]);
	});
});
