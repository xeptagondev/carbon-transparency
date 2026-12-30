import {
  AsyncOperationsDatabaseHandlerService,
  PAUSE_DELAY_MS,
  POLL_DELAY_MS,
  RETRY_DELAYS_MS,
} from "./async-operations-database-handler.service";
import { AsyncOperationsHandlerService } from "./async-operations-handler.service";

const failWith = (props: any) =>
  Object.assign(new Error(props.command || "boom"), props);
const refused = () =>
  failWith({ code: "EENVELOPE", command: "RCPT TO", responseCode: 550 });
const busy = () =>
  failWith({ code: "EENVELOPE", command: "RCPT TO", responseCode: 451 });
const badLogin = () => failWith({ code: "EAUTH", responseCode: 535 });

function email(actionId: number, sender: string, extra: any = {}) {
  return {
    actionId,
    actionType: "0",
    actionProps: JSON.stringify({ sender, ...extra }),
  };
}

function build(actions: any[] = [], failed: any[] = []) {
  const state = {
    cursor: 0,
    readOnly: false,
    reachable: false,
    failed: new Map(failed.map((f) => [f.actionId, f])),
  };
  const sendEmail = jest.fn(async (_data: any) => undefined);
  const logger = { log: jest.fn(), error: jest.fn() };
  let after = 0;
  const query: any = {
    where: (_: string, p: any) => ((after = p.lastExecuted), query),
    orderBy: () => query,
    select: () => query,
    getRawMany: async () => actions.filter((a) => a.actionId > after),
  };
  const service = new AsyncOperationsDatabaseHandlerService(
    logger as any,
    {
      findOneBy: async () => ({ counter: state.cursor }),
      save: async (c: any) => {
        if (state.readOnly) throw new Error("read-only");
        state.cursor = c.counter;
      },
    } as any,
    {
      createQueryBuilder: () => query,
      // Stands in for the "later emails to this person" lookup.
      find: async ({ where }: any) =>
        actions.filter((a) => a.actionId > where.actionId.value),
      // A loaded entity has the type as a number, unlike the raw query.
      findOneBy: async ({ actionId }: any) => {
        const a = actions.find((x) => x.actionId === actionId);
        return a ? { ...a, actionType: Number(a.actionType) } : null;
      },
    } as any,
    {
      find: async () =>
        [...state.failed.values()].filter(
          (f) => f.status === "Retrying" && f.nextAttemptAt <= new Date()
        ),
      save: async (f: any) => state.failed.set(f.actionId, f),
    } as any,
    new AsyncOperationsHandlerService(
      { sendEmail, isReachable: async () => state.reachable } as any,
      logger as any
    ),
    { get: () => "noreply@x.test" } as any
  );
  return { service, state, sendEmail };
}

const due = (actionId: number, attempts = 1) => ({
  actionId,
  status: "Retrying",
  attempts,
  error: "earlier",
  firstFailedAt: new Date(0),
  lastFailedAt: new Date(0),
  nextAttemptAt: new Date(0),
});

