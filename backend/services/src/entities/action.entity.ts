import { Entity, Column, PrimaryColumn, OneToMany, CreateDateColumn, UpdateDateColumn, Index } from "typeorm";
import { ActionType, InstrumentType } from "../enums/action.enum";
import { ActionStatus } from "../enums/action.enum";
import { ProgrammeEntity } from "./programme.entity";
import { Sector } from "../enums/sector.enum";
import { ActivityEntity } from "./activity.entity";
import { KpiEntity } from "./kpi.entity";

@Entity("action")
@Index("UQ_action_ndcReference", ["ndcReference"], { unique: true })
export class ActionEntity {
  @PrimaryColumn()
  actionId: string;

  @Column()
  title: string;

  @Column()
  description: string;

  @Column()
  objective: string;

  @Column("varchar", { array: true, nullable: false })
  instrumentType: InstrumentType[];

  @Column({ type: "enum", enum: ActionStatus })
  status: string;

  /** Empty (null) means "Information not available". */
  @Column({ type: "int", nullable: true })
  startYear: number | null;

  /** Empty (null) means "Information not available". */
  @Column({ type: "int", nullable: true })
  targetYear: number | null;

  @Column({ type: "varchar", nullable: true })
  ndcReference: string;

  @Column({ type: "varchar", nullable: true })
  institutionResponsible: string;

  /** What "Others" means when it is the selected institution responsible. */
  @Column({ type: "varchar", nullable: true })
  institutionResponsibleOther: string;

  @Column({ type: "varchar", nullable: true })
  subSector: string;

  @Column("varchar", { array: true, nullable: true })
  policyReference: string[];

  /** What "Others" means when it is one of the selected policy references. */
  @Column({ type: "varchar", nullable: true })
  policyReferenceOther: string;

  @Column({ type: "text", nullable: true })
  nsdpReference: string;

  @Column("varchar", { array: true, nullable: true })
  contributionToSdgs: string[];

  @Column("varchar", { array: true, nullable: false })
  natAnchor: string[];

  /** What "Other" means when it is one of the selected national strategies. */
  @Column({ type: "varchar", nullable: true })
  natAnchorOther: string;

  // TRAN-273: NDC investment needs. Nullable: actions created before this have no values.

  /** VUV per USD. */
  @Column({ type: "decimal", precision: 15, scale: 2, nullable: true })
  exchangeRate: number;

  @Column({ type: "decimal", precision: 15, scale: 2, nullable: true })
  estimatedInvestmentNeedsUsd: number;

  /** Calculated: estimatedInvestmentNeedsUsd × exchangeRate. */
  @Column({ type: "decimal", precision: 15, scale: 2, nullable: true })
  estimatedInvestmentNeedsVuv: number;

  /** Percentage (0–100) expected from international support. */
  @Column({ type: "decimal", precision: 5, scale: 2, nullable: true })
  conditionality: number;

  /** Calculated: estimatedInvestmentNeedsUsd × conditionality ÷ 100. */
  @Column({ type: "decimal", precision: 15, scale: 2, nullable: true })
  supportNeededUsd: number;

  /** Calculated: supportNeededUsd × exchangeRate. */
  @Column({ type: "decimal", precision: 15, scale: 2, nullable: true })
  supportNeededVuv: number;

  @Column({ type: "varchar", nullable: true })
  internationalSource: string;

  @Column({ type: 'jsonb', nullable: true })
  documents: any;

	@Column({ type: "enum", enum: Sector, nullable: false })
  sector: Sector;

  @Column({ type: "enum", enum: ActionType, default: ActionType.MITIGATION ,nullable: false })
  type: string;

  @OneToMany(() => ProgrammeEntity, (programmeEntity) => programmeEntity.action)
  programmes?: ProgrammeEntity[];

	activities?: ActivityEntity[];

	@Column({ type: "boolean", default: false })
	validated: boolean;

	@CreateDateColumn({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
	createdTime: Date;

	@UpdateDateColumn({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
	updatedTime: Date;
	
}
