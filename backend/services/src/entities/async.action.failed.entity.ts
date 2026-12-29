import { Column, Entity, PrimaryColumn } from "typeorm";
import { AsyncActionFailureStatus } from "../enums/async.action.failure.status.enum";

/**
 * An async action (today: an email) that could not be carried out. The content stays in
 * async_action only: it can hold temporary passwords and API keys, so it is not copied here.
 */
@Entity()
export class AsyncActionFailedEntity {
  @PrimaryColumn()
  actionId: number;

  @Column({ type: "enum", enum: AsyncActionFailureStatus })
  status: AsyncActionFailureStatus;

  @Column()
  attempts: number;

  @Column()
  error: string;

  @Column({ type: "timestamp with time zone" })
  firstFailedAt: Date;

  @Column({ type: "timestamp with time zone" })
  lastFailedAt: Date;

  @Column({ type: "timestamp with time zone", nullable: true })
  nextAttemptAt: Date | null;
}
