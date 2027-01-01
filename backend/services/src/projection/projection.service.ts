import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { instanceToPlain, plainToClass } from "class-transformer";
import { InjectEntityManager, InjectRepository } from '@nestjs/typeorm';
import { EntityManager, QueryFailedError, Repository } from 'typeorm';
import { HelperService } from '../util/helpers.service';
import { User } from '../entities/user.entity';
import { ProjectionEntity } from '../entities/projection.entity';
import { ProjectionDto, ProjectionValidateDto } from '../dtos/projection.dto';
import { ExtendedProjectionType, ProjectionType } from '../enums/projection.enum';
import { GHGRecordState } from '../enums/ghg.state.enum';
import { GHGInventoryManipulate, ValidateEntity } from '../enums/user.enum';
import { RecordChangedException, RecordHashService } from '../util/recordHash.service';

@Injectable()
export class GhgProjectionService {

	constructor(
		private logger: Logger,
		@InjectEntityManager() private entityManager: EntityManager,
		@InjectRepository(ProjectionEntity) private projectionRepo: Repository<ProjectionEntity>,
		private helperService: HelperService,
		private recordHashService: RecordHashService,
	) { };

	//MARK: Create Projection
	async create(projectionDto: ProjectionDto, user: User) {

		if (user.ghgInventoryPermission === GHGInventoryManipulate.CANNOT) {
			throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.ghgPermissionDenied", []), HttpStatus.FORBIDDEN);
		}

		// Projection Type will be validated inside getActualProjection(projection.projectionType, user);

		const projection: ProjectionEntity = this.toProjection(projectionDto);

		let savedProjection: any;
		let recordHash: string;
		const result = await this.getActualProjection(projection.projectionType, user);
		await this.recordHashService.assertUnchanged('projection', projection.projectionType, projectionDto.recordHash);

		if (result) {
			if (result.state === GHGRecordState.FINALIZED) {
				throw new HttpException(
					this.helperService.formatReqMessagesString("ghgInventory.cannotEditProjectionFinalized", []),
					HttpStatus.FORBIDDEN
				);
			}

			projection.id = result?.id;

			savedProjection = await this.entityManager
				.transaction(async (em) => {
					await this.recordHashService.assertUnchanged('projection', projection.projectionType, projectionDto.recordHash, em);
					const updatedData = await em.update<ProjectionEntity>(ProjectionEntity, {
						id: projection.id,
					},
						{
							projectionData: projection.projectionData,
							state: projection.state,
						});
					recordHash = await this.recordHashService.hashOf('projection', projection.projectionType, em);
					return updatedData;
				})
				.catch((err: any) => {
					if (err instanceof RecordChangedException) {
						throw err;
					}
					if (err.code === '23505') {
						// someone else created it in the meantime
						throw this.recordHashService.recordChanged();
					}
					console.log(err);
					if (err instanceof QueryFailedError) {
						throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.projectionUpdateFailed", []), HttpStatus.BAD_REQUEST);
					} else {
						this.logger.error(`Projection updating error ${err}`);
						throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.projectionUpdateFailed", []), HttpStatus.INTERNAL_SERVER_ERROR);
					}
				});

			return { status: HttpStatus.OK, data: Object.assign(savedProjection ?? {}, { recordHash }) };
		}

		savedProjection = await this.entityManager
			.transaction(async (em) => {
				await this.recordHashService.assertUnchanged('projection', projection.projectionType, projectionDto.recordHash, em);
				const savedData = await em.save<ProjectionEntity>(projection);
				recordHash = await this.recordHashService.hashOf('projection', projection.projectionType, em);
				return savedData;
			})
			.catch((err: any) => {
				if (err instanceof RecordChangedException) {
					throw err;
				}
				if (err.code === '23505') {
					// someone else created it in the meantime
					throw this.recordHashService.recordChanged();
				}
				console.log(err);
				if (err instanceof QueryFailedError) {
					throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.projectionSaveFailed", []), HttpStatus.BAD_REQUEST);
				} else {
					this.logger.error(`Emission add error ${err}`);
					throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.projectionSaveFailed", []), HttpStatus.INTERNAL_SERVER_ERROR);
				}
			});

		return { status: HttpStatus.CREATED, data: Object.assign(savedProjection ?? {}, { recordHash }) };
	}

