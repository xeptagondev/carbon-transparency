import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { InjectEntityManager, InjectRepository } from "@nestjs/typeorm";
import { KpiEntity } from "../entities/kpi.entity";
import { EntityManager, Repository } from "typeorm";
import { EntityType } from "../enums/shared.enum";
import { ActivityEntity } from "../entities/activity.entity";
import { HelperService } from "../util/helpers.service";
import { AchievementEntity } from "../entities/achievement.entity";
import { ActionEntity } from "../entities/action.entity";
import { ProgrammeEntity } from "../entities/programme.entity";
import { ProjectEntity } from "../entities/project.entity";
import { AchievementDtoList } from "../dtos/achievementDto";
import { User } from "../entities/user.entity";
import { plainToClass } from "class-transformer";
import { DataResponseMessageDto } from "../dtos/data.response.message";
import { PayloadValidator } from "../validation/payload.validator";
import { KpiType } from "../enums/kpi.enum";
import {
	ActivityKpiProgress,
	ActivityKpiValue,
	ActivityOwnKpi,
	ActivityReportKpi,
	KpiLevel,
	ReportKpi,
	activityKpiProgress,
} from "../util/kpiProgress.util";
import { RecordChangedException, RecordHashService, SKIP_RECORD_HASH_CHECK } from "../util/recordHash.service";

@Injectable()
export class KpiService {
	constructor(
		private recordHashService: RecordHashService,
		@InjectEntityManager() private entityManager: EntityManager,
		@InjectRepository(KpiEntity) private kpiRepo: Repository<KpiEntity>,
		@InjectRepository(AchievementEntity) private achievementRepo: Repository<AchievementEntity>,
		@InjectRepository(ActivityEntity) private activityRepo: Repository<ActivityEntity>,
		@InjectRepository(ActionEntity) private actionRepo: Repository<ActionEntity>,
		@InjectRepository(ProgrammeEntity) private programmeRepo: Repository<ProgrammeEntity>,
		@InjectRepository(ProjectEntity) private projectRepo: Repository<ProjectEntity>,
		private helperService: HelperService,
		private payloadValidator: PayloadValidator
	) { }

	//MARK: Find KPIs by creator type and id
	async getKpisByCreatorTypeAndCreatorId(creatorType: string, creatorId: string) {
		return await this.kpiRepo.createQueryBuilder('kpi')
			.where('kpi.creatorType = :creatorType AND kpi.creatorId = :creatorId', { creatorType, creatorId })
			.getMany();
	}

	//MARK: Create Achievements
	async createAchievements(achievementDtoList: AchievementDtoList, user: User) {
		const achievements = [];

		// the record hash in the request covers one activity
		const { recordHash } = achievementDtoList;
		const activityId = achievementDtoList.achievements[0].activityId;
		if (
			recordHash !== SKIP_RECORD_HASH_CHECK &&
			achievementDtoList.achievements.some((achievement) => achievement.activityId !== activityId)
		) {
			throw new HttpException(
				this.helperService.formatReqMessagesString("kpi.achievementsOfOneActivity", []),
				HttpStatus.BAD_REQUEST
			);
		}

		for(const achievementDto of achievementDtoList.achievements) {
			const achievement: AchievementEntity = plainToClass(AchievementEntity, achievementDto);

			const activity = await this.findActivityById(achievementDto.activityId);
			if (!activity) {
				throw new HttpException(
					this.helperService.formatReqMessagesString(
						"kpi.activityNotFound",
						[achievementDto.activityId]
					),
					HttpStatus.BAD_REQUEST
				);
			}

			this.payloadValidator.validateAchievementDetails(achievementDto.achieved, achievementDto.additionalInfo);
			const additionalInfo = achievementDto.additionalInfo?.trim();
			achievement.additionalInfo = additionalInfo ? additionalInfo : null;

			const hasAchieved = achievementDto.achieved !== undefined && achievementDto.achieved !== null;
			if (!hasAchieved && !additionalInfo) {
				throw new HttpException(
					this.helperService.formatReqMessagesString("kpi.achievementEmpty", []),
					HttpStatus.BAD_REQUEST
				);
			}
	
			const kpi = await this.findKpiById(achievementDto.kpiId);
			if (!kpi) {
				throw new HttpException(
					this.helperService.formatReqMessagesString(
						"kpi.kpiNotFound",
						[achievementDto.kpiId]
					),
					HttpStatus.BAD_REQUEST
				);
			}
	
			achievement.kpi = kpi;
			achievement.activity = activity;
			achievement.achieved = hasAchieved ? parseFloat(achievementDto.achieved.toFixed(2)) : null;
	
			const activityKpis = await this.getKpisForEntity(activity.activityId, EntityType.ACTIVITY);
	
			if (!activityKpis.some(kpi => kpi.kpiId === achievementDto.kpiId)) {
				throw new HttpException(
					this.helperService.formatReqMessagesString(
						"kpi.kpiNotLinkedToActivity",
						[achievementDto.kpiId, achievementDto.activityId]
					),
					HttpStatus.BAD_REQUEST
				);
			}

			achievements.push(achievement);
		}


		await this.recordHashService.assertUnchanged(EntityType.ACTIVITY, activityId, recordHash);

		const achive = await this.entityManager.transaction(async (em) => {
			await this.recordHashService.assertUnchanged(EntityType.ACTIVITY, activityId, recordHash, em);
			return await em.save<AchievementEntity>(achievements);
		})
			.catch((err: any) => {
				if (err instanceof RecordChangedException) {
					throw err;
				}
				console.log(err);
				throw new HttpException(
					this.helperService.formatReqMessagesString(
						"kpi.achievementCreationFailed",
						[err]
					),
					HttpStatus.BAD_REQUEST
				);
			});

		await this.helperService.refreshMaterializedViews(this.entityManager);
		return new DataResponseMessageDto(
			HttpStatus.CREATED,
			this.helperService.formatReqMessagesString("kpi.createAchievementSuccess", []),
			achive
		);
	}

