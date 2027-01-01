import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { InjectEntityManager, InjectRepository } from "@nestjs/typeorm";
import { plainToClass } from "class-transformer";
import { applyOtherText } from "../util/otherSpecify";
import { ActivityService } from "../activity/activity.service";
import { DataListResponseDto } from "../dtos/data.list.response";
import { DataResponseMessageDto } from "../dtos/data.response.message";
import { QueryDto } from "../dtos/query.dto";
import { SupportDto } from "../dtos/support.dto";
import { SupportUpdateDto } from "../dtos/supportUpdate.dto";
import { ValidateDto } from "../dtos/validate.dto";
import { LogEntity } from "../entities/log.entity";
import { SupportEntity } from "../entities/support.entity";
import { User } from "../entities/user.entity";
import { CounterType } from "../enums/counter.type.enum";
import { EntityType, LogEventType } from "../enums/shared.enum";
import { CounterService } from "../util/counter.service";
import { HelperService } from "../util/helpers.service";
import { EntityManager, Repository } from "typeorm";
import { ProjectEntity } from "../entities/project.entity";
import { ActivityEntity } from "../entities/activity.entity";
import { DeleteDto } from "../dtos/delete.dto";
import { Role } from "../casl/role.enum";
import { LinkUnlinkService } from "../util/linkUnlink.service";
import { ActionEntity } from "src/entities/action.entity";
import { ProgrammeEntity } from "src/entities/programme.entity";
import { FileUploadService } from "../util/fileUpload.service";
import { DocumentDto } from "../dtos/document.dto";
import { DocumentEntityDto } from "../dtos/document.entity.dto";
import { FinanceNature, SupportDirection } from "../enums/support.enum";
import { calculateSupportFinance, InvalidBudgetYearsError } from "./support.finance";
import { RecordChangedException, RecordHashService } from "../util/recordHash.service";

@Injectable()
export class SupportService {
	constructor(
		private recordHashService: RecordHashService,
		@InjectEntityManager() private entityManager: EntityManager,
		@InjectRepository(SupportEntity) private supportRepo: Repository<SupportEntity>,
		private counterService: CounterService,
		private helperService: HelperService,
		private activityService: ActivityService,
		private linkUnlinkService: LinkUnlinkService,
		private fileUploadService: FileUploadService
	) { }

	//MARK: Finance fields
	/**
	 * Copies the finance fields of a create/update request onto the entity. A record is one stage
	 * of one money flow, so the fields of the other stage or of the other kind of finance are
	 * cleared, and the amounts (including the domestic currency ones) are calculated here, not trusted.
	 */
	private applyFinance(support: SupportEntity, dto: SupportDto, activity: ActivityEntity) {
		let finance;
		try {
			finance = calculateSupportFinance(dto, { startYear: activity.startYear, endYear: activity.endYear });
		} catch (error) {
			if (error instanceof InvalidBudgetYearsError) {
				throw new HttpException(
					this.helperService.formatReqMessagesString("support.invalidBudgetYears", [error.message]),
					HttpStatus.BAD_REQUEST
				);
			}
			throw error;
		}

		const international = dto.financeNature === FinanceNature.INTERNATIONAL;
		const received = dto.direction === SupportDirection.RECEIVED;

		support.direction = dto.direction;
		support.financeNature = dto.financeNature;
		support.internationalSupportChannel = international ? dto.internationalSupportChannel : null;
		support.internationalFinancialInstrument = international ? dto.internationalFinancialInstrument : null;
		support.internationalSource = international ? (dto.internationalSource ?? null) : null;
		support.nationalFinancialInstrument = international ? null : dto.nationalFinancialInstrument;
		support.financingStatus = received ? dto.financingStatus : null;
		support.pipelineStatus = received ? null : dto.pipelineStatus;
		support.pipelineStatusOther = dto.pipelineStatusOther ?? null;
		applyOtherText(support, "pipelineStatus", "pipelineStatusOther");
		support.exchangeRate = dto.exchangeRate;
		support.comments = dto.comments?.trim() ? dto.comments.trim() : null;
		Object.assign(support, finance);
	}

