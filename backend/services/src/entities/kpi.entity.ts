import { EntityType } from '../enums/shared.enum';
import { KPI_DESCRIPTION_MAX_LENGTH, KpiType } from '../enums/kpi.enum';
import { Entity, Column, PrimaryGeneratedColumn, OneToMany, AfterLoad, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { AchievementEntity } from './achievement.entity';

@Entity('kpi')
export class KpiEntity {
  @PrimaryGeneratedColumn()
  kpiId: number;

  @Column()
  name: string;

  // the KPI name the user typed when the name is "Others" (TRAN-296)
  @Column({ nullable: true })
  nameOther?: string;

	@Column()
  kpiUnit: string;

  @Column({ type: 'enum', enum: EntityType })
  creatorType: string;

  @Column()
  creatorId: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  expected: number;

  @Column({ type: 'enum', enum: KpiType, nullable: true })
  kpiType?: KpiType;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  baseline?: number;

  @Column({ type: 'varchar', length: KPI_DESCRIPTION_MAX_LENGTH, nullable: true })
  targetDescription?: string;

  @OneToMany(() => AchievementEntity, (achievementEntity) => achievementEntity.kpi)
  achievements?: AchievementEntity[];

	@CreateDateColumn({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
	createdTime: Date;

	@UpdateDateColumn({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
	updatedTime: Date;
}
