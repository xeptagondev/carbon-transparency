import { JwtService } from "@nestjs/jwt";

/**
 * Loads and uses the whole token library chain (@nestjs/jwt, jsonwebtoken, jws, jwa). On Node 25 and later
 * an old jwa (1.4.1) fails the moment it is loaded, because its comparison helper reads SlowBuffer, which
 * Node removed. jwa 1.4.2 or later compares signatures with crypto.timingSafeEqual instead. If a dependency
 * change brings the old version back, this suite fails to load, in the same way the app would.
 */
describe("token library chain", () => {
  const secret = "token-chain-test-secret-0123456789abcdef";
  const jwtService = new JwtService({ secret });

  it("signs and verifies an HS256 token and keeps the claims", () => {
    const token = jwtService.sign({ sub: 5, un: "someone@example.com", r: "Admin" }, { expiresIn: "15m" });
    const payload = jwtService.verify(token);

    expect(payload.sub).toBe(5);
    expect(payload.un).toBe("someone@example.com");
    expect(payload.r).toBe("Admin");
    expect(payload.exp).toBeGreaterThan(payload.iat);
  });

  it("rejects a token whose signature was changed", () => {
    const token = jwtService.sign({ un: "someone@example.com" });
    const [header, body, signature] = token.split(".");
    const flipped = (signature[0] === "A" ? "B" : "A") + signature.slice(1);

    expect(() => jwtService.verify(`${header}.${body}.${flipped}`)).toThrow("invalid signature");
  });

  it("rejects a token whose payload was changed", () => {
    const token = jwtService.sign({ un: "someone@example.com" });
    const [header, , signature] = token.split(".");
    const forgedBody = Buffer.from(JSON.stringify({ un: "admin@example.com" })).toString("base64url");

    expect(() => jwtService.verify(`${header}.${forgedBody}.${signature}`)).toThrow("invalid signature");
  });

  it("rejects a token signed with a different secret", () => {
    const other = new JwtService({ secret: "a-completely-different-secret-0123456789" });
    const token = other.sign({ un: "someone@example.com" });

    expect(() => jwtService.verify(token)).toThrow("invalid signature");
  });

  it("rejects an expired token", () => {
    const token = jwtService.sign({ un: "someone@example.com" }, { expiresIn: "-10s" });

    expect(() => jwtService.verify(token)).toThrow("jwt expired");
  });

  it("rejects an unsigned token", () => {
    const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(JSON.stringify({ un: "admin@example.com" })).toString("base64url");

    expect(() => jwtService.verify(`${header}.${body}.`)).toThrow();
  });

  it("will not sign without a secret", () => {
    expect(() => new JwtService({}).sign({ un: "someone@example.com" })).toThrow();
  });
});
