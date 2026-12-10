import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';
import { EntityType } from "../enums/shared.enum";
import { KPI_DESCRIPTION_MAX_LENGTH, KpiType } from "../enums/kpi.enum";
import { IsTwoDecimalPoints } from "../util/twoDecimalPointNumber.decorator";
import { IsReferenceValue } from "../util/referenceValue.decorator";
import { ReferenceDataList } from "../enums/reference.data.enum";
import { OtherSpecify } from "../util/otherSpecify";

export class KpiDto {
    @IsNotEmpty()
    @IsString()
    @IsReferenceValue(ReferenceDataList.KPI_NAME)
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

		@IsTwoDecimalPoints()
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
}