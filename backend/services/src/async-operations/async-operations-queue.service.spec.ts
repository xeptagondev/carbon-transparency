import { AsyncOperationsQueueService } from "./async-operations-queue.service";
import { AsyncActionType } from "../enums/async.action.type.enum";

describe("AsyncOperationsQueueService", () => {
  it("groups emails by recipient", async () => {
    const service = new AsyncOperationsQueueService(
      {
        get: (key: string) => (key === "systemType" ? "TRANSPARENCY" : false),
      } as any,
      { log: jest.fn(), error: jest.fn() } as any,
      {} as any
    );
    const send = jest.fn(async (_command: any) => undefined);
    (service as any).sqs = { send };

    for (const sender of ["a@x.test", "b@x.test", "a@x.test"]) {
      await service.AddAction({
        actionType: AsyncActionType.Email,
        actionProps: { sender },
      });
    }

    const groups = send.mock.calls.map((c) => c[0].input.MessageGroupId);
    expect(groups[0]).toBe(groups[2]);
    expect(groups[0]).not.toBe(groups[1]);
    expect(groups[0]).not.toContain("@");
  });
});
