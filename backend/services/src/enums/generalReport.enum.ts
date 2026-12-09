import { ActivityStatus } from "./activity.enum";

/** The new General reports (TRAN-279). */
export enum GeneralReport {
	CLIMATE_FINANCE = "climateFinance",
	CLIMATE_ACTION = "climateAction",
	DONOR = "donor",
}

/**
 * Activity statuses each report (and its dashboard figures) covers; null = every status. The Climate
 * action and Donor reports cover "planned, ongoing and pipeline projects" (workbook); activities
 * whose status is "Information not available" are kept so that the dashboard can count them in their
 * own group. Completed activities wait for the client's answer: add ActivityStatus.COMPLETED to both
 * once it is confirmed. This is the one setting for the reports (TRAN-283, TRAN-284) and the
 * dashboard (TRAN-286).
 */
export const REPORT_ACTIVITY_STATUSES: Record<GeneralReport, ActivityStatus[] | null> = {
	[GeneralReport.CLIMATE_FINANCE]: null,
	[GeneralReport.CLIMATE_ACTION]: [
		ActivityStatus.PLANNED,
		ActivityStatus.ONGOING,
		ActivityStatus.INFORMATION_NOT_AVAILABLE,
	],
	[GeneralReport.DONOR]: [
		ActivityStatus.PLANNED,
		ActivityStatus.ONGOING,
		ActivityStatus.INFORMATION_NOT_AVAILABLE,
	],
};

/** Currency of the amounts in the General reports. */
export enum ReportCurrency {
	USD = "USD",
	VUV = "VUV",
}

/**
 * The "Amount Received – …" columns of the reports, one per international financial instrument, in
 * the reports' order. A received international amount goes into the column of its instrument.
 */
export const RECEIVED_INSTRUMENT_COLUMNS = [
	"Grant",
	"Concessional Loan",
	"Non-concessional Loan",
	"Equity",
	"Guarantee",
	"Insurance",
	"Aid-in-kind",
	"Loan (type not stated)",
	"Multiple instruments",
	"Other",
] as const;

export type ReceivedInstrumentColumn = (typeof RECEIVED_INSTRUMENT_COLUMNS)[number];

/** Column for an instrument that is not one of the ten (e.g. one added later to the admin list). */
export const OTHER_INSTRUMENT_COLUMN: ReceivedInstrumentColumn = "Other";