	//MARK: Get Parent Achievements
	async getAchievementsOfParentEntity(
		parentId: string,
		parentType: EntityType,
		unlinkingEntityId: string,
		unlinkingEntityType: EntityType
	) {
		let entityLevel;

		switch (unlinkingEntityType) {
			case EntityType.ACTION:
				entityLevel = 0;
				break;
			case EntityType.PROGRAMME:
				entityLevel = 1;
				break;
			case EntityType.PROJECT:
				entityLevel = 2;
				break;

		}

		const query = `
			SELECT achi."kpiId", achi."activityId" FROM (SELECT * FROM public.activity
			WHERE subpath(path, $1, 1) = $2) act
			join achievement achi on achi."activityId" = act."activityId"
			join (SELECT * FROM public.kpi
			where kpi."creatorId" = $3 AND kpi."creatorType" = $4) kp on kp."kpiId" = achi."kpiId"
	`;
		const result = await this.kpiRepo.query(query, [entityLevel, unlinkingEntityId, parentId, parentType]);
		return result;
	}

	//MARK: Get Kpis With Achievements
	async getKpisWithAchieved(entityId: string, entityType: EntityType) {

		const parentIds = []
		let entityLevel;
		switch (entityType) {
			case EntityType.ACTION: {
				const action = await this.findActionById(entityId);

				if (!action) {
					throw new HttpException(
						this.helperService.formatReqMessagesString(
							"kpi.actionNotFound",
							[entityId]
						),
						HttpStatus.BAD_REQUEST
					);
				}

				parentIds.push(action.actionId);
				entityLevel = 0;
				break;
			}
			case EntityType.PROGRAMME: {
				const programme = await this.findProgrammeById(entityId);

				if (!programme) {
					throw new HttpException(
						this.helperService.formatReqMessagesString(
							"kpi.programmeNotFound",
							[entityId]
						),
						HttpStatus.BAD_REQUEST
					);
				}

				parentIds.push(programme.programmeId);
				if (programme.path != null && programme.path != '_') parentIds.push(programme.path);
				entityLevel = 1;
				break;
			}
			case EntityType.PROJECT: {
				const project = await this.findProjectById(entityId);

				if (!project) {
					throw new HttpException(
						this.helperService.formatReqMessagesString(
							"kpi.projectNotFound",
							[entityId]
						),
						HttpStatus.BAD_REQUEST
					);
				}

				parentIds.push(project.projectId);
				if (project.path != null) {
					const parts = project.path.split(".");

					if (parts.length > 0 && parts[0] !== "_") {
						parentIds.push(parts[0]);
					}
					if (parts.length > 1 && parts[1] !== "_") {
						parentIds.push(parts[1]);
					}

				}
				entityLevel = 2;
				break;
			}
		}

		const query = `
			SELECT *
			FROM (
				SELECT "kpiId", ROUND(SUM(achieved), 2) as achieved
				FROM (
					SELECT *
					FROM public.activity
					WHERE subpath(path, $1, 1) = $2
				) AS ac
				JOIN achievement ach ON ac."activityId" = ach."activityId"
				GROUP BY "kpiId"
			) AS achi
			RIGHT JOIN kpi kp ON kp."kpiId" = achi."kpiId"
			WHERE kp."creatorId" = ANY($3)
		`;


		const result = await this.kpiRepo.query(query, [entityLevel, entityId, parentIds]);


		return result;

	}
//MARK: Get Kpis For Entity
	async getKpisForEntity(entityId: string, entityType: EntityType) {
		const entity = await this.getEntityByEntityIdAndType(entityId, entityType);

		if (!entity) {
			throw new HttpException(
				this.helperService.formatReqMessagesString(
					"kpi.entityNotFound",
					[entityId]
				),
				HttpStatus.BAD_REQUEST
			);
		}

		const queryBuilder = this.kpiRepo.createQueryBuilder('kpi');

		// An activity's own KPIs, with or without a parent (TRAN-275)
		if (entityType == EntityType.ACTIVITY) {
			queryBuilder.orWhere('kpi.creatorType = :ownCreatorType AND kpi.creatorId = :ownCreatorId', {
				ownCreatorType: EntityType.ACTIVITY,
				ownCreatorId: entityId
			});
		}

		if (entityType == EntityType.ACTION) {
			queryBuilder.orWhere('kpi.creatorType = :creatorType AND kpi.creatorId = :creatorId', {
				creatorType: EntityType.ACTION,
				creatorId: entityId
			});
		} else {
			const parts = entity.path.split(".");

			if (parts.length > 0 && parts[0] !== "_") {
				queryBuilder.orWhere('kpi.creatorType = :creatorType1 AND kpi.creatorId = :creatorId1', {
					creatorType1: EntityType.ACTION,
					creatorId1: parts[0]
				});
			}
			if (parts.length > 1 && parts[1] !== "_") {
				queryBuilder.orWhere('kpi.creatorType = :creatorType2 AND kpi.creatorId = :creatorId2', {
					creatorType2: EntityType.PROGRAMME,
					creatorId2: parts[1]
				});
			}
			if (parts.length > 2 && parts[2] !== "_") {
				queryBuilder.orWhere('kpi.creatorType = :creatorType3 AND kpi.creatorId = :creatorId3', {
					creatorType3: EntityType.PROJECT,
					creatorId3: parts[2]
				});
			}
			if (entityType == EntityType.PROGRAMME) {
				queryBuilder.orWhere('kpi.creatorType = :creatorType4 AND kpi.creatorId = :creatorId4', {
					creatorType4: EntityType.PROGRAMME,
					creatorId4: entityId
				});
			} else if (entityType == EntityType.PROJECT) {
				queryBuilder.orWhere('kpi.creatorType = :creatorType5 AND kpi.creatorId = :creatorId5', {
					creatorType5: EntityType.PROJECT,
					creatorId5: entityId
				});
			}
		}

		queryBuilder.leftJoinAndMapMany(
			"kpi.achievements",
			AchievementEntity,
			"kpiAchievement",
			"kpiAchievement.kpiId = kpi.kpiId AND kpiAchievement.activityId = :entityId", { entityId }
		);


		return await queryBuilder.getMany();
	}

