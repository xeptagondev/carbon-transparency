import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { ActionEntity } from "../entities/action.entity";
import { ActivityEntity } from "../entities/activity.entity";
import { ProgrammeEntity } from "../entities/programme.entity";
import { ProjectEntity } from "../entities/project.entity";
import { User } from "../entities/user.entity";
import { ActivityStatus } from "../enums/activity.enum";
import { GeneralReport, ReportCurrency } from "../enums/generalReport.enum";
import { GeneralReportFilterDto } from "../dtos/generalReportFilter.dto";
import { HelperService } from "../util/helpers.service";
import { ActionReportRow, ActivityReportRow, GeneralReportFilter } from "./generalReport.types";
import { assertCanGetReport, sectorScope } from "./generalReportAccess.util";
import { GeneralReportData, buildActionRows, buildActivityRows } from "./generalReportRows.util";

export interface GeneralReportOptions {
	/** Activity statuses to include; all statuses when empty. */
	activityStatuses?: ActivityStatus[];
}

/**
 * The data behind the General reports, their PDFs and the dashboard charts (TRAN-279): validated
 * records only, with the user's sector access, the chosen filters and the chosen currency applied.
 */
@Injectable()
export class GeneralReportService {
	constructor(
		@InjectRepository(ActionEntity) private actionRepo: Repository<ActionEntity>,
		@InjectRepository(ProgrammeEntity) private programmeRepo: Repository<ProgrammeEntity>,
		@InjectRepository(ProjectEntity) private projectRepo: Repository<ProjectEntity>,
		@InjectRepository(ActivityEntity) private activityRepo: Repository<ActivityEntity>,
		private helperService: HelperService
	) {}

	/** One row per validated activity, with its validated support records. */
	async getActivityRows(
		report: GeneralReport,
		filterDto: GeneralReportFilterDto,
		user: User,
		options: GeneralReportOptions = {}
	): Promise<ActivityReportRow[]> {
		this.assertAccess(report, user);
		const data = await this.loadData(options);
		return buildActivityRows(data, this.toFilter(filterDto), sectorScope(user, filterDto?.sectors));
	}

	/**
	 * One row per validated action, with the counts and totals of what is linked below it. They count
	 * activities of every status, so an action has the same figures in every report.
	 */
	async getActionRows(
		report: GeneralReport,
		filterDto: GeneralReportFilterDto,
		user: User
	): Promise<ActionReportRow[]> {
		this.assertAccess(report, user);
		const data = await this.loadData({});
		return buildActionRows(data, this.toFilter(filterDto), sectorScope(user, filterDto?.sectors));
	}

	/** 403 when the user may not get this report (Donor: unrestricted users only). */
	assertAccess(report: GeneralReport, user: User) {
		assertCanGetReport(report, user, (key) => this.helperService.formatReqMessagesString(key, []));
	}

	private toFilter(filterDto: GeneralReportFilterDto): GeneralReportFilter {
		return {
			currency: filterDto?.currency ?? ReportCurrency.USD,
			types: filterDto?.types,
			sectors: filterDto?.sectors,
			internationalSource: filterDto?.internationalSource,
		};
	}

	private async loadData(options: GeneralReportOptions): Promise<GeneralReportData> {
		const activities = this.activityRepo
			.createQueryBuilder("activity")
			.leftJoinAndSelect("activity.support", "support", "support.validated = :validated", {
				validated: true,
			})
			.where("activity.validated = :validated", { validated: true });
		if (options.activityStatuses && options.activityStatuses.length > 0) {
			activities.andWhere("activity.status IN (:...statuses)", { statuses: options.activityStatuses });
		}

		const [actions, programmes, projects, activityList] = await Promise.all([
			this.actionRepo.find(),
			this.programmeRepo.find({ select: ["programmeId", "title", "path", "validated"] }),
			this.projectRepo.find({ select: ["projectId", "title", "path", "validated"] }),
			activities.getMany(),
		]);
		return { actions, programmes, projects, activities: activityList };
	}
}
