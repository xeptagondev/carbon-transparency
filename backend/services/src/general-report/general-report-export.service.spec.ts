import { HttpException } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { Role } from "../casl/role.enum";
import { User } from "../entities/user.entity";
import { GeneralReport } from "../enums/generalReport.enum";
import { Sector } from "../enums/sector.enum";
import { KpiService } from "../kpi/kpi.service";
import { DataExportService } from "../util/dataExport.service";
import { exportDate } from "../util/reportWorkbook.util";
import { HelperService } from "../util/helpers.service";
import { GeneralReportExportService } from "./general-report-export.service";
import { GeneralReportService } from "./general-report.service";

describe("GeneralReportExportService (TRAN-282)", () => {
	let service: GeneralReportExportService;
	let reports: { assertAccess: jest.Mock; getActionRows: jest.Mock; getActivityRows: jest.Mock };
	let dataExport: { generateReportWorkbook: jest.Mock };
	let kpis: {
		getOwnKpisOfActivities: jest.Mock;
		getActionKpisForReport: jest.Mock;
		getActivityKpisForReport: jest.Mock;
	};

	const user = (role: Role, sector: Sector[] | null) => Object.assign(new User(), { role, sector });

	beforeEach(async () => {
		reports = {
			assertAccess: jest.fn(),
			getActionRows: jest.fn().mockResolvedValue([]),
			getActivityRows: jest.fn().mockResolvedValue([]),
		};
		kpis = {
			getOwnKpisOfActivities: jest.fn().mockResolvedValue(new Map()),
			getActionKpisForReport: jest.fn().mockResolvedValue(new Map()),
			getActivityKpisForReport: jest.fn().mockResolvedValue(new Map()),
		};
		dataExport = { generateReportWorkbook: jest.fn().mockResolvedValue({ url: "u", outputFileName: "f" }) };
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				GeneralReportExportService,
				{ provide: GeneralReportService, useValue: reports },
				{ provide: DataExportService, useValue: dataExport },
				{ provide: KpiService, useValue: kpis },
				{
					provide: HelperService,
					useValue: {
						// key plus its arguments, so the test can see what was asked for
						formatReqMessagesString: jest.fn((key: string, args: string[]) =>
							args.length ? `${key}[${args.join("|")}]` : key
						),
					},
				},
			],
		}).compile();
		service = module.get(GeneralReportExportService);
	});

	it("Climate finance: both tables' rows, without a source filter, written as one file", async () => {
		const root = user(Role.Root, null);
		const result = await service.export(
			GeneralReport.CLIMATE_FINANCE,
			{ currency: "VUV" as never, internationalSource: "GCF" },
			root
		);
		expect(result).toEqual({ url: "u", outputFileName: "f" });
		const filter = { currency: "VUV", internationalSource: undefined };
		expect(reports.getActionRows).toHaveBeenCalledWith(GeneralReport.CLIMATE_FINANCE, filter, root);
		expect(reports.getActivityRows).toHaveBeenCalledWith(GeneralReport.CLIMATE_FINANCE, filter, root);
		const [sheets, fileName] = dataExport.generateReportWorkbook.mock.calls[0];
		expect(fileName).toBe("generalReport.climateFinance.fileName");
		expect(sheets.map((s) => s.name)).toEqual([
			"generalReport.climateFinance.table1Sheet",
			"generalReport.climateFinance.table2Sheet",
		]);
		expect(sheets[1].lines).toContain("generalReport.currencyLine[VUV]");
	});

	it("the filter line shows the sectors the user actually gets", async () => {
		await service.export(GeneralReport.CLIMATE_FINANCE, {}, user(Role.GovernmentUser, [Sector.Agriculture]));
		const [sheets] = dataExport.generateReportWorkbook.mock.calls[0];
		const line = /^generalReport\.filterLine\[USD\|generalReport\.all\|Agriculture\|\d{4}-\d{2}-\d{2}\]$/;
		expect(sheets[0].lines[1]).toMatch(line);
	});

	it("a sector filter that matches none of the user's sectors says None, not an empty list", async () => {
		await service.export(
			GeneralReport.CLIMATE_FINANCE,
			{ sectors: [Sector.Agriculture] },
			user(Role.GovernmentUser, [Sector.Energy])
		);
		const [sheets] = dataExport.generateReportWorkbook.mock.calls[0];
		expect(sheets[0].lines[1]).toMatch(/^generalReport\.filterLine\[USD\|generalReport\.all\|generalReport\.none\|/);
	});

	it("the download date is the local date, as in the file name (not the UTC date)", async () => {
		jest.useFakeTimers({ now: new Date(2026, 11, 10, 0, 30, 0), doNotFake: ["performance"] });
		try {
			await service.export(GeneralReport.CLIMATE_FINANCE, {}, user(Role.Root, null));
		} finally {
			jest.useRealTimers();
		}
		const [sheets] = dataExport.generateReportWorkbook.mock.calls[0];
		expect(sheets[0].lines[1]).toMatch(/\|2026-12-10\]$/);
	});

	it("access is checked first", async () => {
		reports.assertAccess.mockImplementation(() => {
			throw new HttpException("generalReport.reportNotAllowed", 403);
		});
		await expect(
			service.export(GeneralReport.DONOR, {}, user(Role.GovernmentUser, [Sector.Energy]))
		).rejects.toThrow("generalReport.reportNotAllowed");
		reports.assertAccess.mockReset();
		expect(reports.getActionRows).not.toHaveBeenCalled();
	});

	describe("Climate action report (TRAN-283)", () => {
		it("both tables from the action and activity rows, with their KPIs, and no currency line", async () => {
			const root = user(Role.Root, null);
			const entities = { nationalImplementingEntities: [], internationalImplementingEntities: [] };
			reports.getActionRows.mockResolvedValue([
				{ actionId: "A1", activityIds: ["T1", "T2"], natAnchor: [], policyReference: [], contributionToSdgs: [], ...entities },
			]);
			reports.getActivityRows.mockResolvedValue([
				{ activityId: "T1", nationalImplementingEntity: [], internationalImplementingEntity: [], recipientEntities: [] },
				{ activityId: "T2", nationalImplementingEntity: [], internationalImplementingEntity: [], recipientEntities: [] },
			]);
			const result = await service.export(
				GeneralReport.CLIMATE_ACTION,
				{ currency: "VUV" as never, internationalSource: "GCF", types: ["Mitigation"] as never },
				root
			);
			expect(result).toEqual({ url: "u", outputFileName: "f" });
			const filter = { currency: "VUV", internationalSource: undefined, types: ["Mitigation"] };
			expect(reports.getActionRows).toHaveBeenCalledWith(GeneralReport.CLIMATE_ACTION, filter, root);
			expect(reports.getActivityRows).toHaveBeenCalledWith(GeneralReport.CLIMATE_ACTION, filter, root);
			expect(kpis.getActionKpisForReport).toHaveBeenCalledWith([{ actionId: "A1", activityIds: ["T1", "T2"] }]);
			expect(kpis.getActivityKpisForReport).toHaveBeenCalledWith(["T1", "T2"]);
			const [sheets, fileName] = dataExport.generateReportWorkbook.mock.calls[0];
			expect(fileName).toBe("generalReport.climateAction.fileName");
			expect(sheets.map((s) => s.name)).toEqual([
				"generalReport.climateAction.table1Sheet",
				"generalReport.climateAction.table2Sheet",
			]);
			for (const sheet of sheets) {
				expect(sheet.lines.join("|")).not.toContain("currencyLine");
				expect(sheet.lines[sheet.lines.length - 1]).toMatch(
					/^generalReport\.climateAction\.filterLine\[Mitigation\|generalReport\.all\|\d{4}-\d{2}-\d{2}\]$/
				);
			}
			expect(sheets[1].lines).toContain("generalReport.climateAction.parentKpiNote.activityValue");
		});

		it("a restricted user gets their sectors, and the same access check as the data", async () => {
			await service.export(GeneralReport.CLIMATE_ACTION, {}, user(Role.GovernmentUser, [Sector.Energy]));
			expect(reports.assertAccess).toHaveBeenCalledWith(GeneralReport.CLIMATE_ACTION, expect.anything());
			const [sheets] = dataExport.generateReportWorkbook.mock.calls[0];
			expect(sheets[0].lines[2]).toMatch(/^generalReport\.climateAction\.filterLine\[generalReport\.all\|Energy\|/);
		});
	});

	describe("Donor report (TRAN-284)", () => {
		const root = () => user(Role.Root, null);

		it("needs an international source", async () => {
			for (const internationalSource of [undefined, "", "   "]) {
				await expect(service.export(GeneralReport.DONOR, { internationalSource }, root())).rejects.toThrow(
					"generalReport.sourceRequired"
				);
			}
			expect(reports.getActivityRows).not.toHaveBeenCalled();
			expect(dataExport.generateReportWorkbook).not.toHaveBeenCalled();
		});

		it("gets the donor's activity rows with the currency only, then their own KPIs, and writes one sheet", async () => {
			const rows = [{ activityId: "T1", support: [] }, { activityId: "T2", support: [] }];
			reports.getActivityRows.mockResolvedValue(rows);
			const result = await service.export(
				GeneralReport.DONOR,
				{ currency: "VUV" as never, internationalSource: " GCF ", types: ["Mitigation"] as never, sectors: [Sector.Energy] },
				root()
			);
			expect(result).toEqual({ url: "u", outputFileName: "f" });
			expect(reports.assertAccess).toHaveBeenCalledWith(GeneralReport.DONOR, expect.anything());
			expect(reports.getActivityRows).toHaveBeenCalledWith(
				GeneralReport.DONOR,
				{ currency: "VUV", internationalSource: "GCF" },
				expect.anything()
			);
			expect(reports.getActionRows).not.toHaveBeenCalled();
			expect(kpis.getOwnKpisOfActivities).toHaveBeenCalledWith(["T1", "T2"]);
			const [sheets, fileName] = dataExport.generateReportWorkbook.mock.calls[0];
			expect(fileName).toBe("generalReport.donor.fileName[GCF]");
			expect(sheets).toHaveLength(1);
			expect(sheets[0].name).toBe("generalReport.donor.sheet");
			expect(sheets[0].lines).toContain(
				"generalReport.donor.filterLine[VUV|GCF|" + exportDate() + "]"
			);
			expect(sheets[0].lines).toContain("generalReport.currencyLine[VUV]");
			expect(sheets[0].lines).toContain("generalReport.donor.sharedSourcesNote");
		});

		it("the download date is the local date, as in the file name (not the UTC date)", async () => {
			jest.useFakeTimers({ now: new Date(2026, 11, 10, 0, 30, 0), doNotFake: ["performance"] });
			try {
				await service.export(GeneralReport.DONOR, { internationalSource: "GCF" }, root());
			} finally {
				jest.useRealTimers();
			}
			const [sheets] = dataExport.generateReportWorkbook.mock.calls[0];
			expect(sheets[0].lines).toContain("generalReport.donor.filterLine[USD|GCF|2026-12-10]");
		});

		it("is refused for a sector-restricted user before anything is loaded", async () => {
			reports.assertAccess.mockImplementation(() => {
				throw new HttpException("generalReport.reportNotAllowed", 403);
			});
			await expect(
				service.export(GeneralReport.DONOR, { internationalSource: "GCF" }, user(Role.GovernmentUser, [Sector.Energy]))
			).rejects.toThrow("generalReport.reportNotAllowed");
			expect(reports.getActivityRows).not.toHaveBeenCalled();
			expect(kpis.getOwnKpisOfActivities).not.toHaveBeenCalled();
		});
	});
});
