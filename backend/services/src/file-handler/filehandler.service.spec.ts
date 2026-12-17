import { LocalFileHandlerService } from "./local.filehandler.service";
import { S3FileHandlerService } from "./s3.filehandler.service";

// The S3 handler builds a client as a field initialiser, so the SDK has to be
// stubbed even for tests that never upload.
jest.mock("@aws-sdk/client-s3", () => ({
  S3Client: jest.fn().mockImplementation(() => ({ send: jest.fn() })),
  PutObjectCommand: jest.fn(),
}));

const BACKEND_HOST = "http://localhost:3000";
const BUCKET = "carbon-common-dev";

function config(values: Record<string, string>) {
  return { get: (key: string) => values[key] } as any;
}

describe("LocalFileHandlerService.getUrl", () => {
  const handler = () =>
    new LocalFileHandlerService(config({ backendHost: BACKEND_HOST }));

  it("resolves a stored key against the backend host", async () => {
    await expect(handler().getUrl("documents/report.pdf")).resolves.toBe(
      `${BACKEND_HOST}/documents/report.pdf`
    );
  });

  it("no longer throws for a key the email path resolves", async () => {
    await expect(handler().getUrl("documents/a.pdf")).resolves.toEqual(
      expect.any(String)
    );
  });
});

describe("S3FileHandlerService.getUrl", () => {
  const handler = () =>
    new S3FileHandlerService(
      { log: jest.fn() } as any,
      config({ "s3CommonBucket.name": BUCKET })
    );

  it("resolves a stored key against the bucket's public endpoint", async () => {
    await expect(handler().getUrl("documents/report.pdf")).resolves.toBe(
      `https://${BUCKET}.s3.amazonaws.com/documents%2Freport.pdf`
    );
  });

  it("url-encodes a key containing a space", async () => {
    await expect(handler().getUrl("my report.pdf")).resolves.toBe(
      `https://${BUCKET}.s3.amazonaws.com/my%20report.pdf`
    );
  });
});
