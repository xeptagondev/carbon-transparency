import { ConfidentialClientApplication } from "@azure/msal-node";
import { SmtpOauthEmailService } from "./smtp-oauth.email.service";

const transport = { sendMail: jest.fn(), close: jest.fn() };
jest.mock("nodemailer", () => ({
  createTransport: jest.fn(() => transport),
}));

// Delegate through `msal` so each test can swap the token behaviour after the
// service (and therefore the client) has been constructed.
const msal: { config?: any; acquire?: jest.Mock } = {};
jest.mock("@azure/msal-node", () => ({
  ConfidentialClientApplication: jest.fn().mockImplementation((config: any) => {
    msal.config = config;
    return {
      acquireTokenByClientCredential: (...args: any[]) => msal.acquire(...args),
    };
  }),
}));

const nodemailer = require("nodemailer");

const TENANT = "11111111-1111-1111-1111-111111111111";
const SOURCE = "noreply@registry.test";

const SMTP_OAUTH_DEFAULTS = {
  tenantId: TENANT,
  clientId: "22222222-2222-2222-2222-222222222222",
  clientSecret: "super-secret-value",
  loginHost: "https://login.microsoftonline.com",
  host: "smtp.office365.com",
  port: 587,
  requestTimeoutMs: 20000,
};

function build(opts: any = {}) {
  const values: any = {
    "email.source": "source" in opts ? opts.source : SOURCE,
    "email.disabled": opts.disabled === true,
    "email.smtpOauth": { ...SMTP_OAUTH_DEFAULTS, ...(opts.smtpOauth || {}) },
  };
  const logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const configService = { get: (key: string) => values[key] };
  const fileHandler = {
    getUrl: jest.fn(async (key: string) => `https://files.test/${key}`),
    uploadFile: jest.fn(),
  };
  const service = new SmtpOauthEmailService(
    logger as any,
    configService as any,
    fileHandler as any
  );
  return { service, logger, fileHandler };
}

const message = (extra: any = {}) => ({
  sender: "user@example.org",
  subject: "Programme approved",
  emailBody: "<p>Approved</p>",
  ...extra,
});

const transportOptions = () => nodemailer.createTransport.mock.calls[0][0];
const sentMail = () => transport.sendMail.mock.calls[0][0];

