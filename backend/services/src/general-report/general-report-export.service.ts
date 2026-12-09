import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { GeneralReportFilterDto } from "../dtos/generalReportFilter.dto";
import { User } from "../entities/user.entity";
import { GeneralReport, ReportCurrency } from "../enums/generalReport.enum";
import { KpiService } from "../kpi/kpi.service";
import { DataExportService } from "../util/dataExport.service";
import { exportDate } from "../util/reportWorkbook.util";
import { HelperService } from "../util/helpers.service";
import { climateFinanceSheets } from "./climateFinanceReport.util";
import { donorSheets } from "./donorReport.util";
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
		private kpiService: KpiService,
		private helperService: HelperService
	) {}

	async export(
		report: GeneralReport,
		filterDto: GeneralReportFilterDto,
		user: User
	): Promise<{ url: string; outputFileName: string }> {
		this.generalReportService.assertAccess(report, user);
		if (report === GeneralReport.CLIMATE_FINANCE) {
			return this.climateFinance({ ...filterDto, internationalSource: undefined }, user);
		}
		if (report === GeneralReport.DONOR) {
			return this.donor(filterDto, user);
		}
		throw new HttpException(this.text("generalReport.reportNotAvailable"), HttpStatus.BAD_REQUEST);
	}

	/**
	 * One sheet, for the chosen international source (required): its support records, with the
	 * activity's own KPIs. Only the source and the currency apply; the user has every sector, as
	 * only unrestricted users get this report.
	 */
	private async donor(filterDto: GeneralReportFilterDto, user: User) {
		const source = filterDto?.internationalSource?.trim();
		if (!source) {
			throw new HttpException(this.text("generalReport.sourceRequired"), HttpStatus.BAD_REQUEST);
		}
		const currency = filterDto?.currency ?? ReportCurrency.USD;
		const activities = await this.generalReportService.getActivityRows(
			GeneralReport.DONOR,
			{ currency, internationalSource: source },
			user
		);
		const kpis = await this.kpiService.getOwnKpisOfActivities(activities.map((row) => row.activityId));
		const today = new Date().toISOString().slice(0, 10);
		const sheets = donorSheets(activities, kpis, {
			text: (key, args) => this.text(`generalReport.donor.${key}`, args),
			shared: (key, args) => this.text(`generalReport.climateFinance.${key}`, args),
			filterLine: this.text("generalReport.donor.filterLine", [currency, source, today]),
			currencyLine: this.text("generalReport.currencyLine", [currency]),
		});
		return this.dataExportService.generateReportWorkbook(
			sheets,
			this.text("generalReport.donor.fileName", [source])
		);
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
