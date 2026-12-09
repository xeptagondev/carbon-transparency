import { Body, Controller, Post, Request, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { Action } from "../casl/action.enum";
import { PoliciesGuardEx } from "../casl/policy.guard";
import { GeneralReportFilterDto } from "../dtos/generalReportFilter.dto";
import { ActivityEntity } from "../entities/activity.entity";
import { DashboardService } from "../general-report/dashboard.service";

/**
 * Data for the new dashboard charts (TRAN-286). Any signed-in user; the service applies the
 * user's sectors and the report access rules (donor summary: unrestricted users only).
 */
@ApiTags("Dashboard")
@ApiBearerAuth()
@Controller("dashboard")
export class DashboardController {
	constructor(private readonly dashboardService: DashboardService) {}

	@UseGuards(JwtAuthGuard, PoliciesGuardEx(true, Action.Read, ActivityEntity, true))
	@Post("overview")
	overview(@Body() filter: GeneralReportFilterDto, @Request() req) {
		return this.dashboardService.overview(filter, req.user);
	}

	@UseGuards(JwtAuthGuard, PoliciesGuardEx(true, Action.Read, ActivityEntity, true))
	@Post("financeNeeds")
	financeNeeds(@Body() filter: GeneralReportFilterDto, @Request() req) {
		return this.dashboardService.financeNeeds(filter, req.user);
	}

	@UseGuards(JwtAuthGuard, PoliciesGuardEx(true, Action.Read, ActivityEntity, true))
	@Post("financeFlows")
	financeFlows(@Body() filter: GeneralReportFilterDto, @Request() req) {
		return this.dashboardService.financeFlows(filter, req.user);
	}

	@UseGuards(JwtAuthGuard, PoliciesGuardEx(true, Action.Read, ActivityEntity, true))
	@Post("financeGaps")
	financeGaps(@Body() filter: GeneralReportFilterDto, @Request() req) {
		return this.dashboardService.financeGaps(filter, req.user);
	}

	@UseGuards(JwtAuthGuard, PoliciesGuardEx(true, Action.Read, ActivityEntity, true))
	@Post("kpiProgress")
	kpiProgress(@Body() filter: GeneralReportFilterDto, @Request() req) {
		return this.dashboardService.kpiProgress(filter, req.user);
	}

	@UseGuards(JwtAuthGuard, PoliciesGuardEx(true, Action.Read, ActivityEntity, true))
	@Post("donorSummary")
	donorSummary(@Body() filter: GeneralReportFilterDto, @Request() req) {
		return this.dashboardService.donorSummary(filter, req.user);
	}
}
