import { ApiProperty, ApiPropertyOptional, getSchemaPath } from "@nestjs/swagger";
import { ArrayMinSize, IsArray, IsBoolean, IsEnum, IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, MaxLength, Min, Max, ValidateIf } from "class-validator";
import { ActivityStatus, ImpleMeans, Measure } from "../enums/activity.enum";
import { EntityType, GHGS, IpccSubSector } from "../enums/shared.enum";
import { DocumentDto } from "./document.dto";
import { ActivityKpiDto } from "./activityKpi.dto";
import { IsReferenceValue } from "../util/referenceValue.decorator";
import { OtherSpecify } from "../util/otherSpecify";
import { ReferenceDataList } from "../enums/reference.data.enum";
import { ProjectLocation } from "../enums/projectLocation.enum";
import {
	GgaDimensionalTarget,
	GgaDomain,
	GgaPrioritySystem,
	GgaThematicTarget,
} from "../enums/gga.enum";

export class ActivityUpdateDto {

	/** The hash of the record as it was read; see RecordHashService. */
	@IsNotEmpty()
	@IsString()
	@ApiProperty()
	recordHash: string;

	@IsNotEmpty()
	@IsString()
	@ApiProperty()
	activityId: string;

	@IsNotEmpty()
	@IsString()
	@ApiProperty()
	title: string;

	@IsNotEmpty()
	@IsString()
	@ApiProperty()
	description: string;

	@ValidateIf((c) => c.parentType)
	@IsNotEmpty()
	@ApiProperty({ enum: [EntityType.ACTION, EntityType.PROGRAMME, EntityType.PROJECT] })
	@IsIn([EntityType.ACTION, EntityType.PROGRAMME, EntityType.PROJECT], {
		message: 'Invalid Entity Type. Supported types are:' + Object.values([EntityType.ACTION, EntityType.PROGRAMME, EntityType.PROJECT]),
	})
	parentType: EntityType;

	@IsOptional()
	@IsString()
	@ApiPropertyOptional()
	parentId: string;

	@ValidateIf((c) => c.measure)
	@IsNotEmpty()
	@ApiPropertyOptional({ enum: Measure })
	@IsEnum(Measure, {
		message: "Invalid Measure type. Supported following types:" + Object.values(Measure),
	})
	measure: Measure;

	@IsNotEmpty()
	@ApiProperty({ enum: ActivityStatus })
	@IsEnum(ActivityStatus, {
		message: "Invalid activity status. Supported following status:" + Object.values(ActivityStatus),
	})
	status: ActivityStatus;

	@ValidateIf((c) => c.nationalImplementingEntity)
	@IsOptional()
	@IsArray()
	@MaxLength(500, { each: true })
	@IsNotEmpty({ each: true })
	@IsReferenceValue(ReferenceDataList.NATIONAL_IMPLEMENTING_ENTITY, { each: true })
	@ApiPropertyOptional({
		type: [String]
	})
	nationalImplementingEntity: string[];

	@OtherSpecify("nationalImplementingEntity")
	nationalImplementingEntityOther?: string;

	// @ValidateIf((c) => c.recipientEntities)
	// @IsOptional()
	@IsArray()
	@ArrayMinSize(1)
	@MaxLength(500, { each: true })
	@IsNotEmpty({ each: true })
	@IsReferenceValue(ReferenceDataList.RECIPIENT_ENTITY, { each: true })
	@ApiProperty({
		type: [String]
	})
	recipientEntities: string[];

	@IsOptional()
	@IsEnum(IpccSubSector, {
		message: "Invalid IPCC Sub-Sector. Supported following types:" + Object.values(IpccSubSector),
	})
	@ApiPropertyOptional({ enum: IpccSubSector })
	ipccSubSector: IpccSubSector;

	@ValidateIf((c) => c.internationalImplementingEntity)
	@IsOptional()
	@IsArray()
	@MaxLength(500, { each: true })
	@IsNotEmpty({ each: true })
	@IsReferenceValue(ReferenceDataList.INTERNATIONAL_IMPLEMENTING_ENTITY, { each: true })
	@ApiPropertyOptional({
		type: [String]
	})
	internationalImplementingEntity: string[];

	@OtherSpecify("internationalImplementingEntity")
	internationalImplementingEntityOther?: string;

	@IsOptional()
	@IsBoolean()
	@ApiPropertyOptional()
	anchoredInNationalStrategy: boolean;

	@ValidateIf((c) => c.meansOfImplementation)
	@IsNotEmpty()
	@ApiPropertyOptional({ enum: ImpleMeans })
	@IsEnum(ImpleMeans, {
		message: "Invalid Means of Implementation. Supported following types:" + Object.values(ImpleMeans),
	})
	meansOfImplementation: ImpleMeans;

	@ValidateIf((c) => c.technologyType)
	@IsNotEmpty()
	@ApiPropertyOptional()
	@IsReferenceValue(ReferenceDataList.TYPE_OF_TECHNOLOGY)
	technologyType: string;

