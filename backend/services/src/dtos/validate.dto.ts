import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean, IsNotEmpty, IsString } from "class-validator";

export class ValidateDto {

	/** The hash of the record as it was read; see RecordHashService. */
	@IsNotEmpty()
	@IsString()
	@ApiProperty()
	recordHash: string;

	@IsString()
	@IsNotEmpty()
	@ApiProperty()
	entityId: string;

	@IsBoolean()
	@IsNotEmpty()
	@ApiProperty()
	validateStatus: boolean
}