	//MARK: Documents
	private async uploadDocuments(documents: DocumentDto[]) {
		const uploaded: DocumentEntityDto[] = [];
		for (const documentItem of documents) {
			const url = await this.fileUploadService.uploadDocument(documentItem.data, documentItem.title, EntityType.SUPPORT);
			const docEntity = new DocumentEntityDto();
			docEntity.title = documentItem.title;
			docEntity.url = url;
			docEntity.createdTime = new Date().getTime();
			uploaded.push(docEntity);
		}
		return uploaded;
	}

	private async updateDocumentList(current: any[], added?: DocumentDto[], removed?: string[]) {
		let documents: any[] = current ? [...current] : [];
		if (removed?.length) {
			documents = documents.filter((item) => !removed.includes(item.url));
		}
		if (added?.length) {
			documents = [...documents, ...(await this.uploadDocuments(added))];
		}
		return documents.length > 0 ? documents : null;
	}

	//MARK: Create Support
	async createSupport(supportDto: SupportDto, user: User) {
		const support: SupportEntity = plainToClass(SupportEntity, supportDto);

		const eventLog = [];

		support.supportId = 'S' + await this.counterService.incrementCount(CounterType.SUPPORT, 5);

		const activity = await this.activityService.findActivityById(supportDto.activityId);
		if (!activity) {
			throw new HttpException(
				this.helperService.formatReqMessagesString(
					"support.activityNotFound",
					[supportDto.activityId]
				),
				HttpStatus.BAD_REQUEST
			);
		}

		if (!this.helperService.doesUserHaveSectorPermission(user, activity.sector)) {
			throw new HttpException(
				this.helperService.formatReqMessagesString(
					"support.cannotLinkToNotRelatedActivity",
					[supportDto.activityId]
				),
				HttpStatus.FORBIDDEN
			);
		}

		const activitySupports = await this.findSupportsByActivityId(activity.activityId);

		let parentProject: ProjectEntity;
		if (activity.parentType == EntityType.PROJECT) {
			parentProject = await this.activityService.isProjectValid(activity.parentId, user);
		}

		let parentProgramme: ProgrammeEntity;
		if (activity.parentType == EntityType.PROGRAMME) {
			parentProgramme = await this.activityService.isProgrammeValid(activity.parentId, user);
		}

		let parentAction: ActionEntity;
		if (activity.parentType == EntityType.ACTION) {
			parentAction = await this.activityService.isActionValid(activity.parentId, user);
		}

		this.applyFinance(support, supportDto, activity);
		support.documents = supportDto.documents?.length
			? await this.uploadDocuments(supportDto.documents)
			: null;
		support.sector = activity.sector;
		// support.type = activity.type;

		support.activity = activity;
		this.addEventLogEntry(eventLog, LogEventType.SUPPORT_CREATED, EntityType.SUPPORT, support.supportId, user.id, supportDto);
		this.addEventLogEntry(eventLog, LogEventType.SUPPORT_LINKED, EntityType.ACTIVITY, activity.activityId, user.id, support.supportId);
		this.addEventLogEntry(eventLog, LogEventType.LINKED_TO_ACTIVITY, EntityType.SUPPORT, support.supportId, user.id, activity.activityId);

		const sup = await this.entityManager
			.transaction(async (em) => {
				const savedSupport = await em.save<SupportEntity>(support);
				if (savedSupport) {
					let unvalidateActionTree = false;
					let unvalidateProgrammeTree = false;
					let unvalidateProjectTree = false;

					if (activity.validated) {
						activity.validated = false;
						this.addEventLogEntry(
							eventLog, 
							LogEventType.ACTIVITY_UNVERIFIED_DUE_ATTACHMENT_CHANGE, 
							EntityType.ACTIVITY, 
							activity.activityId, 
							0, 
							support.supportId
						);
						await em.update<ActivityEntity>(ActivityEntity, activity.activityId, { validated: false });

						if (activitySupports && activitySupports.length > 0) {
							const supportsList = []
							for (const support of activitySupports) {
								if (support.validated) {
									support.validated = false;
									supportsList.push(support);
								}
							}
							em.save<SupportEntity>(supportsList);
						}

						if (parentProject && parentProject.validated) {
							parentProject.validated = false;
							this.addEventLogEntry(
								eventLog, 
								LogEventType.PROJECT_UNVERIFIED_DUE_LINKED_ENTITY_UPDATE, 
								EntityType.PROJECT, 
								parentProject.projectId, 
								0, 
								activity.activityId
							);
							unvalidateProjectTree = true;
							await em.update<ProjectEntity>(ProjectEntity, parentProject.projectId, { validated: false });
						} else if (parentProgramme && parentProgramme.validated) {
							parentProgramme.validated = false;
							this.addEventLogEntry(
								eventLog, 
								LogEventType.PROGRAMME_UNVERIFIED_DUE_LINKED_ENTITY_UPDATE, 
								EntityType.PROGRAMME, 
								parentProgramme.programmeId, 
								0, 
								activity.activityId
							);
							unvalidateProgrammeTree = true;
							await em.update<ProgrammeEntity>(ProgrammeEntity, parentProgramme.programmeId, { validated: false });
						} else if (parentAction && parentAction.validated) {
							parentAction.validated = false;
							this.addEventLogEntry(
								eventLog, 
								LogEventType.ACTION_UNVERIFIED_DUE_LINKED_ENTITY_UPDATE, 
								EntityType.ACTION, 
								parentAction.actionId, 
								0, 
								activity.activityId
							);
							unvalidateActionTree = true;
							await em.update<ActionEntity>(ActionEntity, parentAction.actionId, { validated: false });
						}
					}

					await em.save<LogEntity>(eventLog);

					if (unvalidateProjectTree) {
						await this.linkUnlinkService.updateAllValidatedChildrenAndParentStatusByProject(parentProject, em, true, [activity.activityId]);
					} else if (unvalidateProgrammeTree) {
						await this.linkUnlinkService.updateAllValidatedChildrenAndParentStatusByProgrammeId(parentProgramme, em, false);
					} else if (unvalidateActionTree) {
						await this.linkUnlinkService.updateAllValidatedChildrenStatusByActionId(parentAction.actionId, em);
					} else {
						await this.linkUnlinkService.updateAllValidatedChildrenAndParentStatusByActivityId(activity.activityId, em, [support.supportId]);
					}

				}
				return savedSupport;
			})
			.catch((err: any) => {
				console.log(err);
				throw new HttpException(
					this.helperService.formatReqMessagesString(
						"support.supportCreationFailed",
						[err]
					),
					HttpStatus.BAD_REQUEST
				);
			});

		await this.helperService.refreshMaterializedViews(this.entityManager);
		return new DataResponseMessageDto(
			HttpStatus.CREATED,
			this.helperService.formatReqMessagesString("support.createSupportSuccess", []),
			sup
		);

	}

