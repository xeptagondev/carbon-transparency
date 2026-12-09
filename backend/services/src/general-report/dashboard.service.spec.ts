import { HttpException } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { Role } from "../casl/role.enum";
import { User } from "../entities/user.entity";
import { GeneralReport } from "../enums/generalReport.enum";
import { KpiProgressStatus } from "../enums/kpi.enum";
import { Sector } from "../enums/sector.enum";
import { KpiService } from "../kpi/kpi.service";
import { HelperService } from "../util/helpers.service";
import { DashboardService } from "./dashboard.service";
import { GeneralReportService } from "./general-report.service";

describe("DashboardService (TRAN-286)", () => {
	let service: DashboardService;
	let reports: { getRows: jest.Mock; assertAccess: jest.Mock };
	let kpis: { getActivityKpiProgress: jest.Mock };

	const user = (role: Role, sector: Sector[] | null) => Object.assign(new User(), { role, sector });
	const progress = (status: KpiProgressStatus) => ({ overall: status, byType: {} });

	beforeEach(async () => {
		reports = {
			getRows: jest.fn().mockResolvedValue({
				actions: [],
				activities: [{ activityId: "T1", sector: Sector.Energy, support: [] }],
			}),
			assertAccess: jest.fn(),
		};
		kpis = {
			getActivityKpiProgress: jest.fn().mockResolvedValue([
				{
					activityId: "T1",
					all: progress(KpiProgressStatus.TARGET_MET),
					own: progress(KpiProgressStatus.NO_PROGRESS),
				},
			]),
		};
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				DashboardService,
				{ provide: GeneralReportService, useValue: reports },
				{ provide: KpiService, useValue: kpis },
				{ provide: HelperService, useValue: { formatReqMessagesString: jest.fn((key: string) => key) } },
			],
		}).compile();
		service = module.get(DashboardService);
	});

	it("Climate action and Climate finance tabs use their report's access and ignore a source", async () => {
		const root = user(Role.Root, null);
		await service.overview({ internationalSource: "GCF", sectors: [Sector.Energy] }, root);
		expect(reports.getRows).toHaveBeenCalledWith(
			GeneralReport.CLIMATE_ACTION,
			{ internationalSource: undefined, sectors: [Sector.Energy] },
			root
		);
		await service.financeGaps({}, root);
		expect(reports.getRows).toHaveBeenLastCalledWith(
			GeneralReport.CLIMATE_FINANCE,
			{ internationalSource: undefined },
			root
		);
	});

	it("KPI progress uses all the activity's KPIs", async () => {
		const result = await service.kpiProgress({}, user(Role.Root, null));
		expect(kpis.getActivityKpiProgress).toHaveBeenCalledWith(["T1"]);
		expect(result.overall.targetMet).toBe(1);
	});

	it("donor summary uses the activities' own KPIs and the Donor report rows", async () => {
		const root = user(Role.Root, null);
		const result = await service.donorSummary({ internationalSource: "GCF" }, root);
		expect(reports.getRows).toHaveBeenCalledWith(GeneralReport.DONOR, { internationalSource: "GCF" }, root);
		expect(result.kpiProgress.overall.noProgress).toBe(1);
	});

	it("donor summary: access is checked first, then a source is required", async () => {
		reports.assertAccess.mockImplementation(() => {
			throw new HttpException("generalReport.reportNotAllowed", 403);
		});
		await expect(service.donorSummary({}, user(Role.GovernmentUser, [Sector.Energy]))).rejects.toThrow(
			"generalReport.reportNotAllowed"
		);
		reports.assertAccess.mockReset();
		await expect(service.donorSummary({}, user(Role.Root, null))).rejects.toThrow(
			"generalReport.sourceRequired"
		);
		expect(reports.getRows).not.toHaveBeenCalled();
	});
});
