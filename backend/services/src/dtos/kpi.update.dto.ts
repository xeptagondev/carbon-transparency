import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';
import { KPI_DESCRIPTION_MAX_LENGTH, KpiType } from "../enums/kpi.enum";
import { EntityType } from "../enums/shared.enum";
import { KPIAction } from "../enums/shared.enum";
import { IsReferenceValueWhen } from "../util/referenceValue.decorator";
import { ReferenceDataList } from "../enums/reference.data.enum";
import { OtherSpecify } from "../util/otherSpecify";

export class KpiUpdateDto {

		@IsNotEmpty()
    @IsNumber()
    @ApiProperty()
    kpiId: number;

    @IsNotEmpty()
    @IsString()
    @IsReferenceValueWhen((dto) => dto.kpiAction === KPIAction.CREATED, ReferenceDataList.KPI_NAME)
    @ApiProperty()
    name: string;

    @OtherSpecify("name")
    nameOther?: string;

		@IsNotEmpty()
    @ApiProperty()
    @IsString()
    kpiUnit: string;

    @IsNotEmpty()
    @ApiProperty({ enum: EntityType })
    @IsEnum(EntityType, {
        message: "Invalid creator type. Supported following creator types:" + Object.values(EntityType),
    })
    creatorType: string;

    @IsOptional()
    @IsString()
    @ApiProperty()
    creatorId: string;

    @IsNotEmpty()
    @IsNumber()
    @ApiProperty()
    expected: number;

    @IsOptional()
    @IsEnum(KpiType)
    @ApiPropertyOptional({ enum: KpiType })
    kpiType?: KpiType;

    @IsOptional()
    @IsNumber()
    @ApiPropertyOptional()
    baseline?: number;

    @IsOptional()
    @IsString()
    @MaxLength(KPI_DESCRIPTION_MAX_LENGTH)
    @ApiPropertyOptional()
    targetDescription?: string;

		@IsNotEmpty()
    @ApiProperty({ enum: KPIAction })
    @IsEnum(KPIAction, {
        message: "Invalid KPI Action. Supported following KPI Actions:" + Object.values(KPIAction),
    })
    kpiAction: string;            // To check KPI is Updated or not for Update Timeline
}