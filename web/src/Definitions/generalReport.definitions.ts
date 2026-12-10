/** Body of POST national/generalReports/:report/export; each report uses the fields that apply. */
export type GeneralReportFilter = {
  currency?: string;
  types?: string[];
  sectors?: string[];
  internationalSource?: string;
};