	//MARK: KPI progress of activities
	// Target met / Underway / No progress / No KPIs for each given activity (TRAN-280), from the
	// KPIs of its action, programme and project (its path) and its own KPIs, with its achieved
	// values. How a parent KPI counts is set by PARENT_KPI_RULE (kpiProgress.util.ts; rule A is live,
	// the client is asked again on 2026-12-10); each parent KPI comes with the total achieved by all
	// its validated activities for rule B (the parent's whole total, whatever the user's sectors).
	// The caller chooses the activities (e.g. validated ones only).
	async getActivityKpiProgress(activityIds: string[]): Promise<ActivityKpiProgress[]> {
		const ids = [...new Set((activityIds ?? []).filter((id) => !!id))];
		if (ids.length === 0) return [];

		const rows = await this.loadActivityKpiRows(ids);
		const kpisByActivity = new Map<string, ActivityKpiValue[]>(ids.map((id) => [id, []]));
		for (const row of rows) {
			kpisByActivity.get(row.activityId)?.push({
				kpiType: row.kpiType,
				expected: Number(row.expected),
				achieved: this.decimal(row.achieved),
				own: row.creatorType === EntityType.ACTIVITY,
				parentTotal: this.decimal(row.parentTotal),
			});
		}
		return ids.map((id) => activityKpiProgress(id, kpisByActivity.get(id)));
	}

