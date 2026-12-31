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

/** The four years shown by the Annex II projection tables (7, 8 and 9). */
export interface ProjectionYears {
  mostRecentYear: number;
  projectionYear1: number;
  projectionYear2: number;
  projectionYear3: number;
}

/** Years are stored in arrays that start at the year 2000 and end at 2050. */
export const isUsableYear = (year: unknown): year is number =>
  typeof year === "number" && Number.isInteger(year) && year >= 2000 && year <= 2050;

/**
 * The years of the Annex II projection tables. They come from the national setting "sector year
 * configuration", the same one the on-screen tables use, so the downloaded file and the screen show
 * the same years. Any year that is not set (or no setting at all) falls back to the calendar year and
 * the next three five-year steps.
 */
export function resolveProjectionYears(
  setting: Partial<Record<keyof ProjectionYears, unknown>> | null | undefined,
  thisYear: number = new Date().getFullYear()
): ProjectionYears {
  const step = (years: number) => thisYear + years - (thisYear % 5);
  return {
    mostRecentYear: isUsableYear(setting?.mostRecentYear) ? setting.mostRecentYear : thisYear,
    projectionYear1: isUsableYear(setting?.projectionYear1) ? setting.projectionYear1 : step(5),
    projectionYear2: isUsableYear(setting?.projectionYear2) ? setting.projectionYear2 : step(10),
    projectionYear3: isUsableYear(setting?.projectionYear3) ? setting.projectionYear3 : step(15),
  };
}

/**
 * One row of Annex II reports 7, 8 and 9: the emissions for the most recent year and the three
 * projection years. A category with no projection data (the series is null) exports zeros instead of
 * failing the whole download.
 */
export function annexTwoProjectionRow<C>(
  category: C,
  series: number[] | null | undefined,
  years: ProjectionYears = resolveProjectionYears(null)
) {
  const at = (year: number) => series?.[year - 2000] || 0;
  return {
    category,
    thisYear: at(years.mostRecentYear),
    projection1: at(years.projectionYear1),
    projection2: at(years.projectionYear2),
    projection3: at(years.projectionYear3),
  };
}

/** Export column titles for the projection columns, with the year added, e.g. "First projection (2030)". */
export function annexTwoProjectionHeaders(
  titles: { thisYear: string; projection1: string; projection2: string; projection3: string },
  years: ProjectionYears
) {
  return {
    thisYear: `${titles.thisYear} (${years.mostRecentYear})`,
    projection1: `${titles.projection1} (${years.projectionYear1})`,
    projection2: `${titles.projection2} (${years.projectionYear2})`,
    projection3: `${titles.projection3} (${years.projectionYear3})`,
  };
}
