import { assertJwtSecrets } from "./jwt-secrets";

const GOOD_USER = "u".repeat(32);
const GOOD_REFRESH = "r".repeat(32);

describe("assertJwtSecrets", () => {
  it("accepts two different secrets of at least 32 bytes", () => {
    expect(() => assertJwtSecrets(GOOD_USER, GOOD_REFRESH)).not.toThrow();
  });

  it("rejects missing secrets and names them", () => {
    expect(() => assertJwtSecrets(undefined, GOOD_REFRESH)).toThrow("USER_JWT_SECRET is not set");
    expect(() => assertJwtSecrets(GOOD_USER, "")).toThrow("REFRESH_JWT_SECRET is not set");
  });

  it("rejects secrets shorter than 32 bytes", () => {
    expect(() => assertJwtSecrets("1324", GOOD_REFRESH)).toThrow("USER_JWT_SECRET must be at least 32 bytes");
    expect(() => assertJwtSecrets(GOOD_USER, "u".repeat(31))).toThrow("REFRESH_JWT_SECRET must be at least 32 bytes");
  });

  it("counts bytes, not characters", () => {
    // 16 characters, 32 bytes in UTF-8
    expect(() => assertJwtSecrets("é".repeat(16), GOOD_REFRESH)).not.toThrow();
  });

  it("rejects the same value for both secrets", () => {
    expect(() => assertJwtSecrets(GOOD_USER, GOOD_USER)).toThrow("must be different");
  });

  it("reports every problem at once and never prints a secret", () => {
    let message = "";
    try {
      assertJwtSecrets("short-secret", undefined);
    } catch (error) {
      message = error.message;
    }
    expect(message).toContain("USER_JWT_SECRET must be at least 32 bytes");
    expect(message).toContain("REFRESH_JWT_SECRET is not set");
    expect(message).not.toContain("short-secret");
  });
});
