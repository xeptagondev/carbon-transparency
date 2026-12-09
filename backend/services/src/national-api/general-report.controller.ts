import { Body, Controller, Param, ParseEnumPipe, Post, Request, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { Action } from "../casl/action.enum";
import { PoliciesGuardEx } from "../casl/policy.guard";
import { GeneralReportFilterDto } from "../dtos/generalReportFilter.dto";
import { SupportEntity } from "../entities/support.entity";
import { GeneralReport } from "../enums/generalReport.enum";
import { GeneralReportExportService } from "../general-report/general-report-export.service";

/**
 * Excel downloads of the new General reports (TRAN-282 onwards): POST /generalReports/:report/export
 * with the report's filters. Same guard as the CTF downloads; the report's own access rules (user's
 * sectors, Donor report for unrestricted users only) are applied by the service.
 */
@ApiTags("General reports")
@ApiBearerAuth()
@Controller("generalReports")
export class GeneralReportController {
	constructor(private readonly exportService: GeneralReportExportService) {}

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
