import { AnalyticsService } from "./analytics.api.service";

describe("AnalyticsService recent-year mitigation summary", () => {
  const lastYear = new Date().getFullYear() - 1;

  const run = async (mostRecentYear: unknown) => {
    const query = jest.fn().mockResolvedValue([]);
    const configService = { getSetting: jest.fn().mockResolvedValue({ mostRecentYear }) };
    const service = new AnalyticsService(
      { query } as any,
      undefined,
      undefined,
      configService as any
    );
    await service.getGhgMitigationForRecentYear();
    const [sql, parameters] = query.mock.calls[0];
    return { sql, parameters };
  };

  it("binds the saved year", async () => {
    const { sql, parameters } = await run(2024);

    expect(parameters).toEqual([2024]);
    expect(sql).not.toContain("2024");
  });

  it.each([
    ["SQL text", "2024) OR (SELECT 1 FROM pg_sleep(5)) IS NULL --"],
    ["a string", "2024"],
    ["a decimal", 2024.5],
    ["out of range", 1990],
    ["missing", undefined],
  ])("falls back to last year when the saved year is %s", async (_name, saved) => {
    const { sql, parameters } = await run(saved);

    expect(parameters).toEqual([lastYear]);
    expect(sql).not.toContain("pg_sleep");
  });
});
