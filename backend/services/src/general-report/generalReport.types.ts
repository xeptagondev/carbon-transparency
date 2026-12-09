import { ReceivedInstrumentColumn, ReportCurrency } from "../enums/generalReport.enum";
import { Sector } from "../enums/sector.enum";

/**
 * Amounts of one support record in the report currency. null means "not applicable" (N/A): for
 * example the instrument columns other than the record's own, or the committed total of a received
 * record.
 */
export interface SupportAmounts {
	receivedByInstrument: Record<ReceivedInstrumentColumn, number | null>;
	receivedTotal: number | null;
	nationalBudgetTotal: number | null;
	committedTotal: number | null;
	needed: number | null;
}

/** One validated support record of an activity. */
export interface SupportReportRow {
	supportId: string;
	direction: string;
	financeNature: string;
	/** True for international support: the finance gap counts only these. */
	international: boolean;
	internationalSupportChannel: string | null;
	internationalFinancialInstrument: string | null;
	nationalFinancialInstrument: string | null;
	internationalSource: string[];
	financingStatus: string | null;
	pipelineStatus: string | null;
	pipelineStatusOther: string | null;
	amounts: SupportAmounts;
}

/** One validated activity, with its parents and its validated support records. */
export interface ActivityReportRow {
	activityId: string;
	title: string;
	description: string;
	status: string;
	sector: Sector | null;
	/** Type of support: the type of the action at the top of the activity's path. */
	type: string | null;
	actionId: string | null;
	actionTitle: string | null;
	programmeId: string | null;
	programmeTitle: string | null;
	projectId: string | null;
	projectTitle: string | null;
	gipActivityCode: string | null;
	gipProjectCode: string | null;
	gipNppCode: string | null;
	additionalFundingProposalNo: string | null;
	projectLocation: string | null;
	nationalImplementingEntity: string[];
	nationalImplementingEntityOther: string | null;
	internationalImplementingEntity: string[];
	internationalImplementingEntityOther: string | null;
	recipientEntities: string[];
	startYear: number | null;
	endYear: number | null;
	expectedTimeFrame: number | null;
	meansOfImplementation: string | null;
	expectedUseImpactsResults: string | null;
	support: SupportReportRow[];
}

/** Received, committed and needed amounts added up over support records. */
export interface SupportTotals {
	received: number;
	committed: number;
	needed: number;
}

/**
 * The action's NDC investment needs (TRAN-273). Amounts are in the chosen currency, from the values
 * stored on the action (VUV converted with its own exchange rate). null = not entered, shown as
 * "Information not available"; 0 is a real value.
 */
export interface ActionInvestmentNeeds {
	estimatedInvestmentNeeds: number | null;
	/** Percentage (0–100) expected from international support. */
	conditionality: number | null;
	supportNeeded: number | null;
	/** VUV per USD. */
	exchangeRate: number | null;
	internationalSource: string | null;
}

/** One validated action, with what is linked below it (directly or through programmes and projects). */
export interface ActionReportRow {
	actionId: string;
	title: string;
	description: string;
	objective: string | null;
	type: string;
	status: string;
	sector: Sector | null;
	subSector: string | null;
	instrumentType: string[];
	startYear: number | null;
	targetYear: number | null;
	institutionResponsible: string | null;
	institutionResponsibleOther: string | null;
	natAnchor: string[];
	natAnchorOther: string | null;
	ndcReference: string | null;
	policyReference: string[];
	policyReferenceOther: string | null;
	nsdpReference: string | null;
	contributionToSdgs: string[];
	investmentNeeds: ActionInvestmentNeeds;
	programmeCount: number;
	projectCount: number;
	activityCount: number;
	/** The validated activities counted in activityCount (the same set), for the report KPIs. */
	activityIds: string[];
	/**
	 * National and international implementing entities of those activities, without duplicates and
	 * sorted ("Other" replaced by what the user typed). An action has no such field of its own.
	 */
	nationalImplementingEntities: string[];
	internationalImplementingEntities: string[];
	supportCount: number;
	/** All validated support below the action. */
	supportTotals: SupportTotals;
	/** International support only, for the finance gap. */
	internationalSupportTotals: SupportTotals;
}

/** Sectors a user may see: null means every sector, including records without a sector. */
export type SectorScope = Sector[] | null;

export interface GeneralReportFilter {
	currency: ReportCurrency;
	types?: string[];
	sectors?: Sector[];
	internationalSource?: string;
}