	@IsOptional()
	@IsString()
	@ApiPropertyOptional()
	etfDescription: string;

	@IsOptional()
	@ApiPropertyOptional(
		{
			type: "array",
			example: [{
				title: "document 1",
				data: "base64 document string"
			}],
			items: {
				$ref: getSchemaPath(DocumentDto),
			},
		}
	)
	newDocuments: DocumentDto[];

	@IsOptional()
	@ApiPropertyOptional(
		{
			type: "array",
			example: ["http://test.com/documents/activity_documents/testDoc1_1713334127897.csv"],
		}
	)
	removedDocuments: string[];

	@ValidateIf((c) => c.ghgsAffected)
	@IsNotEmpty()
	@ApiProperty({ enum: GHGS })
	@IsEnum(GHGS, {
		message: "Invalid GHG. Supported following types:" + Object.values(GHGS),
	})
	ghgsAffected: GHGS;

	@ValidateIf((c) => c.achievedGHGReduction)
	@IsNumber()
	@ApiProperty()
	achievedGHGReduction: number;

	@ValidateIf((c) => c.expectedGHGReduction)
	@IsNumber()
	@ApiProperty()
	expectedGHGReduction: number;

	@ValidateIf((o) => o.startYear !== null)
	@IsNotEmpty()
	@IsNumber()
	@Min(2013)
	@Max(2049)
	@ApiProperty({ nullable: true, description: "null means Information not available" })
	startYear: number | null;

	@ValidateIf((o) => o.endYear !== null)
	@IsNotEmpty()
	@IsNumber()
	@Min(2014)
	@Max(2050)
	@ApiProperty({ nullable: true, description: "null means Information not available" })
	endYear: number | null;

	@IsOptional()
	@IsNumber()
	@ApiPropertyOptional()
	expectedTimeFrame: number | null;

	@IsOptional()
	@ApiPropertyOptional()
	@IsString()
	comments: string;

	@IsNotEmpty()
	@IsString()
	@ApiProperty()
	gipActivityCode: string;

	@IsNotEmpty()
	@IsString()
	@ApiProperty()
	gipProjectCode: string;

	@IsNotEmpty()
	@IsString()
	@ApiProperty()
	gipNppCode: string;

	@IsNotEmpty()
	@IsString()
	@ApiProperty()
	additionalFundingProposalNo: string;

	@IsNotEmpty()
	@IsEnum(ProjectLocation, {
		message:
			"Invalid project location. Supported values: " + Object.values(ProjectLocation),
	})
	@ApiProperty({ enum: ProjectLocation })
	projectLocation: ProjectLocation;

	@IsNotEmpty()
	@IsString()
	@ApiProperty()
	expectedUseImpactsResults: string;

	@IsOptional()
	@IsArray()
	@ArrayMinSize(1)
	@IsEnum(GgaThematicTarget, { each: true })
	@ApiPropertyOptional({ type: [String], enum: GgaThematicTarget })
	ggaThematicTargets?: GgaThematicTarget[];

	@IsOptional()
	@IsArray()
	@ArrayMinSize(1)
	@IsEnum(GgaDimensionalTarget, { each: true })
	@ApiPropertyOptional({ type: [String], enum: GgaDimensionalTarget })
	ggaDimensionalTargets?: GgaDimensionalTarget[];

	@IsOptional()
	@IsArray()
	@ArrayMinSize(1)
	@IsEnum(GgaDomain, { each: true })
	@ApiPropertyOptional({ type: [String], enum: GgaDomain })
	ggaDomains?: GgaDomain[];

	@IsOptional()
	@IsArray()
	@ArrayMinSize(1)
	@IsEnum(GgaPrioritySystem, { each: true })
	@ApiPropertyOptional({ type: [String], enum: GgaPrioritySystem })
	ggaPrioritySystems?: GgaPrioritySystem[];

	@IsOptional()
	@ApiPropertyOptional({
		type: "object",
		additionalProperties: true,
		example: {
			mitigationMethodology: "CO2",
			mitigationMethodologyDescription: "test",
			mitigationCalcEntity: "ABB",
			comments: "test mitigation comments",
			methodologyDocuments: [
				{
					title: "added mitigation document ",
					data: "base64 document string"
				},
				{
					createdTime: 12556988775,
					title: "existing document",
					updatedTime: undefined,
					url: "www.test.com/documents/activity_documents/crr_mit_01.pdf",
				}
			],
			resultDocuments: [
				{
					title: "added result document ",
					data: "base64 document string"
				},
				{
					createdTime: 12556988775,
					title: "existing document",
					updatedTime: undefined,
					url: "www.test.com/documents/activity_documents/crr_rep_01.pdf",
				}
			]
		},
	})
	mitigationInfo: any;

	@IsOptional()
	@IsArray()
	@ApiPropertyOptional({
		description: "The activity's own KPIs, each with its achieved value and additional information. Left out: no change. Empty list: all own KPIs removed.",
		type: "array",
		items: { $ref: getSchemaPath(ActivityKpiDto) },
	})
	kpis?: ActivityKpiDto[];
}
