import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { GeneralReportFilterDto } from "../dtos/generalReportFilter.dto";
import { User } from "../entities/user.entity";
import { GeneralReport, ReportCurrency } from "../enums/generalReport.enum";
import { DataExportService } from "../util/dataExport.service";
import { exportDate } from "../util/reportWorkbook.util";
import { HelperService } from "../util/helpers.service";
import { climateFinanceSheets } from "./climateFinanceReport.util";
import { GeneralReportService } from "./general-report.service";
import { sectorScope } from "./generalReportAccess.util";

/**
 * Excel downloads of the new General reports (TRAN-282 onwards), from the TRAN-279 rows and written
 * with the TRAN-281 workbook writer. Returns the file's link, as the CTF downloads do.
 */
@Injectable()
export class GeneralReportExportService {
	constructor(
		private generalReportService: GeneralReportService,
		private dataExportService: DataExportService,
		private helperService: HelperService
	) {}

	async export(
		report: GeneralReport,
		filterDto: GeneralReportFilterDto,
		user: User
	): Promise<{ url: string; outputFileName: string }> {
		this.generalReportService.assertAccess(report, user);
		if (report !== GeneralReport.CLIMATE_FINANCE) {
			throw new HttpException(this.text("generalReport.reportNotAvailable"), HttpStatus.BAD_REQUEST);
		}
		return this.climateFinance({ ...filterDto, internationalSource: undefined }, user);
	}

	/** Table 1 (actions) and Table 2 (activities and support), every activity status. */
	private async climateFinance(filterDto: GeneralReportFilterDto, user: User) {
		const report = GeneralReport.CLIMATE_FINANCE;
		const [actions, activities] = await Promise.all([
			this.generalReportService.getActionRows(report, filterDto, user),
			this.generalReportService.getActivityRows(report, filterDto, user),
		]);
		const currency = filterDto?.currency ?? ReportCurrency.USD;
		const sheets = climateFinanceSheets(actions, activities, {
			currency,
			filterLine: this.filterLine(filterDto, user, currency),
			currencyLine: this.text("generalReport.currencyLine", [currency]),
			text: (key, args) => this.text(`generalReport.climateFinance.${key}`, args),
		});
		return this.dataExportService.generateReportWorkbook(
			sheets,
			this.text("generalReport.climateFinance.fileName")
		);
	}

	/** The filters used: the sectors are those the user actually gets (their own when restricted). */
	private filterLine(filterDto: GeneralReportFilterDto, user: User, currency: string): string {
		const all = this.text("generalReport.all");
		const types = filterDto?.types?.length ? filterDto.types.join(", ") : all;
		const scope = sectorScope(user, filterDto?.sectors);
		// A sector filter that matches none of the user's sectors leaves no sector: say so.
		const sectors =
			scope === null ? all : scope.length > 0 ? scope.join(", ") : this.text("generalReport.none");
		return this.text("generalReport.filterLine", [currency, types, sectors, exportDate()]);
	}

	private text(key: string, args: string[] = []): string {
		return this.helperService.formatReqMessagesString(key, args);
	}
}