	//MARK: Support Query
	async query(query: QueryDto, abilityCondition: string): Promise<any> {
		const where = this.helperService.generateWhereSQL(
			query,
			this.helperService.parseMongoQueryToSQLWithTable('"support"', abilityCondition),
			'"support"',
			this.supportRepo.metadata
		);
		const orderBy = this.helperService.generateOrderBy(
			query?.sort,
			'"support"',
			"supportId",
			this.supportRepo.metadata
		);

		const queryBuilder = this.supportRepo
			.createQueryBuilder("support")
			.where(where.sql, where.parameters)
			.leftJoinAndSelect("support.activity", "activity")
			.orderBy(orderBy.column, orderBy.order);

		if (query.size && query.page) {
			queryBuilder.offset(query.size * query.page - query.size)
				.limit(query.size);
		}

		const resp = await queryBuilder.getManyAndCount();

		return new DataListResponseDto(
			resp.length > 0 ? resp[0] : undefined,
			resp.length > 1 ? resp[1] : undefined
		);
	}

	//MARK: Get Support View Data
	/** One support with its record hash, under the same permission condition as the list. */
	async getSupportViewData(supportId: string, abilityCondition: string) {
		// read first: a change made while the record loads then shows up as a conflict, not as a pass
		const recordHash = await this.recordHashService.hashOf(EntityType.SUPPORT, supportId);
		const supports = await this.query(
			{ filterAnd: [{ key: "supportId", operation: "=", value: supportId }] } as QueryDto,
			abilityCondition
		);

		const support = supports.data[0];
		if (!support) {
			throw new HttpException(
				this.helperService.formatReqMessagesString("support.supportNotFound", [supportId]),
				HttpStatus.NOT_FOUND
			);
		}

		return Object.assign(support, { recordHash });
	}

