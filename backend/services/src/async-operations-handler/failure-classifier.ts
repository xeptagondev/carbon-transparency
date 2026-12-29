export enum FailureKind {
  /** The mail setup or service is unusable, so every email would fail: wait and try again. */
  SETUP = "setup",
  /** May work later: set aside and retry. */
  TEMPORARY = "temporary",
  /** Will never work: set aside. */
  PERMANENT = "permanent",
}

const UNREACHABLE = [
  // nodemailer
  "EAUTH",
  "ENOAUTH",
  "EDNS",
  "ECONNECTION",
  "ESOCKET",
  "ETLS",
  "EREQUIRETLS",
  "EPROTOCOL",
  // Node, as reported for Microsoft Graph requests
  "ENOTFOUND",
  "EAI_AGAIN",
  "ECONNREFUSED",
  "ENETUNREACH",
  "EHOSTUNREACH",
];

/**
 * Sorts an error from either mail transport. Anything not recognised is TEMPORARY, which is the
 * safe default: it neither stops the queue nor drops the email at once.
 */
export function classifyFailure(error: any, sourceEmail?: string): FailureKind {
  // A stored action that cannot be read.
  if (error instanceof SyntaxError) {
    return FailureKind.PERMANENT;
  }

  // Microsoft Graph, by HTTP status.
  const status: number = error?.status;
  if (status) {
    if ([401, 403, 404, 429].includes(status)) return FailureKind.SETUP;
    if ([400, 413, 415, 422].includes(status)) return FailureKind.PERMANENT;
    return FailureKind.TEMPORARY;
  }

  const code: string = error?.code;
  const command: string = error?.command || "";
  const reply: number = error?.responseCode;

  // A reply about the recipient or the content concerns this email only.
  const aboutThisEmail = command === "RCPT TO" || command === "DATA";

  if (command === "MAIL FROM" || [530, 535].includes(reply)) {
    return FailureKind.SETUP;
  }
  if (
    !aboutThisEmail &&
    ([421, 454].includes(reply) || UNREACHABLE.includes(code))
  ) {
    return FailureKind.SETUP;
  }
  // Could not connect at all; a timeout later in the exchange is retried per email.
  if (code === "ETIMEDOUT" && command === "CONN") {
    return FailureKind.SETUP;
  }
  if (reply >= 500) {
    // An unverified sender is reported at DATA by some providers (Amazon SES).
    const message = String(error?.message || "");
    return sourceEmail &&
      /not verified/i.test(message) &&
      message.includes(sourceEmail)
      ? FailureKind.SETUP
      : FailureKind.PERMANENT;
  }
  // No reply from a server: nodemailer itself refused the addresses.
  if (code === "EENVELOPE" && !reply) {
    return FailureKind.PERMANENT;
  }
  return FailureKind.TEMPORARY;
}
