/** The new General reports (TRAN-279). */
export enum GeneralReport {
	CLIMATE_FINANCE = "climateFinance",
	CLIMATE_ACTION = "climateAction",
	DONOR = "donor",
}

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
