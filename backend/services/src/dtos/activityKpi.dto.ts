import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { KpiType } from "../enums/kpi.enum";
import { KPIAction } from "../enums/shared.enum";

// A KPI owned by an activity, sent with the activity: the KPI itself plus the
// activity's achieved value and additional information for it. Checked by
// PayloadValidator.validateKpiPayload (parent type activity) and
// validateAchievementDetails.
export class ActivityKpiDto {
	@ApiPropertyOptional({ description: "Left out for a new KPI" })
	kpiId?: number;

	@ApiProperty()
	name: string;

	@ApiPropertyOptional({ description: "Required when name is Others" })
	nameOther?: string;

	@ApiProperty()
	kpiUnit: string;

	@ApiProperty({ example: "activity" })
	creatorType: string;

	@ApiPropertyOptional()
	creatorId: string;

	@ApiProperty()
	expected: number;

	@ApiPropertyOptional({ enum: KpiType })
	kpiType?: KpiType;

	@ApiPropertyOptional()
	baseline?: number;

	@ApiPropertyOptional()
	targetDescription?: string;

	@ApiPropertyOptional({ enum: KPIAction })
	kpiAction?: string;

	@ApiPropertyOptional({ description: "Empty: not reported yet" })
	achieved?: number | null;

	@ApiPropertyOptional()
	additionalInfo?: string | null;
}
