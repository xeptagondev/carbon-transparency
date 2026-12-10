import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { KpiDto } from "../dtos/kpi.dto";
import { KpiUpdateDto } from "../dtos/kpi.update.dto";
import { HelperService } from "../util/helpers.service";
import { EntityType, Method } from "../enums/shared.enum";
import { KpiEntity } from "../entities/kpi.entity";
import { ACHIEVEMENT_INFO_MAX_LENGTH, KPI_DESCRIPTION_MAX_LENGTH, KPI_VALUE_MAX, KpiType } from "../enums/kpi.enum";
import { mitigationTimelineDto } from "../dtos/mitigationTimeline.dto";
import { expectedMitigationTimelineProperties, actualMitigationTimelineProperties } from "../enums/mitigationTimeline.enum";
import { ActivityDto } from "../dtos/activity.dto";
import { OTHER_TEXT_MAX_LENGTH, includesOther } from "../util/otherSpecify";

@Injectable()
export class PayloadValidator {

	constructor(
		private helperService: HelperService
	) { }

	// stored: the saved KPI when an existing KPI is updated; left out for a new KPI
	validateKpiPayload = (kpi: KpiDto | KpiUpdateDto, parentType: EntityType, stored?: KpiEntity) => {
		let msg;
		if (!kpi.creatorType) msg = "kpi.creatorTypeCannotBeNull";
		else if (!kpi.kpiUnit) msg = "kpi.kpiUnitCannotBeNull";
		else if (this.isKpiExpectedMissing(kpi.expected)) msg = "kpi.expectedCannotBeNull";
		else if (!kpi.name) msg = "kpi.kpiNameCannotBeNull";
		else if (kpi.creatorType != parentType) msg = "kpi.kpiCreatorTypeMismatch";
		else if (!this.validateKpiValues(kpi.expected)) msg = "kpi.expectCanHaveOnlyTwoDecimals"
		else msg = this.validateKpiNameOther(kpi) ?? this.validateKpiDetails(kpi, stored);

		if (msg) {
			throw new HttpException(
				this.helperService.formatReqMessagesString(
					msg,
					[],
				),
				HttpStatus.BAD_REQUEST,
			);
		}
	}

	validateMitigationTimelinePayload(mitigationTimelineDto: mitigationTimelineDto | ActivityDto, gwpValue: number, startYear: number) {
		const { mitigationTimeline } = mitigationTimelineDto;

		if (!mitigationTimeline) {
			throw new HttpException('Mitigation timeline data is missing', HttpStatus.BAD_REQUEST);
		}

		const { expected, actual} = mitigationTimeline;

		if (!expected) {
			throw new HttpException('Mitigation timeline Expected data is missing', HttpStatus.BAD_REQUEST);
		} else {
			this.validateArrayAndLength(expected, expectedMitigationTimelineProperties, startYear);
			this.validate_ktCO2e_Values(expected.expectedEmissionReductWithM,expected.baselineEmissions, expected.activityEmissionsWithM, gwpValue,'expectedEmissionReductWithM');
			this.validate_ktCO2e_Values(expected.expectedEmissionReductWithAM,expected.baselineEmissions, expected.activityEmissionsWithAM, gwpValue,'expectedEmissionReductWithAM');
			if (!expected.total) {
				throw new HttpException('Mitigation timeline Expected total data is missing', HttpStatus.BAD_REQUEST);
			} else {
				this.validateTotalValues(expected.total, expectedMitigationTimelineProperties);
				this.validateArraySum(expected, expected.total);
			}
		}

		if (!actual) {
			throw new HttpException('Mitigation timeline Actual data is missing', HttpStatus.BAD_REQUEST);
		} else {
			this.validateArrayAndLength(actual, actualMitigationTimelineProperties, startYear);
			this.validate_ktCO2e_Values(actual.actualEmissionReduct, actual.baselineActualEmissions, actual.activityActualEmissions ,gwpValue,'actualEmissionReduct');
			if (!actual.total) {
				throw new HttpException('Mitigation timeline Actual total data is missing', HttpStatus.BAD_REQUEST);
			} else {
				this.validateTotalValues(actual.total, actualMitigationTimelineProperties);
				this.validateArraySum(actual, actual.total);
			}
		}
	}

	private validateArrayAndLength(data: any, propertiesEnum: any, startYear: number) {
		for (const propertyName in propertiesEnum) {
			const property = propertiesEnum[propertyName];
			const array = data[propertyName];
			const arraySize = Math.min(startYear + 30, 2050) - startYear + 1;

			if (!Array.isArray(array)) {
				throw new HttpException(`Mitigation timeline ${property} array is missing`, HttpStatus.BAD_REQUEST);
			}

			if (array.length !== arraySize) {
				throw new HttpException(`${property} data should be an array with exactly ${arraySize} elements`, HttpStatus.BAD_REQUEST);
			}

			array.forEach((value, index) => {
				if (!Number.isFinite(value)) {
					throw new HttpException(`Mitigation timeline ${property} array should contain only finite numbers. Invalid value at index ${index}: ${value}`, HttpStatus.BAD_REQUEST);
				}
			});
		}
	}

	private validateTotalValues(data: any, propertiesEnum: any) {
		for (const propertyName in propertiesEnum) {
			const property = propertiesEnum[propertyName];
			const value = data[propertyName];

			if (value === undefined || value === null) {
				throw new HttpException(`Mitigation timeline ${property} total value is missing`, HttpStatus.BAD_REQUEST);
			}

			if (!Number.isFinite(value)) {
				throw new HttpException(`Mitigation timeline ${property} total value should contain only finite numbers. Invalid value: ${value}`, HttpStatus.BAD_REQUEST);
			}
		}
	}