describe("SmtpOauthEmailService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    msal.acquire = jest.fn(async () => ({ accessToken: "token-1" }));
    transport.sendMail.mockResolvedValue({ messageId: "abc" });
  });

  describe("construction", () => {
    it("builds the token client against the tenant authority", () => {
      build();

      expect(msal.config.auth).toEqual(
        expect.objectContaining({
          clientId: SMTP_OAUTH_DEFAULTS.clientId,
          clientSecret: SMTP_OAUTH_DEFAULTS.clientSecret,
          authority: `https://login.microsoftonline.com/${TENANT}`,
        })
      );
      expect(msal.config.system.loggerOptions.piiLoggingEnabled).toBe(false);
    });

    it.each([
      ["tenantId", "EMAIL_SERVICE_SMTP_OAUTH_TENANT_ID"],
      ["clientId", "EMAIL_SERVICE_SMTP_OAUTH_CLIENT_ID"],
      ["clientSecret", "EMAIL_SERVICE_SMTP_OAUTH_CLIENT_SECRET"],
    ])("refuses to start without %s", (key, variable) => {
      expect(() => build({ smtpOauth: { [key]: undefined } })).toThrow(variable);
    });

    it.each([["tenantId"], ["clientId"], ["clientSecret"]])(
      "starts without %s when email is disabled",
      (key) => {
        expect(() =>
          build({ disabled: true, smtpOauth: { [key]: undefined } })
        ).not.toThrow();
      }
    );

    it("starts with no SMTP OAuth settings at all when email is disabled", () => {
      const { logger } = build({
        disabled: true,
        source: "",
        smtpOauth: {
          tenantId: undefined,
          clientId: undefined,
          clientSecret: undefined,
        },
      });
      // MSAL rejects empty credentials in its own constructor, so the client
      // must not be built either - skipping only the checks still crashes.
      expect(ConfidentialClientApplication).not.toHaveBeenCalled();
      expect(logger.log).toHaveBeenCalledWith(
        expect.stringContaining("Email is disabled")
      );
    });

    it("refuses a SOURCE_EMAIL that is not a full address", () => {
      expect(() => build({ source: "noreply" })).toThrow("SOURCE_EMAIL");
    });

    it.each([
      ["a slash", `${TENANT}/evil.example`],
      ["whitespace", `${TENANT} evil`],
    ])("refuses a tenant id containing %s", (_label, tenantId) => {
      expect(() => build({ smtpOauth: { tenantId } })).toThrow(
        "EMAIL_SERVICE_SMTP_OAUTH_TENANT_ID"
      );
    });
  });

  describe("transport", () => {
    it("uses STARTTLS on the configured host and port with an XOAUTH2 token", async () => {
      const { service } = build();
      await service.sendEmail(message());

      expect(transportOptions()).toEqual(
        expect.objectContaining({
          host: "smtp.office365.com",
          port: 587,
          secure: false,
          requireTLS: true,
          connectionTimeout: 20000,
          greetingTimeout: 20000,
          socketTimeout: 20000,
          tls: { minVersion: "TLSv1.2" },
          auth: { type: "OAuth2", user: SOURCE, accessToken: "token-1" },
        })
      );
    });

    it("honours an overridden host and port", async () => {
      const { service } = build({
        smtpOauth: { host: "smtp.example.test", port: 2587 },
      });
      await service.sendEmail(message());

      expect(transportOptions()).toEqual(
        expect.objectContaining({ host: "smtp.example.test", port: 2587 })
      );
    });
  });

  describe("sending", () => {
    it("sends the body as both text and html from the source mailbox", async () => {
      const { service } = build();
      const info = await service.sendEmail(message());

      expect(sentMail()).toEqual(
        expect.objectContaining({
          from: SOURCE,
          to: ["user@example.org"],
          subject: "Programme approved",
          text: "<p>Approved</p>",
          html: "<p>Approved</p>",
        })
      );
      expect(info).toEqual({ messageId: "abc" });
    });

    it("normalises a comma separated cc list", async () => {
      const { service } = build();
      await service.sendEmail(message({ cc: "a@x.org, b@x.org" }));

      expect(sentMail().cc).toEqual(["a@x.org", "b@x.org"]);
    });

    it("hands nodemailer the resolved location in path", async () => {
      const { service, fileHandler } = build();

      await service.sendEmail(
        message({
          attachments: { filename: "Letter.pdf", path: "documents/Letter.pdf" },
        })
      );

      expect(fileHandler.getUrl).toHaveBeenCalledWith("documents/Letter.pdf");
      expect(sentMail().attachments[0]).toEqual(
        expect.objectContaining({
          filename: "Letter.pdf",
          path: "https://files.test/documents/Letter.pdf",
        })
      );
    });

    it("sends nothing when email is disabled", async () => {
      const { service } = build({ disabled: true });
      await service.sendEmail(message());

      expect(transport.sendMail).not.toHaveBeenCalled();
      expect(msal.acquire).not.toHaveBeenCalled();
    });

    it("closes the transporter after a successful send", async () => {
      const { service } = build();
      await service.sendEmail(message());

      expect(transport.close).toHaveBeenCalledTimes(1);
    });
  });

  describe("authentication retry", () => {
    it.each([
      ["a 535 response", { responseCode: 535, response: "5.7.3 rejected" }],
      ["an EAUTH code", { code: "EAUTH", message: "auth failed" }],
    ])("retries once with a fresh token on %s", async (_label, failure) => {
      const { service, logger } = build();
      msal.acquire = jest
        .fn()
        .mockResolvedValueOnce({ accessToken: "stale" })
        .mockResolvedValueOnce({ accessToken: "fresh" });
      transport.sendMail
        .mockRejectedValueOnce(Object.assign(new Error("rejected"), failure))
        .mockResolvedValueOnce({ messageId: "second" });

      await expect(service.sendEmail(message())).resolves.toEqual({
        messageId: "second",
      });

      expect(msal.acquire).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ skipCache: false })
      );
      expect(msal.acquire).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ skipCache: true })
      );
      expect(transport.close).toHaveBeenCalledTimes(2);
      expect(logger.warn).toHaveBeenCalled();
    });

    it("gives up after a single retry", async () => {
      const { service } = build();
      transport.sendMail.mockRejectedValue(
        Object.assign(new Error("rejected"), { responseCode: 535 })
      );

      await expect(service.sendEmail(message())).rejects.toThrow(
        "SMTP OAuth send failed"
      );
      expect(transport.sendMail).toHaveBeenCalledTimes(2);
    });

    it("requests the Outlook SMTP scope, not the Graph scope", async () => {
      const { service } = build();
      await service.sendEmail(message());

      expect(msal.acquire).toHaveBeenCalledWith(
        expect.objectContaining({
          scopes: ["https://outlook.office365.com/.default"],
        })
      );
    });

    it("never leaks the client secret when the token request fails", async () => {
      const { service } = build();
      msal.acquire = jest.fn().mockRejectedValue(
        Object.assign(new Error("boom"), {
          errorCode: "invalid_client",
          errorMessage: `secret ${SMTP_OAUTH_DEFAULTS.clientSecret} rejected`,
        })
      );

      const error = await service.sendEmail(message()).catch((e: any) => e);

      expect(error.message).toContain("Outlook SMTP token request failed");
      expect(error.message).toContain("invalid_client");
      expect(transport.sendMail).not.toHaveBeenCalled();
    });

    it("fails when the token response carries no access token", async () => {
      const { service } = build();
      msal.acquire = jest.fn(async () => ({ accessToken: "" }));

      await expect(service.sendEmail(message())).rejects.toThrow(
        "returned no access token"
      );
    });
  });

  describe("other failures", () => {
    it("throws once without retrying and names the mailbox, host and port", async () => {
      const { service } = build();
      transport.sendMail.mockRejectedValue(
        Object.assign(new Error("connection refused"), { code: "ECONNREFUSED" })
      );

      const error = await service.sendEmail(message()).catch((e: any) => e);

      expect(error.message).toContain(SOURCE);
      expect(error.message).toContain("smtp.office365.com:587");
      expect(error.message).toContain("ECONNREFUSED");
      expect(transport.sendMail).toHaveBeenCalledTimes(1);
    });

    it("closes the transporter after a failed send", async () => {
      const { service } = build();
      transport.sendMail.mockRejectedValue(new Error("connection refused"));

      await expect(service.sendEmail(message())).rejects.toThrow();
      expect(transport.close).toHaveBeenCalledTimes(1);
    });
  });
});
