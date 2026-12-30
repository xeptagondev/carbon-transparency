import { NestFactory } from "@nestjs/core";
import { handler } from "./handler";
import { AsyncOperationsQueueHandlerService } from "./async-operations-queue-handler.service";

describe("queue mode", () => {
  it("does not hand back emails that can never be sent, or expired ones", async () => {
    const send = jest.fn(async () => {
      throw Object.assign(new Error("no such user"), {
        code: "EENVELOPE",
        command: "RCPT TO",
        responseCode: 550,
      });
    });
    const queueHandler = new AsyncOperationsQueueHandlerService(
      { handler: send } as any,
      { log: jest.fn() } as any,
      { get: () => "noreply@x.test" } as any
    );
    const record = (messageId: string, body: any) => ({
      messageId,
      body: JSON.stringify(body),
      messageAttributes: { actionType: { stringValue: "0" } },
    });

    const result = await queueHandler.asyncHandler({
      Records: [
        record("1", { sender: "gone@x.test" }),
        record("2", { sender: "a@x.test", expiresAt: Date.now() - 1 }),
      ],
    } as any);

    expect(result).toEqual({ batchItemFailures: [] });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("hands the failed emails back to SQS", async () => {
    const queueHandler = new AsyncOperationsQueueHandlerService(
      {
        handler: jest.fn(async (_type, body) => {
          if (body.sender === "bad@x.test") throw new Error("refused");
        }),
      } as any,
      { log: jest.fn() } as any,
      { get: () => "noreply@x.test" } as any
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