	//MARK: Find Support by Id with supports
	async findSupportByIdWithActivity(supportId: string) {
		return await this.supportRepo.createQueryBuilder('support')
			.leftJoinAndSelect('support.activity', 'activity')
			.where('support.supportId = :supportId', { supportId })
			.getOne();
	}

	//MARK: Find Supports by Activity Id
	async findSupportsByActivityId(activity: string) {
		return await this.supportRepo.createQueryBuilder('support')
			.where('support.activityId = :activity', { activity })
			.getMany();
	}

	//MARK: Update Support
	async updateSupport(supportUpdateDto: SupportUpdateDto, user: User) {
		const currentSupport = await this.findSupportByIdWithActivity(supportUpdateDto.supportId);
		if (!currentSupport) {
			throw new HttpException(
				this.helperService.formatReqMessagesString(
					"support.supportNotFound",
					[supportUpdateDto.supportId]
				),
				HttpStatus.BAD_REQUEST
			);
		}
		const eventLog = [];

		if (!this.helperService.doesUserHaveSectorPermission(user, currentSupport.sector)) {
			throw new HttpException(
				this.helperService.formatReqMessagesString(
					"support.cannotUpdateNotRelatedSupport",
					[currentSupport.supportId]
				),
				HttpStatus.FORBIDDEN
			);
		}

		await this.recordHashService.assertUnchanged(EntityType.SUPPORT, supportUpdateDto.supportId, supportUpdateDto.recordHash);

		this.addEventLogEntry(eventLog, LogEventType.SUPPORT_UPDATED, EntityType.SUPPORT, supportUpdateDto.supportId, user.id, supportUpdateDto);

		const activityList: ActivityEntity[] = [];
		const projectList: ProjectEntity[] = [];
		const programmeList: ProgrammeEntity[] = [];
		const actionList: ActionEntity[] = [];

		const updatedActionIds = [];
		const updatedProgrammeIds = [];
		const updatedProjectIds = [];
		const updatedActivityIds = [];

		if (currentSupport.activity.validated) {
			const currentActivity = currentSupport.activity;
			currentActivity.validated = false;
			this.addEventLogEntry(
				eventLog, 
				LogEventType.ACTIVITY_UNVERIFIED_DUE_ATTACHMENT_CHANGE, 
				EntityType.ACTIVITY, 
				currentActivity.activityId, 
				0, 
				currentSupport.supportId
			);
			activityList.push(currentActivity);
			updatedActivityIds.push(currentActivity.activityId);

			if (currentActivity.parentType == EntityType.PROJECT) {
				const currentParentProject = await this.activityService.isProjectValid(currentSupport.activity.parentId, user);
				if (currentParentProject.validated) {
					currentParentProject.validated = false;
					this.addEventLogEntry(
						eventLog, 
						LogEventType.PROJECT_UNVERIFIED_DUE_LINKED_ENTITY_UPDATE, 
						EntityType.PROJECT, 
						currentParentProject.projectId, 
						0, 
						currentSupport.supportId
					);
					projectList.push(currentParentProject);
					updatedProjectIds.push(currentParentProject.projectId);
				}
			} else if (currentActivity.parentType == EntityType.PROGRAMME) {
				const currentParentProgramme = await this.activityService.isProgrammeValid(currentSupport.activity.parentId, user);
				if (currentParentProgramme.validated) {
					currentParentProgramme.validated = false;
					this.addEventLogEntry(
						eventLog, 
						LogEventType.PROGRAMME_UNVERIFIED_DUE_LINKED_ENTITY_UPDATE, 
						EntityType.PROGRAMME, 
						currentParentProgramme.programmeId, 
						0, 
						currentSupport.supportId
					);
					programmeList.push(currentParentProgramme);
					updatedProgrammeIds.push(currentParentProgramme.programmeId);
				}
			} else if (currentActivity.parentType == EntityType.ACTION) {
				const currentParentAction = await this.activityService.isActionValid(currentSupport.activity.parentId, user);
				if (currentParentAction.validated) {
					currentParentAction.validated = false;
					this.addEventLogEntry(
						eventLog, 
						LogEventType.ACTION_UNVERIFIED_DUE_LINKED_ENTITY_UPDATE, 
						EntityType.ACTION, 
						currentParentAction.actionId, 
						0, 
						currentSupport.supportId
					);
					actionList.push(currentParentAction);
					updatedActionIds.push(currentParentAction.actionId);
				}
			}

		}

		if (supportUpdateDto.activityId != currentSupport.activity.activityId) {

			const activity = await this.activityService.findActivityById(supportUpdateDto.activityId);
			if (!activity) {
				throw new HttpException(
					this.helperService.formatReqMessagesString(
						"support.activityNotFound",
						[supportUpdateDto.activityId]
					),
					HttpStatus.BAD_REQUEST
				);
			}
	
			if (!this.helperService.doesUserHaveSectorPermission(user, activity.sector)) {
				throw new HttpException(
					this.helperService.formatReqMessagesString(
						"support.cannotLinkToNotRelatedActivity",
						[supportUpdateDto.activityId]
					),
					HttpStatus.FORBIDDEN
				);
			}

			this.addEventLogEntry(eventLog, LogEventType.UNLINKED_FROM_ACTIVITY, EntityType.SUPPORT, currentSupport.supportId, user.id, currentSupport.activity.activityId);
			this.addEventLogEntry(eventLog, LogEventType.SUPPORT_LINKED, EntityType.ACTIVITY, activity.activityId, user.id, supportUpdateDto.supportId);
			this.addEventLogEntry(eventLog, LogEventType.LINKED_TO_ACTIVITY, EntityType.SUPPORT, supportUpdateDto.supportId, user.id, activity.activityId);

			currentSupport.activity = activity;
			currentSupport.sector = activity.sector;
			// currentSupport.type = activity.type;

			if (activity.validated) {
				activity.validated = false;
				this.addEventLogEntry(
					eventLog, 
					LogEventType.ACTIVITY_UNVERIFIED_DUE_ATTACHMENT_CHANGE, 
					EntityType.ACTIVITY, 
					activity.activityId, 
					0, 
					currentSupport.supportId
				);
				activityList.push(activity);
				updatedActivityIds.push(activity.activityId);

				if (activity.parentType == EntityType.PROJECT) {
					const newParentProject = await this.activityService.isProjectValid(activity.parentId, user);
					if (newParentProject.validated) {
						newParentProject.validated = false;
						this.addEventLogEntry(
							eventLog, 
							LogEventType.PROJECT_UNVERIFIED_DUE_LINKED_ENTITY_UPDATE, 
							EntityType.PROJECT, 
							newParentProject.projectId, 
							0, 
							activity.activityId
						);
						projectList.push(newParentProject);
						updatedProjectIds.push(newParentProject.projectId);
					}
				} else if (activity.parentType == EntityType.PROGRAMME) {
					const newParentProgramme = await this.activityService.isProgrammeValid(activity.parentId, user);
					if (newParentProgramme.validated) {
						newParentProgramme.validated = false;
						this.addEventLogEntry(
							eventLog, 
							LogEventType.PROGRAMME_UNVERIFIED_DUE_LINKED_ENTITY_UPDATE, 
							EntityType.PROGRAMME, 
							newParentProgramme.programmeId, 
							0, 
							activity.activityId
						);
						programmeList.push(newParentProgramme);
						updatedProgrammeIds.push(newParentProgramme.programmeId);
					}
				} else if (activity.parentType == EntityType.ACTION) {
					const newParentAction = await this.activityService.isActionValid(activity.parentId, user);
					if (newParentAction.validated) {
						newParentAction.validated = false;
						this.addEventLogEntry(
							eventLog, 
							LogEventType.ACTION_UNVERIFIED_DUE_LINKED_ENTITY_UPDATE, 
							EntityType.ACTION, 
							newParentAction.actionId, 
							0, 
							activity.activityId
						);
						actionList.push(newParentAction);
						updatedActionIds.push(newParentAction.actionId);
					}
				}
			}
	
			
		}

		this.applyFinance(currentSupport, supportUpdateDto, currentSupport.activity);
		currentSupport.documents = await this.updateDocumentList(
			currentSupport.documents,
			supportUpdateDto.newDocuments,
			supportUpdateDto.removedDocuments
		);
		currentSupport.validated = false;

		let recordHash: string;
		const sup = await this.entityManager
			.transaction(async (em) => {
				await this.recordHashService.assertUnchanged(EntityType.SUPPORT, supportUpdateDto.supportId, supportUpdateDto.recordHash, em);
				const savedSupport = await em.save<SupportEntity>(currentSupport);
				if (savedSupport) {
					if (activityList && activityList.length > 0) {
						await em.save<ActivityEntity>(activityList)
					}

					await em.save<LogEntity>(eventLog);

					if (projectList && projectList.length > 0) {
						await em.save<ProjectEntity>(projectList)
						for (const project of projectList) {
							await this.linkUnlinkService.updateAllValidatedChildrenAndParentStatusByProject(project, em, true, updatedActivityIds);
						}
					} else if (programmeList && programmeList.length > 0) { 
						await em.save<ProgrammeEntity>(programmeList)
						for (const programme of programmeList) {
							await this.linkUnlinkService.updateAllValidatedChildrenAndParentStatusByProgrammeId(programme, em, false);
						}
					} else if (actionList && actionList.length > 0) { 
						await em.save<ActionEntity>(actionList)
						for (const action of actionList) {
							await this.linkUnlinkService.updateAllValidatedChildrenStatusByActionId(action.actionId, em);
						}
				    } else {
						for (const activity of activityList) {
							await this.linkUnlinkService.updateAllValidatedChildrenAndParentStatusByActivityId(activity.activityId, em, [currentSupport.supportId]);
						}
					}
	
				}
				if (savedSupport) {
					recordHash = await this.recordHashService.hashOf(EntityType.SUPPORT, supportUpdateDto.supportId, em);
				}
				return savedSupport;
			})
			.catch((err: any) => {
				if (err instanceof RecordChangedException) {
					throw err;
				}
				console.log(err);
				throw new HttpException(
					this.helperService.formatReqMessagesString(
						"support.supportUpdateFailed",
						[err]
					),
					HttpStatus.BAD_REQUEST
				);
			});

		await this.helperService.refreshMaterializedViews(this.entityManager);
		return new DataResponseMessageDto(
			HttpStatus.OK,
			this.helperService.formatReqMessagesString("support.updateSupportSuccess", []),
			Object.assign(sup ?? {}, { recordHash })
		);
	}

