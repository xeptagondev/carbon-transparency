import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { instanceToPlain, plainToClass } from "class-transformer";
import { InjectEntityManager, InjectRepository } from '@nestjs/typeorm';
import { EntityManager, QueryFailedError, Repository } from 'typeorm';
import { EmissionEntity } from '../entities/emission.entity';
import { HelperService } from '../util/helpers.service';
import { EmissionDto, EmissionValidateDto } from '../dtos/emission.dto';
import { User } from '../entities/user.entity';
import { GHGRecordState } from '../enums/ghg.state.enum';
import { GHGInventoryManipulate, ValidateEntity } from '../enums/user.enum';
import { RecordChangedException, RecordHashService } from '../util/recordHash.service';

@Injectable()
export class GhgEmissionsService {

	constructor(
		private logger: Logger,
		@InjectEntityManager() private entityManager: EntityManager,
		@InjectRepository(EmissionEntity) private emissionRepo: Repository<EmissionEntity>,
		private helperService: HelperService,
		private recordHashService: RecordHashService,
	) { };

	//MARK: Create Emission
	async create(emissionDto: EmissionDto, user: User) {

		if (user.ghgInventoryPermission === GHGInventoryManipulate.CANNOT) {
			throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.ghgPermissionDenied", []), HttpStatus.FORBIDDEN);
		}

		// Year Validation will be handled inside the getEmissionByYear(emission.year, user)

		const emission: EmissionEntity = this.toEmission(emissionDto);
		this.verifyEmissionValues(emission);

		let savedEmission: any;
		let recordHash: string;
		const result = await this.getEmissionByYear(emission.year, user);
		await this.recordHashService.assertUnchanged('emission', emission.year, emissionDto.recordHash);

		if (result && result.length > 0) {
			if (result[0].state === GHGRecordState.FINALIZED) {
				throw new HttpException(
					this.helperService.formatReqMessagesString("ghgInventory.cannotEditEmissionFinalized", []),
					HttpStatus.FORBIDDEN
				);
			}

			emission.id = result[0]?.id;

			savedEmission = await this.entityManager
				.transaction(async (em) => {
					await this.recordHashService.assertUnchanged('emission', emission.year, emissionDto.recordHash, em);
					const updatedData = await em.update<EmissionEntity>(EmissionEntity, {
						id: emission.id,
					},
						{
							energyEmissions: emission.energyEmissions,
							industrialProcessesProductUse: emission.industrialProcessesProductUse,
							agricultureForestryOtherLandUse: emission.agricultureForestryOtherLandUse,
							waste: emission.waste,
							other: emission.other,
							state: emission.state,
						});
					recordHash = await this.recordHashService.hashOf('emission', emission.year, em);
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
						throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.emissionUpdateFailed", []), HttpStatus.BAD_REQUEST);
					} 
					this.logger.error(`Emission updating error ${err}`);
					throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.emissionSaveFailed", []), HttpStatus.INTERNAL_SERVER_ERROR);
				});

			return { status: HttpStatus.OK, data: Object.assign(savedEmission ?? {}, { recordHash }) };
		}

