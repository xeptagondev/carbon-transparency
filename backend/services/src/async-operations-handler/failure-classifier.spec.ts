import { classifyFailure, FailureKind } from "./failure-classifier";

const smtp = (
  code: string,
  command?: string,
  responseCode?: number,
  message = "x"
) => Object.assign(new Error(message), { code, command, responseCode });
const graph = (status: number) => Object.assign(new Error("x"), { status });

describe("classifyFailure", () => {
  it.each([
    ["wrong password", smtp("EAUTH", "AUTH PLAIN", 535)],
    ["server not found", smtp("EDNS", "CONN")],
    ["cannot connect", smtp("ETIMEDOUT", "CONN")],
    ["refused connection", smtp("ESOCKET", "CONN")],
    ["sender refused", smtp("EENVELOPE", "MAIL FROM", 553)],
    ["service unavailable", smtp("EPROTOCOL", "CONN", 421)],
    [
      "unverified sender",
      smtp("EMESSAGE", "DATA", 554, "not verified: noreply@x.test"),
    ],
    ["sending quota at DATA", smtp("EMESSAGE", "DATA", 454)],
    ["sending paused", smtp("EMESSAGE", "DATA", 554, "Sending paused")],
    ["send-as denied", smtp("EMESSAGE", "DATA", 554, "5.2.252 SendAsDenied")],
    ["relay denied", smtp("EENVELOPE", "RCPT TO", 554, "Relay access denied")],
    ["Graph permission", graph(403)],
    ["Graph quota", graph(429)],
    ["Graph unreachable", Object.assign(new Error("x"), { code: "ENOTFOUND" })],
  ])("pauses the queue: %s", (_, error) => {
    expect(classifyFailure(error, "noreply@x.test")).toBe(FailureKind.SETUP);
  });

  it.each([
    ["recipient greylisted", smtp("EENVELOPE", "RCPT TO", 451)],
    ["recipient busy", smtp("EENVELOPE", "RCPT TO", 421)],
    ["Graph server error", graph(503)],
    ["unknown error", new Error("something else")],
  ])("retries later: %s", (_, error) => {
    expect(classifyFailure(error, "noreply@x.test")).toBe(
      FailureKind.TEMPORARY
    );
  });

  it.each([
    ["recipient refused", smtp("EENVELOPE", "RCPT TO", 550)],
    ["content refused", smtp("EMESSAGE", "DATA", 554)],
    ["invalid address", smtp("EENVELOPE", "API")],
    ["corrupt data", new SyntaxError("Unexpected token")],
    ["Graph bad request", graph(400)],
  ])("gives up: %s", (_, error) => {
    expect(classifyFailure(error, "noreply@x.test")).toBe(
      FailureKind.PERMANENT
    );
  });
});