	private decimal(value: string | number | null | undefined): number | null {
		return value === null || value === undefined ? null : Number(value);
	}

	// The KPIs of each activity: its own and those of its action, programme and project (its path),
	// with its achieved value for each and, for parent KPIs, the total achieved by all the parent's
	// validated activities. One join per owner (the activity, then each level of its path), so each
	// can use an equality join; a KPI has one creator type, so it is found once per activity. Ordered
	// by activity, then action, programme, project and the activity's own, then KPI id. Shared by the
	// status (TRAN-280) and the Climate action report (TRAN-283), so both use the same set.
	private async loadActivityKpiRows(ids: string[]): Promise<
		{
			activityId: string;
			creatorType: string;
			kpiId: number;
			name: string;
			nameOther: string | null;
			kpiUnit: string;
			kpiType: KpiType | null;
			baseline: string | null;
			expected: string;
			targetDescription: string | null;
			achieved: string | null;
			parentTotal: string | null;
		}[]
	> {
		const columns = `k."kpiId", k."creatorType", k."kpiType", k."expected", k."name", k."nameOther", k."kpiUnit", k."baseline", k."targetDescription"`;
		return this.kpiRepo.query(
			`
			WITH a AS (
				SELECT "activityId",
					split_part(path::text, '.', 1) AS "actionId",
					split_part(path::text, '.', 2) AS "programmeId",
					split_part(path::text, '.', 3) AS "projectId"
				FROM activity
				WHERE "activityId" = ANY($1)
			),
			ak AS (
				SELECT a."activityId", ${columns}, 4 AS "level"
				FROM a JOIN kpi k ON k."creatorType" = $2 AND k."creatorId" = a."activityId"
				UNION ALL
				SELECT a."activityId", ${columns}, 1 AS "level"
				FROM a JOIN kpi k ON k."creatorType" = $3 AND k."creatorId" = a."actionId"
				UNION ALL
				SELECT a."activityId", ${columns}, 2 AS "level"
				FROM a JOIN kpi k ON k."creatorType" = $4 AND k."creatorId" = a."programmeId"
				UNION ALL
				SELECT a."activityId", ${columns}, 3 AS "level"
				FROM a JOIN kpi k ON k."creatorType" = $5 AND k."creatorId" = a."projectId"
			)
			SELECT ak."activityId", ak."creatorType", ak."kpiId", ak."kpiType", ak."expected", ak."name", ak."nameOther",
				ak."kpiUnit", ak."baseline", ak."targetDescription", ach."achieved", total."parentTotal"
			FROM ak
			LEFT JOIN achievement ach ON ach."activityId" = ak."activityId" AND ach."kpiId" = ak."kpiId"
			LEFT JOIN (
				SELECT pa."kpiId", SUM(pa."achieved") AS "parentTotal"
				FROM achievement pa
				JOIN activity pact ON pact."activityId" = pa."activityId" AND pact.validated = true
				WHERE pa."kpiId" IN (SELECT "kpiId" FROM ak WHERE "creatorType" <> $2)
				GROUP BY pa."kpiId"
			) total ON total."kpiId" = ak."kpiId" AND ak."creatorType" <> $2
			ORDER BY ak."activityId", ak."level", ak."kpiId"
			`,
			[ids, EntityType.ACTIVITY, EntityType.ACTION, EntityType.PROGRAMME, EntityType.PROJECT]
		);
	}

	//MARK: KPIs of activities for the Climate action report
	// Each given activity's own KPIs and those of its action, programme and project, with all their
	// fields (TRAN-283). `achieved` is the activity's own value; how a parent KPI's value is shown is
	// decided by the caller from PARENT_KPI_RULE (reportAchieved). An activity with none gets an empty
	// list. The caller chooses the activities (e.g. validated ones only, as the report rows are).
	async getActivityKpisForReport(activityIds: string[]): Promise<Map<string, ActivityReportKpi[]>> {
		const ids = [...new Set((activityIds ?? []).filter((id) => !!id))];
		const result = new Map<string, ActivityReportKpi[]>(ids.map((id) => [id, []]));
		if (ids.length === 0) return result;

		const levels: Record<string, KpiLevel> = {
			[EntityType.ACTIVITY]: "activity",
			[EntityType.ACTION]: "action",
			[EntityType.PROGRAMME]: "programme",
			[EntityType.PROJECT]: "project",
		};
		for (const row of await this.loadActivityKpiRows(ids)) {
			result.get(row.activityId)?.push({
				kpiId: row.kpiId,
				name: row.name,
				nameOther: row.nameOther ?? null,
				unit: row.kpiUnit,
				kpiType: row.kpiType ?? null,
				baseline: this.decimal(row.baseline),
				expected: Number(row.expected),
				targetDescription: row.targetDescription ?? null,
				achieved: this.decimal(row.achieved),
				level: levels[row.creatorType],
				own: row.creatorType === EntityType.ACTIVITY,
				parentTotal: this.decimal(row.parentTotal),
			});
		}
		return result;
	}

