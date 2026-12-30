import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { LessThanOrEqual, Like, MoreThan, Repository } from "typeorm";
import { AsyncOperationsHandlerInterface } from "./async-operations-handler-interface.service";
import { AsyncOperationsHandlerService } from "./async-operations-handler.service";
import {
  classifyFailure,
  FailureKind,
  isDroppedConnection,
  isExpired,
} from "./failure-classifier";
import { AsyncActionEntity } from "../entities/async.action.entity";
import { AsyncActionFailedEntity } from "../entities/async.action.failed.entity";
import { Counter } from "../entities/counter.entity";
import { AsyncActionFailureStatus } from "../enums/async.action.failure.status.enum";
import { AsyncActionType } from "../enums/async.action.type.enum";
import { CounterType } from "../enums/counter.type.enum";
import { EmailTemplates } from "../email/email.template";

const MINUTE = 60 * 1000;
export const POLL_DELAY_MS = 5000;
export const PAUSE_DELAY_MS = 5 * MINUTE;
/** Waits after the 1st, 2nd, ... failed attempt. The attempt after the last wait is the final one. */
export const RETRY_DELAYS_MS = [
  MINUTE,
  10 * MINUTE,
  60 * MINUTE,
  6 * 60 * MINUTE,
];

/** Emails carrying a link, password or key that a later one of the same group makes useless. */
const REPLACEABLE: string[][] = [
  [EmailTemplates.FORGOT_PASSOWRD.id],
  [EmailTemplates.USER_CREATE.id, EmailTemplates.FORCE_CHANGE_PASSWORD.id],
  [EmailTemplates.API_KEY_EMAIL.id],
];

type Failure = { kind: FailureKind; message: string; expiresAt?: number };

