import {
  annexTwoProjectionHeaders,
  annexTwoProjectionRow,
  exportAmount,
  resolveProjectionYears,
} from "./reportExport.util";

describe("exportAmount", () => {
  it("turns the text PostgreSQL returns into a number", () => {
    expect(exportAmount("119000000.00")).toBe(119000000);
    expect(exportAmount("1000000.50")).toBe(1000000.5);
    expect(exportAmount(35000)).toBe(35000);
    expect(exportAmount("0.00")).toBe(0);
  });

  it("keeps a missing value empty", () => {
    expect(exportAmount(null)).toBeNull();
    expect(exportAmount(undefined)).toBeNull();
    expect(exportAmount("")).toBeNull();
  });

  it("does not export text that is not a number", () => {
    expect(exportAmount("abc")).toBeNull();
  });
});

describe("resolveProjectionYears", () => {
  it("uses the years set in the national configuration", () => {
    expect(
      resolveProjectionYears(
        { mostRecentYear: 2022, projectionYear1: 2030, projectionYear2: 2040, projectionYear3: 2050 },
        2026
      )
    ).toEqual({ mostRecentYear: 2022, projectionYear1: 2030, projectionYear2: 2040, projectionYear3: 2050 });
  });

  it("falls back to the calendar year and the next five-year steps when nothing is set", () => {
    // 2026: this year 2026, then 2030, 2035, 2040
    const fallback = { mostRecentYear: 2026, projectionYear1: 2030, projectionYear2: 2035, projectionYear3: 2040 };
    expect(resolveProjectionYears(null, 2026)).toEqual(fallback);
    expect(resolveProjectionYears(undefined, 2026)).toEqual(fallback);
    expect(resolveProjectionYears({}, 2026)).toEqual(fallback);
  });

  it("falls back year by year when a year is missing or cannot be used", () => {
    expect(
      resolveProjectionYears(
        { mostRecentYear: 2024, projectionYear1: "abc", projectionYear2: 1999, projectionYear3: 2051 },
        2026
      )
    ).toEqual({ mostRecentYear: 2024, projectionYear1: 2030, projectionYear2: 2035, projectionYear3: 2040 });
  });
});

describe("annexTwoProjectionRow", () => {
  // Years are stored as an array that starts at the year 2000.
  const series = Array.from({ length: 60 }, (_, i) => 1000 + i);
  const calendarYears = resolveProjectionYears(null, 2026);

  it("reads the most recent year and the three projection years", () => {
    expect(annexTwoProjectionRow("Energy", series, calendarYears)).toEqual({
      category: "Energy",
      thisYear: series[26],
      projection1: series[2030 - 2000],
      projection2: series[2035 - 2000],
      projection3: series[2040 - 2000],
    });
  });

  it("reads the configured years, the same ones the screen shows", () => {
    const configured = resolveProjectionYears(
      { mostRecentYear: 2022, projectionYear1: 2025, projectionYear2: 2032, projectionYear3: 2047 },
      2026
    );
    expect(annexTwoProjectionRow("Energy", series, configured)).toEqual({
      category: "Energy",
      thisYear: series[22],
      projection1: series[25],
      projection2: series[32],
      projection3: series[47],
    });
  });

  it("exports zeros, instead of failing, when the category has no projection data", () => {
    const expected = { category: "Waste", thisYear: 0, projection1: 0, projection2: 0, projection3: 0 };
    expect(annexTwoProjectionRow("Waste", null, calendarYears)).toEqual(expected);
    expect(annexTwoProjectionRow("Waste", undefined, calendarYears)).toEqual(expected);
    expect(annexTwoProjectionRow("Waste", [], calendarYears)).toEqual(expected);
  });
});

describe("annexTwoProjectionHeaders", () => {
  it("adds the year to each projection column title", () => {
    expect(
      annexTwoProjectionHeaders(
        { thisYear: "This year", projection1: "First projection", projection2: "Second projection", projection3: "Third projection" },
        { mostRecentYear: 2024, projectionYear1: 2030, projectionYear2: 2035, projectionYear3: 2040 }
      )
    ).toEqual({
      thisYear: "This year (2024)",
      projection1: "First projection (2030)",
      projection2: "Second projection (2035)",
      projection3: "Third projection (2040)",
    });
  });
});
