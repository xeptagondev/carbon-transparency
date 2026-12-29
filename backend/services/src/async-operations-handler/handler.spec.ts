import { NestFactory } from "@nestjs/core";
import { handler } from "./handler";
import { AsyncOperationsQueueHandlerService } from "./async-operations-queue-handler.service";

describe("queue mode", () => {
  it("hands the failed emails back to SQS", async () => {
    const queueHandler = new AsyncOperationsQueueHandlerService(
      {
        handler: jest.fn(async (_type, body) => {
          if (body.sender === "bad@x.test") throw new Error("refused");
        }),
      } as any,
      { log: jest.fn() } as any
    );
    jest
      .spyOn(NestFactory, "createApplicationContext")
      .mockResolvedValue({ get: () => queueHandler } as any);

    const record = (messageId: string, sender: string) => ({
      messageId,
      body: JSON.stringify({ sender }),
      messageAttributes: { actionType: { stringValue: "0" } },
    });
    const result = await handler(
      { Records: [record("1", "bad@x.test"), record("2", "good@x.test")] },
      {} as any,
      () => undefined
    );

    expect(result).toEqual({ batchItemFailures: [{ itemIdentifier: "1" }] });
  });
});
