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
		expect(a1.own.overall).toBe(KpiProgressStatus.NO_KPIS);

		expect(a2.all.overall).toBe(KpiProgressStatus.UNDERWAY);
		expect(a2.all.byType[KpiType.OUTPUT]).toBe(KpiProgressStatus.TARGET_MET);
		expect(a2.all.byType[KpiType.OUTCOME]).toBe(KpiProgressStatus.NO_PROGRESS);
		expect(a2.own.overall).toBe(KpiProgressStatus.NO_PROGRESS);

		expect(a3.all.overall).toBe(KpiProgressStatus.NO_KPIS);
	});

	it("totals each parent KPI over the parent's validated activities, for the parent KPI rule", async () => {
		kpiRepo.query.mockResolvedValue([]);
		await service.getActivityKpiProgress(["A1"]);
		const [sql] = kpiRepo.query.mock.calls[0];
		expect(sql).toContain('SUM(pa."achieved") AS "parentTotal"');
		expect(sql).toContain('pact.validated = true');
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
				name: "Training",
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
				name: "Training",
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