	//MARK: KPIs of actions for the Climate action report
	// Each given action's own KPIs with all their fields (TRAN-283). `achieved` is the total of the
	// achieved values of the action's activities listed for it (the ones in the report's sector scope),
	// or null when none of them has one (not the same as 0). An action with none gets an empty list.
	async getActionKpisForReport(
		actions: { actionId: string; activityIds: string[] }[]
	): Promise<Map<string, ReportKpi[]>> {
		const ids = [...new Set((actions ?? []).map((action) => action.actionId).filter((id) => !!id))];
		const result = new Map<string, ReportKpi[]>(ids.map((id) => [id, []]));
		if (ids.length === 0) return result;

		const kpis: {
			creatorId: string;
			kpiId: number;
			name: string;
			nameOther: string | null;
			kpiUnit: string;
			kpiType: KpiType | null;
			baseline: string | null;
			expected: string;
			targetDescription: string | null;
		}[] = await this.kpiRepo.query(
			`
			SELECT k."creatorId", k."kpiId", k."name", k."nameOther", k."kpiUnit", k."kpiType", k."baseline", k."expected",
				k."targetDescription"
			FROM kpi k
			WHERE k."creatorType" = $1 AND k."creatorId" = ANY($2)
			ORDER BY k."creatorId", k."kpiId"
			`,
			[EntityType.ACTION, ids]
		);
		if (kpis.length === 0) return result;

		// Only the achievements of the listed activities are read (not those of other or unvalidated
		// activities), and grouped by KPI, so each KPI looks only at its own values.
		const activityIds = [...new Set(actions.flatMap((action) => action.activityIds ?? []))];
		const byKpi = new Map<number, { activityId: string; achieved: string }[]>();
		if (activityIds.length > 0) {
			const achievements: { kpiId: number; activityId: string; achieved: string }[] = await this.kpiRepo.query(
				`
				SELECT ach."kpiId", ach."activityId", ach."achieved"
				FROM achievement ach
				WHERE ach."kpiId" = ANY($1) AND ach."activityId" = ANY($2) AND ach."achieved" IS NOT NULL
				`,
				[kpis.map((kpi) => kpi.kpiId), activityIds]
			);
			for (const a of achievements) {
				if (!byKpi.has(a.kpiId)) byKpi.set(a.kpiId, []);
				byKpi.get(a.kpiId).push(a);
			}
		}
		const activitiesOf = new Map(actions.map((action) => [action.actionId, new Set(action.activityIds)]));
		for (const kpi of kpis) {
			// an action's KPI counts only the activities listed for that action
			const scope = activitiesOf.get(kpi.creatorId) ?? new Set<string>();
			const values = (byKpi.get(kpi.kpiId) ?? []).filter((a) => scope.has(a.activityId));
			result.get(kpi.creatorId)?.push({
				kpiId: kpi.kpiId,
				name: kpi.name,
				nameOther: kpi.nameOther ?? null,
				unit: kpi.kpiUnit,
				kpiType: kpi.kpiType ?? null,
				baseline: this.decimal(kpi.baseline),
				expected: Number(kpi.expected),
				targetDescription: kpi.targetDescription ?? null,
				achieved:
					values.length === 0
						? null
						: Math.round((values.reduce((sum, a) => sum + Number(a.achieved), 0) + Number.EPSILON) * 100) / 100,
			});
		}
		return result;
	}

