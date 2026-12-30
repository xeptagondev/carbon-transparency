export enum AsyncActionFailureStatus {
  /** Will be tried again at nextAttemptAt. */
  RETRYING = "Retrying",
  /** Given up on. */
  FAILED = "Failed",
  /** Went through on a later attempt. */
  SENT = "Sent",
}