	//MARK: Delete Support
	async deleteSupport(deleteDto: DeleteDto, user: User) {

		if (user.role !== Role.Admin && user.role !== Role.Root) {
			throw new HttpException(
				this.helperService.formatReqMessagesString(
					"user.userUnAUth",
					[]
				),
				HttpStatus.FORBIDDEN
			);
		}

		const support = await this.findSupportByIdWithActivity(deleteDto.entityId);
		if (!support) {
			throw new HttpException(
				this.helperService.formatReqMessagesString(
					"support.supportNotFound",
					[deleteDto.entityId]
				),
				HttpStatus.BAD_REQUEST
			);
		}

		if (!this.helperService.doesUserHaveSectorPermission(user, support.sector)) {
			throw new HttpException(
				this.helperService.formatReqMessagesString(
					"support.permissionDeniedForSector",
					[support.supportId]
				),
				HttpStatus.FORBIDDEN
			);
		}
		
		const eventLog = [];
		const activity = support.activity;

		const sup = await this.entityManager
		.transaction(async (em) => {
			const result = await em.delete<SupportEntity>(SupportEntity, support.supportId);
			if (result.affected > 0) {
				if (activity.validated) {
					activity.validated = false;
					this.addEventLogEntry(
						eventLog, 
						LogEventType.ACTIVITY_UNVERIFIED_DUE_ATTACHMENT_DELETE, 
						EntityType.ACTIVITY, 
						activity.activityId, 
						0, 
						support.supportId
					);
					await em.save<ActivityEntity>(activity);

					if (activity.parentType == EntityType.PROJECT) {
						const parentProject = await this.activityService.isProjectValid(activity.parentId, user);
						if (parentProject.validated) {
							parentProject.validated = false;
							this.addEventLogEntry(
								eventLog, 
								LogEventType.PROJECT_UNVERIFIED_DUE_LINKED_ENTITY_UPDATE, 
								EntityType.PROJECT, 
								parentProject.projectId, 
								0, 
								activity.activityId
							);
							await em.save<ProjectEntity>(parentProject);

							await this.linkUnlinkService.updateAllValidatedChildrenAndParentStatusByProject(parentProject, em, true, [activity.activityId]);
						} else {
							await this.linkUnlinkService.updateAllValidatedChildrenAndParentStatusByActivityId(activity.activityId, em, [support.supportId]);
						}
						
					} else {
						await this.linkUnlinkService.updateAllValidatedChildrenAndParentStatusByActivityId(activity.activityId, em, [support.supportId]);
					}
				}
				// Save event logs
				await em.save<LogEntity>(eventLog);
			}
			return result;
		})
		.catch((err: any) => {
			console.error(err);
			throw new HttpException(
				this.helperService.formatReqMessagesString(
					"support.supportDeleteFailed",
					[err]
				),
				HttpStatus.BAD_REQUEST
			);
		});

		await this.helperService.refreshMaterializedViews(this.entityManager);
		return new DataResponseMessageDto(
			HttpStatus.OK,
			this.helperService.formatReqMessagesString("support.deleteSupportSuccess", []),
			null
		);

	}