	//MARK: Validate Projection
	async validate(projectionValidateDto: ProjectionValidateDto, user: User) {

		if (user.ghgInventoryPermission === GHGInventoryManipulate.CANNOT) {
			throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.ghgPermissionDenied", []), HttpStatus.FORBIDDEN);
		}

		if (user.validatePermission === ValidateEntity.CANNOT) {
			throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.validatePermissionDenied", []), HttpStatus.FORBIDDEN);
		}

		// Projection Type will be validated inside getActualProjection(projectionValidateDto.projectionType, user);

		const result = await this.getActualProjection(projectionValidateDto.projectionType, user);
		await this.recordHashService.assertUnchanged('projection', projectionValidateDto.projectionType, projectionValidateDto.recordHash);

		if (result) {
			if (result.state === GHGRecordState.FINALIZED && projectionValidateDto.state === GHGRecordState.FINALIZED) {
				throw new HttpException(
					this.helperService.formatReqMessagesString("ghgInventory.projectionAlreadyValidated", []),
					HttpStatus.FORBIDDEN
				);
			}

			if (result.state === GHGRecordState.SAVED && projectionValidateDto.state === GHGRecordState.SAVED) {
				throw new HttpException(
					this.helperService.formatReqMessagesString("ghgInventory.projectionAlreadyUnvalidated", []),
					HttpStatus.FORBIDDEN
				);
			}

			result.state = projectionValidateDto.state;

			let recordHash: string;
			const savedProjection = await this.entityManager
				.transaction(async (em) => {
					await this.recordHashService.assertUnchanged('projection', projectionValidateDto.projectionType, projectionValidateDto.recordHash, em);
					const data = await em.save<ProjectionEntity>(result);
					recordHash = await this.recordHashService.hashOf('projection', projectionValidateDto.projectionType, em);
					return data;
				})
				.catch((err: any) => {
					if (err instanceof RecordChangedException) {
						throw err;
					}
					console.log(err);
					throw new HttpException(
						this.helperService.formatReqMessagesString(
							"projection.projectionVerificationActionFailed",
							[err]
						),
						HttpStatus.BAD_REQUEST
					);
				});

			return { status: HttpStatus.OK, data: Object.assign(savedProjection ?? {}, { recordHash }) };
		} else {
			return { status: HttpStatus.NOT_FOUND, data: projectionValidateDto.projectionType };
		}
	}

	//MARK: Get Actual Projection
	/** The projection with its record hash, as the form reads it. */
	async getProjectionForView(projectionType: string, user: User) {
		this.assertProjectionType(projectionType);
		// read first: a change made while the record loads then shows up as a conflict, not as a pass
		const recordHash = await this.recordHashService.hashOf('projection', projectionType);
		const projection = await this.getActualProjection(projectionType, user);
		return projection && Object.assign(projection, { recordHash });
	}

	private assertProjectionType(projectionType: string) {
		if (!Object.values(ProjectionType).includes(projectionType as ProjectionType)) {
			throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.invalidProjectionType", []), HttpStatus.BAD_REQUEST);
		}
	}

	async getActualProjection(projectionType: string, user: User) {

		this.assertProjectionType(projectionType);

		return await this.projectionRepo.findOne({
			where: {
				projectionType: projectionType
			},
		});
	}

	//MARK: Get Calculated Projection
	async getCalculatedProjection(projectionType: string, user: User) {

		if (!Object.values(ExtendedProjectionType).includes(projectionType as ExtendedProjectionType)) {
			throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.invalidBaselineProjectionType", []), HttpStatus.BAD_REQUEST);
		}

		if (Object.values(ProjectionType).includes(projectionType as ProjectionType)) {
			throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.invalidBaselineProjectionType", []), HttpStatus.BAD_REQUEST);
		}

		return await this.projectionRepo.findOne({
			where: {
				projectionType: projectionType
			},
		});
	}

	private toProjection(projectionDto: ProjectionDto): ProjectionEntity {
		const data = instanceToPlain(projectionDto);
		data.state = GHGRecordState.SAVED;
		delete data.recordHash;
		return plainToClass(ProjectionEntity, data);
	}
}