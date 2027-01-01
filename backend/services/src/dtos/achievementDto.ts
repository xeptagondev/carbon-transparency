import { ApiProperty, getSchemaPath } from "@nestjs/swagger";
import { ArrayMinSize, IsNotEmpty, IsNumber, IsOptional, IsString, MaxLength } from "class-validator";
import { ACHIEVEMENT_INFO_MAX_LENGTH } from "../enums/kpi.enum";
import { IsTwoDecimalPoints } from "../util/twoDecimalPointNumber.decorator";

export class AchievementDto {
	
	@IsNotEmpty()
	@IsNumber()
	@ApiProperty()
	kpiId: number;

	@IsNotEmpty()
	@IsString()
	@ApiProperty()
	activityId: string;

	// left out or null when only additional information is given (TRAN-275)
	@IsOptional()
	@IsTwoDecimalPoints()
	@IsNumber()
	@ApiProperty({ required: false })
	achieved?: number | null;

	@IsOptional()
	@IsString()
	@MaxLength(ACHIEVEMENT_INFO_MAX_LENGTH)
	@ApiProperty({ required: false })
	additionalInfo?: string;
}

export class AchievementDtoList {

	/** The hash of the record as it was read; see RecordHashService. */
	@IsNotEmpty()
	@IsString()
	@ApiProperty()
	recordHash: string;

	@ArrayMinSize(1)
	@IsNotEmpty({ each: true })
	@ApiProperty({
		type: "array",
		example: [{
			kpiId: "1",
			activityId: "T00001",
			achieved: 100
	}],
		items: {
			$ref: getSchemaPath(AchievementDto),
		},
	})
	achievements: AchievementDto[]
}