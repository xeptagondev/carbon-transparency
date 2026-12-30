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

/** Refusals about the sending account, which every email would get. */
const ACCOUNT_REFUSAL =
  /sending (is )?paused|SendAsDenied|not allowed to send as|relay(ing)? (access )?(denied|not permitted)/i;

export const isExpired = (props: any): boolean =>
  !!props?.expiresAt && props.expiresAt <= Date.now();

/**
 * nodemailer reports every timeout, reset or unexpected close as command CONN, even halfway
 * through sending a message. So this alone does not tell whether the server is down or this one
 * email is the problem.
 */
export const isDroppedConnection = (error: any): boolean =>
  error?.command === "CONN" &&
  ["ETIMEDOUT", "ESOCKET", "ECONNECTION"].includes(error?.code);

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

  // 454 is how a sending quota or rate limit is reported (Amazon SES), at any stage.
  if (
    command === "MAIL FROM" ||
    [454, 530, 535].includes(reply) ||
    (reply >= 500 && ACCOUNT_REFUSAL.test(String(error?.message || "")))
  ) {
    return FailureKind.SETUP;
  }
  if (!aboutThisEmail && (reply === 421 || UNREACHABLE.includes(code))) {
    return FailureKind.SETUP;
  }
  // Could not connect, or the connection was lost: see isDroppedConnection.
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