describe("AsyncOperationsDatabaseHandlerService", () => {
  it("sets a refused email aside and sends the ones behind it", async () => {
    const { service, state, sendEmail } = build([
      email(1, "bad@x"),
      email(2, "good@x"),
    ]);
    sendEmail.mockRejectedValueOnce(refused());

    expect(await service.processPending()).toBe(POLL_DELAY_MS);
    expect(sendEmail).toHaveBeenCalledTimes(2);
    expect(state.cursor).toBe(2);
    expect(state.failed.get(1)).toMatchObject({
      status: "Failed",
      attempts: 1,
      nextAttemptAt: null,
    });
    expect(state.failed.has(2)).toBe(false);
  });

  it("schedules a retry for a temporary failure and moves on", async () => {
    const { service, state, sendEmail } = build([email(1, "a@x")]);
    sendEmail.mockRejectedValueOnce(busy());
    const before = Date.now();

    await service.processPending();

    const record = state.failed.get(1);
    expect(record.status).toBe("Retrying");
    expect(record.nextAttemptAt.getTime()).toBeGreaterThanOrEqual(
      before + RETRY_DELAYS_MS[0]
    );
    expect(state.cursor).toBe(1);
  });

  it("pauses without moving on when the mail service cannot be used", async () => {
    const { service, state, sendEmail } = build([
      email(1, "a@x"),
      email(2, "b@x"),
    ]);
    sendEmail.mockRejectedValue(badLogin());

    expect(await service.processPending()).toBe(PAUSE_DELAY_MS);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(state.cursor).toBe(0);
    expect(state.failed.size).toBe(0);
  });

  it("really sends on a retry and marks it sent", async () => {
    const { service, state, sendEmail } = build([email(1, "a@x")], [due(1)]);
    state.cursor = 1;

    await service.processPending();

    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(state.failed.get(1)).toMatchObject({ status: "Sent", attempts: 2 });
  });

  it("gives up after the last retry", async () => {
    const { service, state, sendEmail } = build(
      [email(1, "a@x")],
      [due(1, RETRY_DELAYS_MS.length)]
    );
    state.cursor = 1;
    sendEmail.mockRejectedValueOnce(busy());

    await service.processPending();

    expect(state.failed.get(1)).toMatchObject({
      status: "Failed",
      attempts: 5,
    });
  });

  it("does not count an attempt made while the setup is broken", async () => {
    const { service, state, sendEmail } = build([email(1, "a@x")], [due(1)]);
    state.cursor = 1;
    sendEmail.mockRejectedValueOnce(badLogin());

    expect(await service.processPending()).toBe(PAUSE_DELAY_MS);
    expect(state.failed.get(1)).toMatchObject({
      status: "Retrying",
      attempts: 1,
    });
  });

  it("does not send an expired email, or retry one past its expiry", async () => {
    const { service, state, sendEmail } = build([
      email(1, "a@x", { expiresAt: Date.now() - 1 }),
      email(2, "b@x", { expiresAt: Date.now() + RETRY_DELAYS_MS[0] / 2 }),
    ]);
    sendEmail.mockRejectedValueOnce(busy());

    await service.processPending();

    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(state.failed.get(1).status).toBe("Failed");
    expect(state.failed.get(2).status).toBe("Failed");
  });

  const dropped = () => failWith({ code: "ETIMEDOUT", command: "CONN" });

  it("sets aside an email whose connection drops while the server is fine", async () => {
    const { service, state, sendEmail } = build([
      email(1, "a@x"),
      email(2, "b@x"),
    ]);
    state.reachable = true;
    sendEmail.mockRejectedValueOnce(dropped());

    expect(await service.processPending()).toBe(POLL_DELAY_MS);
    expect(state.failed.get(1).status).toBe("Retrying");
    expect(state.cursor).toBe(2);
  });

  it("pauses when the connection drops and the server cannot be reached", async () => {
    const { service, state, sendEmail } = build([email(1, "a@x")]);
    sendEmail.mockRejectedValueOnce(dropped());

    expect(await service.processPending()).toBe(PAUSE_DELAY_MS);
    expect(state.cursor).toBe(0);
    expect(state.failed.size).toBe(0);
  });

  it("does not send again while progress cannot be saved", async () => {
    const { service, state, sendEmail } = build([email(1, "a@x")]);
    state.readOnly = true;

    await expect(service.processPending()).rejects.toThrow("read-only");
    await expect(service.processPending()).rejects.toThrow("read-only");
    state.readOnly = false;
    await service.processPending();

    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(state.cursor).toBe(1);
  });

  it("does not send a retry again when marking it sent fails", async () => {
    const { service, state, sendEmail } = build([email(1, "a@x")], [due(1)]);
    state.cursor = 1;
    const save = jest.spyOn(state.failed, "set");
    save.mockImplementationOnce(() => {
      throw new Error("read-only");
    });

    await expect(service.processPending()).rejects.toThrow("read-only");
    await service.processPending();

    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(state.failed.get(1).status).toBe("Sent");
  });

  it("waits longer after each failed pass", async () => {
    const { service } = build();
    jest
      .spyOn(service, "processPending")
      .mockRejectedValue(new Error("database down"));
    const delays: number[] = [];
    // Runs the next pass at once, three times, and records the waits asked for.
    const timer = jest.spyOn(global, "setTimeout").mockImplementation(((
      next: () => void,
      delay: number
    ) => {
      if (delays.push(delay) < 3) queueMicrotask(next);
    }) as any);

    await service.asyncHandler({});
    for (let i = 0; i < 20; i++) await Promise.resolve();
    timer.mockRestore();

    expect(delays).toEqual([
      POLL_DELAY_MS,
      POLL_DELAY_MS * 2,
      POLL_DELAY_MS * 4,
    ]);
  });

  it.each([
    ["FORGOT_PASSOWRD", "FORGOT_PASSOWRD", "Failed", 0],
    ["USER_CREATE", "FORCE_CHANGE_PASSWORD", "Failed", 0],
    ["FORGOT_PASSOWRD", "CHANGE_PASSWORD", "Sent", 1],
  ])(
    "retrying %s after a later %s ends as %s",
    async (older, newer, status, sends) => {
      const { service, state, sendEmail } = build(
        [
          email(1, "a@x", { emailType: older }),
          email(2, "a@x", { emailType: newer }),
        ],
        [due(1)]
      );
      state.cursor = 2;

      await service.processPending();

      expect(sendEmail).toHaveBeenCalledTimes(sends);
      expect(state.failed.get(1).status).toBe(status);
    }
  );

  it("records corrupt data and an email with no recipient", async () => {
    const { service, state, sendEmail } = build([
      { actionId: 1, actionType: "0", actionProps: "{not json" },
      email(2, ""),
    ]);

    await service.processPending();

    expect(sendEmail).not.toHaveBeenCalled();
    expect(state.failed.get(1).status).toBe("Failed");
    expect(state.failed.get(2).error).toBe("No recipient");
  });
});