@Injectable()
export class AsyncOperationsDatabaseHandlerService
  implements AsyncOperationsHandlerInterface
{
  // Kept in memory so that nothing is sent twice while the database refuses writes.
  private lastDone = 0;
  private sentRetries = new Set<number>();
  private passErrors = 0;

  constructor(
    private logger: Logger,
    @InjectRepository(Counter) private counterRepo: Repository<Counter>,
    @InjectRepository(AsyncActionEntity)
    private asyncActionRepo: Repository<AsyncActionEntity>,
    @InjectRepository(AsyncActionFailedEntity)
    private failedRepo: Repository<AsyncActionFailedEntity>,
    private asyncOperationsHandlerService: AsyncOperationsHandlerService,
    private configService: ConfigService
  ) {}

  /** Starts the polling loop and returns, so that modules started after this one are not held up. */
  async asyncHandler(event: any): Promise<any> {
    this.logger.log("database asyncHandler started", JSON.stringify(event));
    void this.poll();
  }

  private async poll(): Promise<void> {
    let delay = POLL_DELAY_MS;
    try {
      delay = await this.processPending();
      this.passErrors = 0;
    } catch (error) {
      this.logger.error("database asyncHandler failed", error);
      delay = Math.min(POLL_DELAY_MS * 2 ** this.passErrors++, PAUSE_DELAY_MS);
    }
    setTimeout(() => void this.poll(), delay);
  }

  /** One pass: due retries, then new actions. Returns how long to wait before the next pass. */
  async processPending(): Promise<number> {
    if (!(await this.processRetries())) {
      return PAUSE_DELAY_MS;
    }

    const counter = await this.counterRepo.findOneBy({
      id: CounterType.ASYNC_OPERATIONS,
    });
    const saved = counter ? counter.counter : 0;
    // An earlier save failed: nothing more is sent until the progress can be written.
    if (this.lastDone > saved) {
      await this.saveProgress(this.lastDone);
    }
    const actions = await this.asyncActionRepo
      .createQueryBuilder("asyncAction")
      .where("asyncAction.actionId > :lastExecuted", {
        lastExecuted: Math.max(saved, this.lastDone),
      })
      .orderBy('"actionId"', "ASC")
      .select(['"actionId"', '"actionType"', '"actionProps"'])
      .getRawMany();

    for (const action of actions) {
      const failure = await this.attempt(action);
      if (failure?.kind === FailureKind.SETUP) {
        this.pause(action.actionId, failure);
        return PAUSE_DELAY_MS;
      }
      if (failure) {
        await this.recordFailure(action.actionId, failure);
      }
      this.lastDone = action.actionId;
      await this.saveProgress(action.actionId);
    }
    return POLL_DELAY_MS;
  }

  /** Returns false if the queue has to pause. */
  private async processRetries(): Promise<boolean> {
    const due = await this.failedRepo.find({
      where: {
        status: AsyncActionFailureStatus.RETRYING,
        nextAttemptAt: LessThanOrEqual(new Date()),
      },
      order: { actionId: "ASC" },
    });

    for (const record of due) {
      // Sent on an earlier pass, but that could not be saved.
      if (this.sentRetries.has(record.actionId)) {
        await this.markSent(record);
        continue;
      }
      const action = await this.asyncActionRepo.findOneBy({
        actionId: record.actionId,
      });
      if (action && (await this.isReplaced(action))) {
        await this.failedRepo.save({
          ...record,
          status: AsyncActionFailureStatus.FAILED,
          error: "Replaced by a newer email",
          nextAttemptAt: null,
        });
        continue;
      }
      const failure: Failure = action
        ? await this.attempt(action)
        : {
            kind: FailureKind.PERMANENT,
            message: "The queued action no longer exists",
          };

      if (failure?.kind === FailureKind.SETUP) {
        // Not this email's fault, so the attempt is not counted.
        this.pause(record.actionId, failure);
        return false;
      }
      if (failure) {
        await this.recordFailure(record.actionId, failure, record);
      } else {
        this.sentRetries.add(record.actionId);
        await this.markSent(record);
      }
    }
    return true;
  }

  private async saveProgress(actionId: number): Promise<void> {
    await this.counterRepo.save({
      id: CounterType.ASYNC_OPERATIONS,
      counter: actionId,
    });
  }

  private async markSent(record: AsyncActionFailedEntity): Promise<void> {
    await this.failedRepo.save({
      ...record,
      status: AsyncActionFailureStatus.SENT,
      attempts: record.attempts + 1,
      nextAttemptAt: null,
    });
    this.sentRetries.delete(record.actionId);
  }

  /** True if a later email to the same person has made this one's link, password or key useless. */
  private async isReplaced(action: AsyncActionEntity): Promise<boolean> {
    const read = (text: string) => {
      try {
        return JSON.parse(text);
      } catch {
        return undefined;
      }
    };
    const props = read(action.actionProps);
    const group = REPLACEABLE.find((ids) => ids.includes(props?.emailType));
    if (!group || !props.sender) {
      return false;
    }
    const later = await this.asyncActionRepo.find({
      where: {
        actionId: MoreThan(action.actionId),
        actionType: AsyncActionType.Email,
        actionProps: Like(`%${JSON.stringify(props.sender)}%`),
      },
    });
    return later.some((row) => {
      const other = read(row.actionProps);
      return other?.sender === props.sender && group.includes(other?.emailType);
    });
  }

  /** Carries out one action. Returns nothing on success. */
  private async attempt(action: {
    actionType: AsyncActionType;
    actionProps: string;
  }): Promise<Failure | undefined> {
    let expiresAt: number;
    try {
      const props = JSON.parse(action.actionProps);
      expiresAt = props?.expiresAt;
      if (isExpired(props)) {
        return {
          kind: FailureKind.PERMANENT,
          message: "Expired before it could be sent",
        };
      }
      if (
        Number(action.actionType) === AsyncActionType.Email &&
        !props?.sender
      ) {
        return { kind: FailureKind.PERMANENT, message: "No recipient" };
      }
      // As text: a loaded entity gives the number, and the handler skips Email when it is 0.
      await this.asyncOperationsHandlerService.handler(
        String(action.actionType),
        props
      );
    } catch (error) {
      let kind = classifyFailure(
        error,
        this.configService.get<string>("email.source")
      );
      // The server answers, so the dropped connection was about this email.
      if (
        kind === FailureKind.SETUP &&
        isDroppedConnection(error) &&
        (await this.asyncOperationsHandlerService.isMailServerReachable())
      ) {
        kind = FailureKind.TEMPORARY;
      }
      return {
        kind,
        message: String(error?.message || error),
        expiresAt,
      };
    }
  }

  private async recordFailure(
    actionId: number,
    failure: Failure,
    previous?: AsyncActionFailedEntity
  ): Promise<void> {
    const attempts = (previous?.attempts || 0) + 1;
    const now = new Date();
    const delay = RETRY_DELAYS_MS[attempts - 1];
    let nextAttemptAt =
      failure.kind === FailureKind.TEMPORARY && delay
        ? new Date(now.getTime() + delay)
        : null;
    // Nothing is retried past its expiry, e.g. a password reset link.
    if (
      nextAttemptAt &&
      failure.expiresAt &&
      nextAttemptAt.getTime() >= failure.expiresAt
    ) {
      nextAttemptAt = null;
    }

    await this.failedRepo.save({
      actionId,
      status: nextAttemptAt
        ? AsyncActionFailureStatus.RETRYING
        : AsyncActionFailureStatus.FAILED,
      attempts,
      error: failure.message,
      firstFailedAt: previous?.firstFailedAt || now,
      lastFailedAt: now,
      nextAttemptAt,
    });
    this.logger.error(
      `Async action ${actionId} failed (attempt ${attempts}, ${
        nextAttemptAt
          ? `retrying at ${nextAttemptAt.toISOString()}`
          : "given up"
      }): ${failure.message}`
    );
  }

  private pause(actionId: number, failure: Failure): void {
    this.logger.error(
      `Async queue paused at action ${actionId}: the mail service cannot be used. ` +
        `Trying again in ${PAUSE_DELAY_MS / MINUTE} minutes. ${failure.message}`
    );
  }
}