	private validateArraySum(data: any, total: any) {
		for (const propertyName in total) {
			const propertyTotal = total[propertyName];
			const array = data[propertyName];

			const sum = array.reduce((acc, curr) => acc + curr, 0);

			if (sum !== propertyTotal) {
				throw new HttpException(`Sum of ${propertyName} array elements should equal its total value`, HttpStatus.BAD_REQUEST);
			}
		}
	}

	private validate_ktCO2e_Values(provided: number[], baseline: number[], reducer: number[], gwp: number, name: string) {
		for (let index = 0; index < provided.length; index++) {
			if (provided[index] !== parseFloat(((baseline[index] - reducer[index]) * gwp).toFixed(2))) {
				throw new HttpException(`Element ${index + 1} in the ${name} array is incorrect according to the GWP value.`, HttpStatus.BAD_REQUEST);
			}
		}
	}

	// The name "Others" needs the typed KPI name (TRAN-296). Checked here because the DTO decorators
	// do not run for the KPIs nested in an action, programme, project or activity.
	private validateKpiNameOther(kpi: KpiDto | KpiUpdateDto): string | undefined {
		if (!includesOther(kpi.name)) return undefined;
		const text = typeof kpi.nameOther === 'string' ? kpi.nameOther.trim() : '';
		if (!text) return "kpi.kpiNameOtherRequired";
		if (text.length > OTHER_TEXT_MAX_LENGTH) return "kpi.kpiNameOtherTooLong";
		return undefined;
	}

	// Type of KPI is required on new and changed KPIs, and a type once saved cannot be removed.
	// Only a KPI created before the field existed (saved without a type) and sent back with its
	// saved values may still have none. Decided from the saved KPI, not from what the client says.
	private validateKpiDetails(kpi: KpiDto | KpiUpdateDto, stored?: KpiEntity): string | undefined {
		const hasType = kpi.kpiType !== undefined && kpi.kpiType !== null;

		if (!hasType && !this.isUnchangedKpiWithoutType(kpi, stored)) return "kpi.kpiTypeCannotBeNull";
		if (hasType && !Object.values(KpiType).includes(kpi.kpiType)) return "kpi.kpiTypeInvalid";

		if (kpi.baseline !== undefined && kpi.baseline !== null) {
			if (!this.validateKpiValues(kpi.baseline)) return "kpi.baselineCanHaveOnlyTwoDecimals";
			if (kpi.baseline < 0 || kpi.baseline > KPI_VALUE_MAX) return "kpi.baselineOutOfRange";
		}

		if (kpi.targetDescription !== undefined && kpi.targetDescription !== null) {
			if (typeof kpi.targetDescription !== 'string') return "kpi.targetDescriptionInvalid";
			if (kpi.targetDescription.length > KPI_DESCRIPTION_MAX_LENGTH) return "kpi.targetDescriptionTooLong";
		}

		return undefined;
	}

	// Achieved value and additional information an activity reports for a KPI.
	// Both optional; an achieved value is a number from 0 to the column limit with at most two decimals.
	validateAchievementDetails = (achieved: any, additionalInfo: any) => {
		let msg;
		if (achieved !== undefined && achieved !== null) {
			if (!this.validateKpiValues(achieved)) msg = "kpi.achievedCanHaveOnlyTwoDecimals";
			else if (achieved < 0 || achieved > KPI_VALUE_MAX) msg = "kpi.achievedOutOfRange";
		}
		if (!msg && additionalInfo !== undefined && additionalInfo !== null) {
			if (typeof additionalInfo !== 'string') msg = "kpi.additionalInfoInvalid";
			else if (additionalInfo.length > ACHIEVEMENT_INFO_MAX_LENGTH) msg = "kpi.additionalInfoTooLong";
		}
		if (msg) {
			throw new HttpException(this.helperService.formatReqMessagesString(msg, []), HttpStatus.BAD_REQUEST);
		}
	}

	private isUnchangedKpiWithoutType(kpi: KpiDto | KpiUpdateDto, stored?: KpiEntity): boolean {
		if (!stored || stored.kpiType) return false;
		const blank = (value: any) => value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
		// a field left out of the payload is not changed (see applyKpiDetails)
		const sameNumber = (sent: any, saved: any) =>
			sent === undefined || (blank(sent) ? blank(saved) : !blank(saved) && Number(sent) === Number(saved));
		const sameText = (sent: any, saved: any) =>
			sent === undefined || (blank(sent) ? blank(saved) : String(sent).trim() === saved);
		return kpi.name === stored.name
			&& sameText(kpi.nameOther, stored.nameOther)
			&& kpi.kpiUnit === stored.kpiUnit
			&& Number(kpi.expected) === Number(stored.expected)
			&& sameNumber(kpi.baseline, stored.baseline)
			&& sameText(kpi.targetDescription, stored.targetDescription);
	}

	private isKpiExpectedMissing(expected: number | null | undefined): boolean {
		return expected === null || expected === undefined || Number.isNaN(expected);
	}

	public validateKpiValues(value: any) {
		// A number with at most two decimals. Compared numerically, so that values JavaScript
		// writes in exponent form (0.0000001 is "1e-7") are checked too.
		if (typeof value !== 'number' || !Number.isFinite(value)) {
			return false;
		}
		return Number(value.toFixed(2)) === value;
	}
}