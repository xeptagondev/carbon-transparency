import {
  Entity,
  JoinColumn,
  ManyToOne,
  Column,
  PrimaryColumn,
} from "typeorm";
import { KpiEntity } from "./kpi.entity";
import { ActivityEntity } from "./activity.entity";
import { ACHIEVEMENT_INFO_MAX_LENGTH } from "../enums/kpi.enum";

@Entity("achievement")
export class AchievementEntity {
  @PrimaryColumn()
  activityId: string;

  @PrimaryColumn()
  kpiId: number;

  @ManyToOne(() => KpiEntity, (kpi) => kpi.achievements, {
    nullable: false,
		onDelete: 'CASCADE',
  })
  @JoinColumn([{ name: "kpiId", referencedColumnName: "kpiId" }])
  kpi: KpiEntity;

  @ManyToOne(() => ActivityEntity, (activity) => activity.achievements, {
    nullable: false,
		onDelete: 'CASCADE',
  })
  @JoinColumn([{ name: "activityId", referencedColumnName: "activityId" }])
  activity: ActivityEntity;

  // empty when only additional information was given (TRAN-275)
  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  achieved: number | null;

  @Column({ type: 'varchar', length: ACHIEVEMENT_INFO_MAX_LENGTH, nullable: true })
  additionalInfo?: string;

}
