import { Injectable, Logger } from "@nestjs/common";
import { AsyncOperationsHandlerInterface } from "./async-operations-handler-interface.service";
import { SQSEvent } from "aws-lambda";
import { AsyncOperationsHandlerService } from "./async-operations-handler.service";
import { AsyncActionType } from "../enums/async.action.type.enum";
import { ConfigService } from "@nestjs/config";
import { classifyFailure, FailureKind, isExpired } from "./failure-classifier";

type Response = { batchItemFailures: { itemIdentifier: string }[] };

@Injectable()
export class AsyncOperationsQueueHandlerService
  implements AsyncOperationsHandlerInterface
{
  constructor(
    private asyncOperationsHandlerService: AsyncOperationsHandlerService,
    private logger: Logger,
    private configService: ConfigService
  ) {}

  async asyncHandler(event: SQSEvent): Promise<Response> {
    this.logger.log("Queue asyncHandler started");
    const response: Response = { batchItemFailures: [] };

    for (const record of event.Records) {
      const actionType = record.messageAttributes?.actionType?.stringValue;
      const isEmail = actionType === AsyncActionType.Email.toString();
      try {
        const body = JSON.parse(record.body);
        if (isEmail && isExpired(body)) {
          this.logger.log(
            `Email ${record.messageId} expired before it could be sent`
          );
          continue;
        }
        await this.asyncOperationsHandlerService.handler(actionType, body);
      } catch (exception) {
        this.logger.log("queue asyncHandler failed", exception);
        if (!isEmail) {
          throw exception;
        }
        const kind = classifyFailure(
          exception,
          this.configService.get<string>("email.source")
        );
        // Returning one that can never be sent would only hold up the recipient's next emails.
        if (kind === FailureKind.PERMANENT) {
          this.logger.log(
            `Email ${record.messageId} given up: ${exception?.message}`
          );
          continue;
        }
        response.batchItemFailures.push({ itemIdentifier: record.messageId });
      }
    }
    return response;
  }
}
