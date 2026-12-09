import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { ActionEntity } from "../entities/action.entity";
import { ActivityEntity } from "../entities/activity.entity";
import { ProgrammeEntity } from "../entities/programme.entity";
import { ProjectEntity } from "../entities/project.entity";
import { User } from "../entities/user.entity";
import { ActivityStatus } from "../enums/activity.enum";
import { GeneralReport, REPORT_ACTIVITY_STATUSES, ReportCurrency } from "../enums/generalReport.enum";
import { GeneralReportFilterDto } from "../dtos/generalReportFilter.dto";
import { HelperService } from "../util/helpers.service";
import { ActionReportRow, ActivityReportRow, GeneralReportFilter } from "./generalReport.types";
import { assertCanGetReport, sectorScope } from "./generalReportAccess.util";
import { GeneralReportData, buildActionRows, buildActivityRows, sourceKey } from "./generalReportRows.util";

export interface GeneralReportOptions {
	/** Activity statuses to include; by default the report's own (REPORT_ACTIVITY_STATUSES). */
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

	/** One row per validated activity of the report's statuses, with its validated support records. */
	async getActivityRows(
		report: GeneralReport,
		filterDto: GeneralReportFilterDto,
		user: User,
		options: GeneralReportOptions = {}
	): Promise<ActivityReportRow[]> {
		this.assertAccess(report, user);
		const activityStatuses = options.activityStatuses ?? REPORT_ACTIVITY_STATUSES[report] ?? undefined;
		const data = await this.loadData({ activityStatuses });
		return buildActivityRows(data, this.toFilter(filterDto), sectorScope(user, filterDto?.sectors));
	}

	/**
	 * The international sources on the validated support records the Donor report shows (validated
	 * activities of the report's statuses), trimmed. Sources that differ only in spaces or case are one
	 * donor (the filter treats them so, see sourceKey), listed once, in the spelling that sorts first
	 * ("GCF" before "gcf"), and in a fixed order (not locale dependent). Each of them gives a report with
	 * at least one row. For the donor dropdown: sources of records that are no longer in the admin-managed
	 * list are here too. Same access as the Donor report (unrestricted users only).
	 */
	async getDonorSources(user: User): Promise<string[]> {
		const rows = await this.getActivityRows(GeneralReport.DONOR, {}, user);
		const names = rows
			.flatMap((activity) => activity.support.flatMap((record) => record.internationalSource))
			.map((source) => source.trim())
			.filter((source) => source.length > 0);
		const byKey = new Map<string, string>();
		for (const name of names) {
			const key = sourceKey(name);
			const first = byKey.get(key);
			if (first === undefined || name < first) byKey.set(key, name);
		}
		return [...byKey.entries()]
			.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
			.map(([, name]) => name);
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

	/**
	 * Action and activity rows from one load (dashboard charts, TRAN-286): the activity rows have the
	 * report's statuses, as in getActivityRows; the action rows count every status, as in getActionRows.
	 */
	async getRows(
		report: GeneralReport,
		filterDto: GeneralReportFilterDto,
		user: User
	): Promise<{ actions: ActionReportRow[]; activities: ActivityReportRow[] }> {
		this.assertAccess(report, user);
		const data = await this.loadData({});
		const filter = this.toFilter(filterDto);
		const scope = sectorScope(user, filterDto?.sectors);
		const statuses: string[] | null = REPORT_ACTIVITY_STATUSES[report];
		const activities = statuses
			? data.activities.filter((activity) => statuses.includes(activity.status))
			: data.activities;
		return {
			actions: buildActionRows(data, filter, scope),
			activities: buildActivityRows({ ...data, activities }, filter, scope),
		};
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
			this.programmeRepo.find({ select: ["programmeId", "title", "path", "validated", "sector"] }),
			this.projectRepo.find({ select: ["projectId", "title", "path", "validated", "sector"] }),
			activities.getMany(),
		]);
		return { actions, programmes, projects, activities: activityList };
	}
}
