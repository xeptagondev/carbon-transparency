import { annexTwoProjectionRow, exportAmount } from "./reportExport.util";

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

describe("annexTwoProjectionRow", () => {
  // Years are stored as an array that starts at the year 2000.
  const series = Array.from({ length: 60 }, (_, i) => 1000 + i);

  it("reads this year and the three projection years", () => {
    // 2026: this year 2026, then 2030, 2035, 2040 (the next multiples of five)
    expect(annexTwoProjectionRow("Energy", series, 2026)).toEqual({
      category: "Energy",
      thisYear: series[26],
      projection1: series[2030 - 2000],
      projection2: series[2035 - 2000],
      projection3: series[2040 - 2000],
    });
  });

  it("exports zeros, instead of failing, when the category has no projection data", () => {
    const expected = { category: "Waste", thisYear: 0, projection1: 0, projection2: 0, projection3: 0 };
    expect(annexTwoProjectionRow("Waste", null, 2026)).toEqual(expected);
    expect(annexTwoProjectionRow("Waste", undefined, 2026)).toEqual(expected);
    expect(annexTwoProjectionRow("Waste", [], 2026)).toEqual(expected);
  });
});
