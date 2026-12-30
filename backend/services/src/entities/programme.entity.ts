import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  UpdateDateColumn,
} from "typeorm";
import { Sector } from "../enums/sector.enum";
import { ActionEntity } from "./action.entity";
import { ProjectEntity } from "./project.entity";
import { ActivityEntity } from "./activity.entity";
import { ProgrammeStatus } from "../enums/programme-status.enum";
import { KpiEntity } from "./kpi.entity";

@Entity("programme")
export class ProgrammeEntity {
  @PrimaryColumn()
  programmeId: string;

  @Column()
  title: string;

  @Column()
  description: string;

  @Column()
  objective: string;

  @Column({ type: "enum", enum: Sector, nullable: true })
  sector: Sector;

  // @Column({ type: "enum", enum: ActionType,nullable: false })
  // type: string;

  @Column("varchar", { array: true, nullable: false })
  affectedSubSector: string[];

  /** No longer on the programme form (TRAN-277). Keep the column: annex_three_view reads it. */
  @Column({ nullable: true })
  startYear?: number;

  @Column("varchar", { array: true, nullable: false })
  natImplementor: string[];

  /** What "Others" means when it is one of the selected national implementing entities. */
  @Column({ type: "varchar", nullable: true })
  natImplementorOther: string;

  // @Column({nullable: false, type: 'double precision' })
  // investment: number;

  @Column({ type: "enum", enum: ProgrammeStatus })
  programmeStatus: string;

  @Column({ type: "jsonb", nullable: true })
  documents: any;

  @Column({ nullable: true })
  comments: string;

  @Column({ type: "ltree" })
  path: string;

  @ManyToOne(() => ActionEntity, (action) => action.programmes, {
    nullable: true,
  })
  @JoinColumn([{ name: "actionId" }])
  action: ActionEntity | null;

  @OneToMany(() => ProjectEntity, (projectEntity) => projectEntity.programme)
  projects?: ProjectEntity[];

  activities?: ActivityEntity[];

  kpis?: KpiEntity[];

  @Column({ type: "boolean", default: false })
  validated: boolean;

  @CreateDateColumn({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  createdTime: Date;

  @UpdateDateColumn({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  updatedTime: Date;
}
