import { NestFactory } from "@nestjs/core";
import { Handler, Context } from "aws-lambda";
import { getLogger } from "../server";
import { AsyncOperationsModuleMain } from "./async-operations.module";
import { AsyncOperationsHandlerInterface } from "./async-operations-handler-interface.service";

export const handler: Handler = async (event: any, context: Context) => {
  const app = await NestFactory.createApplicationContext(
    AsyncOperationsModuleMain,
    {
      logger: getLogger(AsyncOperationsModuleMain),
    }
  );

  // In queue mode this is the list of failed messages, which SQS needs to keep them.
  return await app.get(AsyncOperationsHandlerInterface).asyncHandler(event);
};
