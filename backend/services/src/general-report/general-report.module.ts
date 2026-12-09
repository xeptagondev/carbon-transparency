import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import configuration from "../configuration";
import { TypeOrmConfigService } from "../typeorm.config.service";
import { ActionEntity } from "../entities/action.entity";
import { ActivityEntity } from "../entities/activity.entity";
import { ProgrammeEntity } from "../entities/programme.entity";
import { ProjectEntity } from "../entities/project.entity";
import { KpiModule } from "../kpi/kpi.module";
import { UtilModule } from "../util/util.module";
import { DashboardService } from "./dashboard.service";
import { GeneralReportExportService } from "./general-report-export.service";
import { GeneralReportService } from "./general-report.service";

/** Data, filters and access for the General reports (TRAN-279) and their dashboard charts (TRAN-286). */
@Module({
	imports: [
		ConfigModule.forRoot({
			isGlobal: true,
			load: [configuration],
			envFilePath: [`.env.${process.env.NODE_ENV}`, `.env`],
		}),
		TypeOrmModule.forRootAsync({
			useClass: TypeOrmConfigService,
			imports: undefined,
		}),
		TypeOrmModule.forFeature([ActionEntity, ProgrammeEntity, ProjectEntity, ActivityEntity]),
		UtilModule,
		KpiModule,
	],
	providers: [GeneralReportService, DashboardService, GeneralReportExportService],
	exports: [GeneralReportService, DashboardService, GeneralReportExportService],
})
export class GeneralReportModule {}