	//MARK: Validate Support
	async validateSupport(validateDto: ValidateDto, user: User) {

		this.helperService.doesUserHaveValidatePermission(user);

		const support = await this.findSupportByIdWithActivity(validateDto.entityId);
		if (!support) {
			throw new HttpException(
				this.helperService.formatReqMessagesString(
					"support.supportNotFound",
					[validateDto.entityId]
				),
				HttpStatus.BAD_REQUEST
			);
		}

		if (!this.helperService.doesUserHaveSectorPermission(user, support.sector)) {
			throw new HttpException(
				this.helperService.formatReqMessagesString(
					"support.permissionDeniedForSector",
					[support.supportId]
				),
				HttpStatus.FORBIDDEN
			);
		}

		await this.recordHashService.assertUnchanged(EntityType.SUPPORT, validateDto.entityId, validateDto.recordHash);

		if (validateDto.validateStatus && support.activity && !support.activity.validated) {
			throw new HttpException(
				this.helperService.formatReqMessagesString(
					"support.parentNotValidated",
					[support.activity?.activityId]
				),
				HttpStatus.FORBIDDEN
			);
		}

		support.validated = validateDto.validateStatus;
		const eventLog = this.buildLogEntity(
			(validateDto.validateStatus) ? LogEventType.SUPPORT_VERIFIED : LogEventType.SUPPORT_UNVERIFIED,
			EntityType.SUPPORT, 
			support.supportId, 
			user.id, 
			validateDto
		)

		let recordHash: string;
		const sup = await this.entityManager
			.transaction(async (em) => {
				await this.recordHashService.assertUnchanged(EntityType.SUPPORT, validateDto.entityId, validateDto.recordHash, em);
				const savedSupport = await em.save<SupportEntity>(support);
				if (savedSupport) {
					// Save event logs
					await em.save<LogEntity>(eventLog);
				}
				if (savedSupport) {
					recordHash = await this.recordHashService.hashOf(EntityType.SUPPORT, validateDto.entityId, em);
				}
				return savedSupport;
			})
			.catch((err: any) => {
				if (err instanceof RecordChangedException) {
					throw err;
				}
				console.log(err);
				throw new HttpException(
					this.helperService.formatReqMessagesString(
						"support.supportVerificationFailed",
						[err]
					),
					HttpStatus.BAD_REQUEST
				);
			});

		await this.helperService.refreshMaterializedViews(this.entityManager);
		return new DataResponseMessageDto(
			HttpStatus.OK,
			this.helperService.formatReqMessagesString((validateDto.validateStatus) ? "support.verifySupportSuccess" : "support.unverifySupportSuccess" , []),
			Object.assign(sup ?? {}, { recordHash })
		);

	}



	private addEventLogEntry = (
		eventLog: any[],
		eventType: LogEventType,
		recordType: EntityType,
		recordId: any,
		userId: number,
		data: any) => {
		eventLog.push(
			this.buildLogEntity(
				eventType,
				recordType,
				recordId,
				userId,
				data));
		return eventLog;
	}

	private buildLogEntity = (
		eventType: LogEventType,
		recordType: EntityType,
		recordId: any,
		userId: number,
		data: any) => {
		const log = new LogEntity();
		log.eventType = eventType;
		log.recordType = recordType;
		log.recordId = recordId;
		log.userId = userId;
		log.logData = data;
		return log;
	}
}