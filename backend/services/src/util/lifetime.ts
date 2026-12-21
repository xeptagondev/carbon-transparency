import type { JwtSignOptions } from "@nestjs/jwt";

// The type @nestjs/jwt accepts for `expiresIn`: a number of seconds, or a `ms` string such as "15m".
export type TokenLifetime = NonNullable<JwtSignOptions["expiresIn"]>;

// A time span written with a unit, as accepted by jsonwebtoken (the `ms` format): 15m, 2h, 2d, "2 days".
const WITH_UNIT =
  /^\d+(\.\d+)?\s*(milliseconds?|msecs?|ms|seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w|years?|yrs?|y)$/i;

/**
 * Turns a configured token lifetime into a value that is safe to hand to jsonwebtoken.
 *
 * A plain number, or a string made only of digits such as "7200", means seconds. jsonwebtoken itself reads
 * the string "7200" as milliseconds (a 7 second token), so a bare number is always converted to a number
 * here. A value with a unit (15m, 2h, 2d) is passed through unchanged. Anything else throws.
 */
export function parseLifetime(
  value: string | number | null | undefined,
  name: string
): TokenLifetime {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error(`${name} must be greater than zero, got "${value}"`);
    }
    return value;
  }

  const text = (value ?? "").toString().trim();
  if (!text) {
    throw new Error(`${name} is not set`);
  }

  if (/^\d+$/.test(text)) {
    const seconds = Number(text);
    if (seconds <= 0) {
      throw new Error(`${name} must be greater than zero, got "${text}"`);
    }
    return seconds;
  }

  if (!WITH_UNIT.test(text)) {
    throw new Error(
      `${name} "${text}" is not valid. Use a number of seconds or a value with a unit such as 15m, 2h or 2d`
    );
  }
  // Matched WITH_UNIT above, which is the same format the `ms` string type describes.
  return text as TokenLifetime;
}
