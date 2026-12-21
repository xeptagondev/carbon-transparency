const MIN_SECRET_BYTES = 32;

/**
 * Stops the app from starting with a token secret that is missing, short or shared. Secret values are
 * never put in the message.
 */
export function assertJwtSecrets(
  userSecret: string | undefined,
  refreshSecret: string | undefined
): void {
  const problems: string[] = [];

  const secrets: Array<[string, string | undefined]> = [
    ["USER_JWT_SECRET", userSecret],
    ["REFRESH_JWT_SECRET", refreshSecret],
  ];
  for (const [name, value] of secrets) {
    if (!value) {
      problems.push(`${name} is not set`);
    } else if (Buffer.byteLength(value, "utf8") < MIN_SECRET_BYTES) {
      problems.push(`${name} must be at least ${MIN_SECRET_BYTES} bytes long`);
    }
  }

  if (userSecret && refreshSecret && userSecret === refreshSecret) {
    problems.push("USER_JWT_SECRET and REFRESH_JWT_SECRET must be different");
  }

  if (problems.length > 0) {
    throw new Error(
      `Invalid token secret configuration: ${problems.join("; ")}. ` +
        `Generate a secret with: node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
    );
  }
}
