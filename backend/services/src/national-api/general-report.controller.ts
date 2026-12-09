import { Body, Controller, Get, Param, ParseEnumPipe, Post, Request, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { Action } from "../casl/action.enum";
import { PoliciesGuardEx } from "../casl/policy.guard";
import { GeneralReportFilterDto } from "../dtos/generalReportFilter.dto";
import { SupportEntity } from "../entities/support.entity";
import { GeneralReport } from "../enums/generalReport.enum";
import { GeneralReportExportService } from "../general-report/general-report-export.service";
import { GeneralReportService } from "../general-report/general-report.service";

/**
 * Excel downloads of the new General reports (TRAN-282 onwards): POST /generalReports/:report/export
 * with the report's filters. Same guard as the CTF downloads; the report's own access rules (user's
 * sectors, Donor report for unrestricted users only) are applied by the service.
 */
@ApiTags("General reports")
@ApiBearerAuth()
@Controller("generalReports")
export class GeneralReportController {
	constructor(
		private readonly exportService: GeneralReportExportService,
		private readonly reportService: GeneralReportService
	) {}

	/**
	 * GET /generalReports/donorSources: the international sources the Donor report can be run for
	 * (TRAN-284, for the donor dropdown of TRAN-285). Donor report access: 403 for sector-restricted users.
	 */
	@UseGuards(JwtAuthGuard, PoliciesGuardEx(true, Action.Read, SupportEntity, true))
	@Get("donorSources")
	donorSources(@Request() req): Promise<string[]> {
		return this.reportService.getDonorSources(req.user);
	}


	@UseGuards(JwtAuthGuard, PoliciesGuardEx(true, Action.Read, SupportEntity, true))
	@Post(":report/export")
	export(
		@Param("report", new ParseEnumPipe(GeneralReport)) report: GeneralReport,
		@Body() filter: GeneralReportFilterDto,
		@Request() req
	) {
		return this.exportService.export(report, filter, req.user);
	}
}