		savedEmission = await this.entityManager
			.transaction(async (em) => {
				await this.recordHashService.assertUnchanged('emission', emission.year, emissionDto.recordHash, em);
				const savedData = await em.save<EmissionEntity>(emission);
				recordHash = await this.recordHashService.hashOf('emission', emission.year, em);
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
					throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.emissionSaveFailed", []), HttpStatus.BAD_REQUEST);
				} else {
					this.logger.error(`Emission add error ${err}`);
					throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.emissionSaveFailed", []), HttpStatus.INTERNAL_SERVER_ERROR);
				}
			});

		return { status: HttpStatus.CREATED, data: Object.assign(savedEmission ?? {}, { recordHash }) };
	}

	//MARK: Validate Emission
	async validate(emissionValidateDto: EmissionValidateDto, user: User) {

		if (user.ghgInventoryPermission === GHGInventoryManipulate.CANNOT) {
			throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.ghgPermissionDenied", []), HttpStatus.FORBIDDEN);
		}

		if (user.validatePermission === ValidateEntity.CANNOT) {
			throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.validatePermissionDenied", []), HttpStatus.FORBIDDEN);
		}

		if (!this.helperService.isValidYear(emissionValidateDto.year)) {
			throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.invalidEmissionYear", []), HttpStatus.BAD_REQUEST);
		}

		const result = await this.getEmissionByYear(emissionValidateDto.year, user);
		await this.recordHashService.assertUnchanged('emission', emissionValidateDto.year, emissionValidateDto.recordHash);

		if (result && result.length > 0) {
			if (result[0].state === GHGRecordState.FINALIZED && emissionValidateDto.state === GHGRecordState.FINALIZED) {
				throw new HttpException(
					this.helperService.formatReqMessagesString("ghgInventory.emissionAlreadyValidated", []),
					HttpStatus.FORBIDDEN
				);
			}

			if (result[0].state === GHGRecordState.SAVED && emissionValidateDto.state === GHGRecordState.SAVED) {
				throw new HttpException(
					this.helperService.formatReqMessagesString("ghgInventory.emissionAlreadyUnvalidated", []),
					HttpStatus.FORBIDDEN
				);
			}

			result[0].state = emissionValidateDto.state as GHGRecordState;

			let recordHash: string;
			const savedEmission = await this.entityManager
				.transaction(async (em) => {
					await this.recordHashService.assertUnchanged('emission', emissionValidateDto.year, emissionValidateDto.recordHash, em);
					const data = await em.save<EmissionEntity>(result[0]);
					recordHash = await this.recordHashService.hashOf('emission', emissionValidateDto.year, em);
					return data;
				})
				.catch((err: any) => {
					if (err instanceof RecordChangedException) {
						throw err;
					}
					console.log(err);
					throw new HttpException(
						this.helperService.formatReqMessagesString(
							"emission.emissionVerificationActionFailed",
							[err]
						),
						HttpStatus.BAD_REQUEST
					);
				});

			return { status: HttpStatus.OK, data: Object.assign(savedEmission ?? {}, { recordHash }) };
		} else {
			return { status: HttpStatus.NOT_FOUND, data: emissionValidateDto.year };
		}
	}

	//MARK: Get Emission Report Summary
	async getEmissionReportSummary(user: User) {

		const emissions = await this.emissionRepo
			.createQueryBuilder("emission_entity")
			.select(["year", "state"])
			.getRawMany();

		return emissions;
	}

	//MARK: Get Emission By Year
	/** The year's inventory with its record hash, as the form reads it. */
	async getEmissionForView(year: string, user: User) {
		// read first: a change made while the record loads then shows up as a conflict, not as a pass
		const recordHash = await this.recordHashService.hashOf('emission', year);
		const emissions = await this.getEmissionByYear(year, user);
		return emissions.map((emission) => Object.assign(emission, { recordHash }));
	}

	getEmissionByYear = async (year: string, user: User) => {

		if (!this.helperService.isValidYear(year)) {
			throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.invalidEmissionYear", []), HttpStatus.BAD_REQUEST);
		}

		return await this.emissionRepo.find({
			where: {
				year: year
			},
		});
	}

	private toEmission(emissionDto: EmissionDto): EmissionEntity {
		const data = instanceToPlain(emissionDto);
		data.state = GHGRecordState.SAVED;
		delete data.recordHash;
		return plainToClass(EmissionEntity, data);
	}

	private verifyEmissionValues(emissionData: any) {
		const gasTypes = ['co2', 'ch4', 'n2o', 'co2eq'];
		for (let key in emissionData) {
			if (typeof emissionData[key] === 'object') {
				if (!this.verifyEmissionValues(emissionData[key])) {
					return false;
				}
			} else {
				// Check if the value is a number and positive
				if (gasTypes.includes(key)) {
					if (typeof emissionData[key] === 'string') {
						throw new HttpException(this.helperService.formatReqMessagesString("ghgInventory.invalidDataType", []), HttpStatus.BAD_REQUEST);
					}
				}

			}
		}
		return true;
	}
}