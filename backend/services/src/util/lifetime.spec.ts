import { parseLifetime } from "./lifetime";

describe("parseLifetime", () => {
  it("treats a number as seconds", () => {
    expect(parseLifetime(7200, "EXPIRES_IN")).toBe(7200);
  });

  it("treats a string of digits as seconds, not milliseconds", () => {
    expect(parseLifetime("7200", "EXPIRES_IN")).toBe(7200);
    expect(parseLifetime(" 900 ", "EXPIRES_IN")).toBe(900);
  });

  it("passes values with a unit through unchanged", () => {
    expect(parseLifetime("15m", "EXPIRES_IN")).toBe("15m");
    expect(parseLifetime("2h", "EXPIRES_IN")).toBe("2h");
    expect(parseLifetime("2d", "EXPIRES_IN")).toBe("2d");
    expect(parseLifetime("2 days", "EXPIRES_IN")).toBe("2 days");
    expect(parseLifetime("1.5h", "EXPIRES_IN")).toBe("1.5h");
  });

  it("rejects missing, zero, negative and unreadable values", () => {
    expect(() => parseLifetime(undefined, "EXPIRES_IN")).toThrow("EXPIRES_IN is not set");
    expect(() => parseLifetime(null, "EXPIRES_IN")).toThrow("EXPIRES_IN is not set");
    expect(() => parseLifetime("", "EXPIRES_IN")).toThrow("EXPIRES_IN is not set");
    expect(() => parseLifetime("0", "EXPIRES_IN")).toThrow("greater than zero");
    expect(() => parseLifetime(0, "EXPIRES_IN")).toThrow("greater than zero");
    expect(() => parseLifetime(-5, "EXPIRES_IN")).toThrow("greater than zero");
    expect(() => parseLifetime(NaN, "EXPIRES_IN")).toThrow("greater than zero");
    expect(() => parseLifetime("soon", "EXPIRES_IN")).toThrow("is not valid");
    expect(() => parseLifetime("15 parsecs", "EXPIRES_IN")).toThrow("is not valid");
  });

  it("names the setting in the error", () => {
    expect(() => parseLifetime("soon", "REFRESH_EXPIRES_IN")).toThrow("REFRESH_EXPIRES_IN");
  });
});
