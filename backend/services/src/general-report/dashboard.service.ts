import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { User } from "../entities/user.entity";
import { GeneralReport } from "../enums/generalReport.enum";
import { GeneralReportFilterDto } from "../dtos/generalReportFilter.dto";
import { KpiService } from "../kpi/kpi.service";
import { HelperService } from "../util/helpers.service";
import { KpiProgress } from "../util/kpiProgress.util";
import {
	DonorSummaryData,
	FinanceFlowsData,
	FinanceGapsData,
	FinanceNeedsData,
	KpiProgressData,
	OverviewData,
} from "./dashboard.types";
import {
	buildDonorSummary,
	buildFinanceFlows,
	buildFinanceGaps,
	buildFinanceNeeds,
	buildKpiProgress,
	buildOverview,
} from "./dashboard.util";
import { GeneralReportService } from "./general-report.service";
import { ActivityReportRow } from "./generalReport.types";

/**
 * Totals and counts for the dashboard charts (TRAN-286), from the same rows, filters and access as
 * the General reports, so a chart and its Excel report agree. The Climate action tab follows the
 * Climate action report, the Climate finance tab the Climate finance report, the donor summary the
 * Donor report (unrestricted users only).
 */
@Injectable()
export class DashboardService {
	constructor(
		private generalReportService: GeneralReportService,
		private kpiService: KpiService,
		private helperService: HelperService
	) {}

	async overview(filter: GeneralReportFilterDto, user: User): Promise<OverviewData> {
		const { actions, activities } = await this.rows(GeneralReport.CLIMATE_ACTION, filter, user);
		return buildOverview(actions, activities);
	}

	async financeNeeds(filter: GeneralReportFilterDto, user: User): Promise<FinanceNeedsData> {
		const { actions } = await this.rows(GeneralReport.CLIMATE_FINANCE, filter, user);
		return buildFinanceNeeds(actions);
	}

	async financeFlows(filter: GeneralReportFilterDto, user: User): Promise<FinanceFlowsData> {
		const { activities } = await this.rows(GeneralReport.CLIMATE_FINANCE, filter, user);
		return buildFinanceFlows(activities);
	}

	async financeGaps(filter: GeneralReportFilterDto, user: User): Promise<FinanceGapsData> {
		const { actions } = await this.rows(GeneralReport.CLIMATE_FINANCE, filter, user);
		return buildFinanceGaps(actions);
	}

	/** All the activity's KPIs, its parents' and its own (TRAN-280, Climate action report). */
	async kpiProgress(filter: GeneralReportFilterDto, user: User): Promise<KpiProgressData> {
		const { activities } = await this.rows(GeneralReport.CLIMATE_ACTION, filter, user);
		return buildKpiProgress(activities, await this.progress(activities, "all"));
	}

	/** One international source; the activities' own KPIs only (TRAN-280, Donor report). */
	async donorSummary(filter: GeneralReportFilterDto, user: User): Promise<DonorSummaryData> {
		this.generalReportService.assertAccess(GeneralReport.DONOR, user);
		if (!filter?.internationalSource) {
			throw new HttpException(
				this.helperService.formatReqMessagesString("generalReport.sourceRequired", []),
				HttpStatus.BAD_REQUEST
			);
		}
		const { activities } = await this.generalReportService.getRows(GeneralReport.DONOR, filter, user);
		return buildDonorSummary(filter.internationalSource, activities, await this.progress(activities, "own"));
	}

	/** The Climate action and Climate finance tabs do not filter by source. */
	private rows(report: GeneralReport, filter: GeneralReportFilterDto, user: User) {
		return this.generalReportService.getRows(report, { ...filter, internationalSource: undefined }, user);
	}

	private async progress(
		activities: ActivityReportRow[],
		kpis: "all" | "own"
	): Promise<Map<string, KpiProgress>> {
		const progress = await this.kpiService.getActivityKpiProgress(
			activities.map((activity) => activity.activityId)
		);
		return new Map(progress.map((entry) => [entry.activityId, entry[kpis]]));
	}
}
