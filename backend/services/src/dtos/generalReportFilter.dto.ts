import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsArray, IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";
import { ActionType } from "../enums/action.enum";
import { Sector } from "../enums/sector.enum";
import { ReportCurrency } from "../enums/generalReport.enum";

/** Filters the user chooses for a General report (TRAN-279). */
export class GeneralReportFilterDto {
	@IsOptional()
	@IsEnum(ReportCurrency, {
		message: "Invalid currency. Supported: " + Object.values(ReportCurrency),
	})
	@ApiPropertyOptional({ enum: Object.values(ReportCurrency), default: ReportCurrency.USD })
	currency?: ReportCurrency;

	/** Type of support: the type of the action the record belongs to. */
	@IsOptional()
	@IsArray()
	@IsEnum(ActionType, {
		each: true,
		message: "Invalid type of support. Supported: " + Object.values(ActionType),
	})
	@ApiPropertyOptional({ type: [String], enum: Object.values(ActionType) })
	types?: ActionType[];

	@IsOptional()
	@IsArray()
	@IsEnum(Sector, {
		each: true,
		message: "Invalid sector. Supported: " + Object.values(Sector),
	})
	@ApiPropertyOptional({ type: [String], enum: Object.values(Sector) })
	sectors?: Sector[];

	/** One international source (donor); only its support records are returned. */
	@IsOptional()
	@IsString()
	@IsNotEmpty()
	@MaxLength(500)
	@ApiPropertyOptional()
	internationalSource?: string;
}
