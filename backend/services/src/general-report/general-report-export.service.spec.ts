import { HttpException } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { Role } from "../casl/role.enum";
import { User } from "../entities/user.entity";
import { GeneralReport } from "../enums/generalReport.enum";
import { Sector } from "../enums/sector.enum";
import { DataExportService } from "../util/dataExport.service";
import { HelperService } from "../util/helpers.service";
import { GeneralReportExportService } from "./general-report-export.service";
import { GeneralReportService } from "./general-report.service";

describe("GeneralReportExportService (TRAN-282)", () => {
	let service: GeneralReportExportService;
	let reports: { assertAccess: jest.Mock; getActionRows: jest.Mock; getActivityRows: jest.Mock };
	let dataExport: { generateReportWorkbook: jest.Mock };

	const user = (role: Role, sector: Sector[] | null) => Object.assign(new User(), { role, sector });

	beforeEach(async () => {
		reports = {
			assertAccess: jest.fn(),
			getActionRows: jest.fn().mockResolvedValue([]),
			getActivityRows: jest.fn().mockResolvedValue([]),
		};
		dataExport = { generateReportWorkbook: jest.fn().mockResolvedValue({ url: "u", outputFileName: "f" }) };
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				GeneralReportExportService,
				{ provide: GeneralReportService, useValue: reports },
				{ provide: DataExportService, useValue: dataExport },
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

	it("access is checked first; the other reports are not available yet", async () => {
		reports.assertAccess.mockImplementation(() => {
			throw new HttpException("generalReport.reportNotAllowed", 403);
		});
		await expect(
			service.export(GeneralReport.DONOR, {}, user(Role.GovernmentUser, [Sector.Energy]))
		).rejects.toThrow("generalReport.reportNotAllowed");
		reports.assertAccess.mockReset();
		await expect(service.export(GeneralReport.CLIMATE_ACTION, {}, user(Role.Root, null))).rejects.toThrow(
			"generalReport.reportNotAvailable"
		);
		expect(reports.getActionRows).not.toHaveBeenCalled();
	});
});