	//MARK: Own KPIs of activities
	// The KPIs created on each of the given activities themselves (not those of its action,
	// programme or project), with their fields and the activity's achieved value (TRAN-284, Donor
	// report). An activity with none gets an empty list. Ordered by KPI id. The caller chooses the
	// activities (e.g. validated ones only, as the report rows are): this does not check whether an
	// activity is validated, as getActivityKpiProgress does not.
	async getOwnKpisOfActivities(activityIds: string[]): Promise<Map<string, ActivityOwnKpi[]>> {
		const ids = [...new Set((activityIds ?? []).filter((id) => !!id))];
		const result = new Map<string, ActivityOwnKpi[]>(ids.map((id) => [id, []]));
		if (ids.length === 0) return result;

		const rows: {
			activityId: string;
			kpiId: number;
			name: string;
			nameOther: string | null;
			kpiUnit: string;
			kpiType: KpiType | null;
			baseline: string | null;
			expected: string;
			targetDescription: string | null;
			achieved: string | null;
		}[] = await this.kpiRepo.query(
			`
			SELECT k."creatorId" AS "activityId", k."kpiId", k."name", k."nameOther", k."kpiUnit", k."kpiType", k."baseline",
				k."expected", k."targetDescription", ach."achieved"
			FROM kpi k
			LEFT JOIN achievement ach ON ach."activityId" = k."creatorId" AND ach."kpiId" = k."kpiId"
			WHERE k."creatorType" = $1 AND k."creatorId" = ANY($2)
			ORDER BY k."creatorId", k."kpiId"
			`,
			[EntityType.ACTIVITY, ids]
		);
		const number = (value: string | number | null | undefined) =>
			value === null || value === undefined ? null : Number(value);
		for (const row of rows) {
			result.get(row.activityId)?.push({
				activityId: row.activityId,
				kpiId: row.kpiId,
				name: row.name,
				nameOther: row.nameOther ?? null,
				unit: row.kpiUnit,
				kpiType: row.kpiType ?? null,
				baseline: number(row.baseline),
				expected: Number(row.expected),
				targetDescription: row.targetDescription ?? null,
				achieved: number(row.achieved),
			});
		}
		return result;
	}

	async findActionById(actionId: string) {
		return await this.actionRepo.findOneBy({
			actionId
		})
	}

	async findProgrammeById(programmeId: string) {
		return await this.programmeRepo.findOneBy({
			programmeId
		})
	}

	async findProjectById(projectId: string) {
		return await this.projectRepo.findOneBy({
			projectId
		})
	}

	async findActivityById(activityId: string) {
		return await this.activityRepo.findOneBy({
			activityId
		})
	}

	async findKpiById(kpiId: number) {
		return await this.kpiRepo.findOneBy({
			kpiId
		})
	}

	// MARK: Get Entity By EntityId & Type
	async getEntityByEntityIdAndType(entityId: string, entityType: EntityType): Promise<any> {
		switch (entityType) {
			case EntityType.ACTION:
				return await this.findActionById(entityId);
			case EntityType.PROGRAMME:
				return await this.findProgrammeById(entityId);
			case EntityType.PROJECT:
				return await this.findProjectById(entityId);
			case EntityType.ACTIVITY:
				return await this.findActivityById(entityId);
			default:
				throw new HttpException(
					this.helperService.formatReqMessagesString(
						"kpi.entityNotFound",
						[entityId]
					),
					HttpStatus.BAD_REQUEST
				);;
		}
	}

	// Achieved values an activity holds for KPIs that are not its own and are not owned by
	// an entity on the given path. On a move these are the KPIs it no longer inherits; with
	// the path of an unlinked activity ('_._._') these are all its parents' KPIs.
	async findAchievementsNotInherited(activityId: string, path: string): Promise<AchievementEntity[]> {
		const chain = (path ?? '').split('.').filter((part) => part && part !== '_');
		const query = this.achievementRepo
			.createQueryBuilder('achievement')
			.innerJoin(KpiEntity, 'kpi', 'kpi.kpiId = achievement.kpiId')
			.where('achievement.activityId = :activityId', { activityId })
			.andWhere('NOT (kpi.creatorType = :activityType AND kpi.creatorId = :activityId)', { activityType: EntityType.ACTIVITY });
		if (chain.length > 0) {
			query.andWhere('kpi.creatorId NOT IN (:...chain)', { chain });
		}
		return await query.getMany();
	}

	async findAchievementsByActivityId(activityId: string) {
		return await this.achievementRepo.findBy({activityId})
	}

	async findAchievementsByKpiIds(kpiIds: number[]) {
		if (!kpiIds || kpiIds.length === 0) {
			return [];
		}

		const achievements = await this.achievementRepo
			.createQueryBuilder('achievement')
			.where('achievement.kpiId IN (:...kpiIds)', { kpiIds })
			.getMany();

		return achievements;
	}

}
