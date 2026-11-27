/**
 * Money values come out of PostgreSQL as text ("119000000.00"). Exported as text they cannot be added
 * in Excel, so the report exports turn them into numbers. A missing value stays empty.
 */
export function exportAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

/**
 * One row of Annex II reports 7, 8 and 9: the emissions for this year and the next three
 * five-year projection years. A category with no projection data (the series is null) exports zeros
 * instead of failing the whole download.
 */
export function annexTwoProjectionRow<C>(
  category: C,
  series: number[] | null | undefined,
  thisYear: number = new Date().getFullYear()
) {
  const at = (year: number) => series?.[year - 2000] || 0;
  return {
    category,
    thisYear: at(thisYear),
    projection1: at(thisYear + 5 - (thisYear % 5)),
    projection2: at(thisYear + 10 - (thisYear % 5)),
    projection3: at(thisYear + 15 - (thisYear % 5)),
  };
}
