import { HttpException } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import { Role } from "../casl/role.enum";
import { ActionEntity } from "../entities/action.entity";
import { ActivityEntity } from "../entities/activity.entity";
import { ProgrammeEntity } from "../entities/programme.entity";
import { ProjectEntity } from "../entities/project.entity";
import { User } from "../entities/user.entity";
import { ActivityStatus } from "../enums/activity.enum";
import { GeneralReport, REPORT_ACTIVITY_STATUSES } from "../enums/generalReport.enum";
import { Sector } from "../enums/sector.enum";
import { HelperService } from "../util/helpers.service";
import { GeneralReportService } from "./general-report.service";

describe("GeneralReportService (TRAN-279)", () => {
	let service: GeneralReportService;
	let queryBuilder: Record<string, jest.Mock>;
	let repos: Record<string, { find: jest.Mock; createQueryBuilder?: jest.Mock }>;

	const user = (role: Role, sector: Sector[] | null) => Object.assign(new User(), { role, sector });

	beforeEach(async () => {
		queryBuilder = {
			leftJoinAndSelect: jest.fn().mockReturnThis(),
			where: jest.fn().mockReturnThis(),
			andWhere: jest.fn().mockReturnThis(),
			getMany: jest.fn().mockResolvedValue([
				Object.assign(new ActivityEntity(), {
					activityId: "T1",
					path: "A1._._",
					sector: Sector.Energy,
					support: [],
				}),
			]),
		};
		repos = {
			action: { find: jest.fn().mockResolvedValue([]) },
			programme: { find: jest.fn().mockResolvedValue([]) },
			project: { find: jest.fn().mockResolvedValue([]) },
			activity: { find: jest.fn(), createQueryBuilder: jest.fn(() => queryBuilder) },
		};
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				GeneralReportService,
				{ provide: getRepositoryToken(ActionEntity), useValue: repos.action },
				{ provide: getRepositoryToken(ProgrammeEntity), useValue: repos.programme },
				{ provide: getRepositoryToken(ProjectEntity), useValue: repos.project },
				{ provide: getRepositoryToken(ActivityEntity), useValue: repos.activity },
				{
					provide: HelperService,
					useValue: { formatReqMessagesString: jest.fn((key: string) => key) },
				},
			],
		}).compile();
		service = module.get(GeneralReportService);
	});

	it("loads validated activities with their validated support only", async () => {
		await service.getActivityRows(GeneralReport.CLIMATE_FINANCE, {}, user(Role.Root, null));
		expect(queryBuilder.leftJoinAndSelect).toHaveBeenCalledWith(
			"activity.support",
			"support",
			"support.validated = :validated",
			{ validated: true }
		);
		expect(queryBuilder.where).toHaveBeenCalledWith("activity.validated = :validated", {
			validated: true,
		});
		expect(queryBuilder.andWhere).not.toHaveBeenCalled();
	});

	it("limits the activity statuses when the report asks for it", async () => {
		const statuses = [ActivityStatus.PLANNED, ActivityStatus.ONGOING];
		await service.getActivityRows(GeneralReport.CLIMATE_ACTION, {}, user(Role.Root, null), {
			activityStatuses: statuses,
		});
		expect(queryBuilder.andWhere).toHaveBeenCalledWith("activity.status IN (:...statuses)", { statuses });
	});

	it("counts activities of every status in the action rows", async () => {
		await service.getActionRows(GeneralReport.CLIMATE_ACTION, {}, user(Role.Root, null));
		expect(queryBuilder.andWhere).not.toHaveBeenCalled();
	});

	it("Climate action and Donor rows have the report's statuses by default; Climate finance all", async () => {
		await service.getActivityRows(GeneralReport.CLIMATE_ACTION, {}, user(Role.Root, null));
		expect(queryBuilder.andWhere).toHaveBeenCalledWith("activity.status IN (:...statuses)", {
			statuses: REPORT_ACTIVITY_STATUSES[GeneralReport.CLIMATE_ACTION],
		});
		queryBuilder.andWhere.mockClear();
		await service.getActivityRows(GeneralReport.CLIMATE_FINANCE, {}, user(Role.Root, null));
		expect(queryBuilder.andWhere).not.toHaveBeenCalled();
	});

	it("getRows: activity rows with the report's statuses, action counts with every status", async () => {
		repos.action.find.mockResolvedValue([
			Object.assign(new ActionEntity(), { actionId: "A1", validated: true, type: "Mitigation" }),
		]);
		const row = (activityId: string, status: string) =>
			Object.assign(new ActivityEntity(), { activityId, path: "A1._._", status, support: [] });
		queryBuilder.getMany.mockResolvedValue([row("T1", "Ongoing"), row("T2", "Completed")]);
		const action = await service.getRows(GeneralReport.CLIMATE_ACTION, {}, user(Role.Root, null));
		expect(action.activities.map((row) => row.activityId)).toEqual(["T1"]);
		expect(action.actions[0].activityCount).toBe(2);
		expect(queryBuilder.andWhere).not.toHaveBeenCalled();
		const finance = await service.getRows(GeneralReport.CLIMATE_FINANCE, {}, user(Role.Root, null));
		expect(finance.activities.map((row) => row.activityId)).toEqual(["T1", "T2"]);
	});

	it("refuses the Donor report to a sector-restricted user before loading anything", async () => {
		const restricted = user(Role.GovernmentUser, [Sector.Energy]);
		await expect(service.getActivityRows(GeneralReport.DONOR, {}, restricted)).rejects.toThrow(
			HttpException
		);
		await expect(service.getActionRows(GeneralReport.DONOR, {}, restricted)).rejects.toThrow(
			"generalReport.reportNotAllowed"
		);
		expect(repos.activity.createQueryBuilder).not.toHaveBeenCalled();
	});

	it("donor sources: the sources of the Donor report's support records, trimmed, one entry for spellings that differ only in spaces or case, in a fixed order", async () => {
		const record = (internationalSource: string[]) => ({
			supportId: "S",
			financeNature: "International",
			direction: "Received",
			internationalSource,
		});
		queryBuilder.getMany.mockResolvedValue([
			Object.assign(new ActivityEntity(), {
				activityId: "T1",
				path: "A1._._",
				sector: Sector.Energy,
				support: [record(["GCF", " ADB "]), record(["gcf", "GCF", ""])],
			}),
			Object.assign(new ActivityEntity(), {
				activityId: "T2",
				path: "A1._._",
				sector: Sector.Health,
				support: [record(["Australia (DFAT / ACIAR)"]), record([])],
			}),
		]);
		// "GCF" and "gcf" are one donor, listed once in the spelling that sorts first; the order is
		// by lower-cased name, not by locale, so it is the same on every machine
		expect(await service.getDonorSources(user(Role.Root, null))).toEqual([
			"ADB",
			"Australia (DFAT / ACIAR)",
			"GCF",
		]);
		// the report's statuses, as for the Donor report
		expect(queryBuilder.andWhere).toHaveBeenCalledWith("activity.status IN (:...statuses)", expect.anything());
	});

	it("donor sources: refused to a sector-restricted user before loading anything", async () => {
		await expect(service.getDonorSources(user(Role.GovernmentUser, [Sector.Energy]))).rejects.toThrow(
			"generalReport.reportNotAllowed"
		);
		expect(repos.activity.createQueryBuilder).not.toHaveBeenCalled();
	});

	it("applies the user's sectors", async () => {
		const health = user(Role.GovernmentUser, [Sector.Health]);
		expect(await service.getActivityRows(GeneralReport.CLIMATE_FINANCE, {}, health)).toEqual([]);
		const energy = user(Role.GovernmentUser, [Sector.Energy]);
		const rows = await service.getActivityRows(GeneralReport.CLIMATE_FINANCE, {}, energy);
		expect(rows.map((row) => row.activityId)).toEqual(["T1"]);
	});
});
