import { KpiType } from "../enums/kpi.enum";
import { INFORMATION_NOT_AVAILABLE } from "../util/informationNotAvailable";

/**
 * Group keys besides the stored values (sector, status, type…), translated by the dashboard:
 * - "Information not available": the value the user chose (actions without support needed are
 *   a separate count, actionsWithoutSupportNeeded);
 * - notEntered: nothing entered (empty channel, means of implementation, pipeline status, sector);
 * - notLinked: an activity without an action.
 */
export const DashboardGroup = {
	INFORMATION_NOT_AVAILABLE,
	NOT_ENTERED: "notEntered",
	NOT_LINKED: "notLinked",
} as const;

export interface ActionListItem {
	actionId: string;
	title: string;
	sector: string | null;
	type: string;
}

// MARK: Overview

export interface OverviewData {
	totals: { actions: number; activities: number };
	/** Actions by Action status and activities by Activity status, per sector. */
	bySector: { sector: string; actions: Record<string, number>; activities: Record<string, number> }[];
	/** Every action type, Loss and Damage included; activities without an action under notLinked. */
	byType: { type: string; actions: number; activities: number }[];
	/** Validated activities only: actions whose activities all await validation are listed here. */
	actionsWithoutActivities: { count: number; actions: ActionListItem[] };
	/** Activities linked directly or through programmes and projects; largest first, at most 10. */
	topActionsByActivities: { actionId: string; title: string; activities: number }[];
	actionsWithoutChildren: ActionListItem[];
	activitiesByMeansOfImplementation: { meansOfImplementation: string; activities: number }[];
}

// MARK: Finance needs

export interface FinanceNeedsFigures {
	investmentNeeds: number;
	supportNeeded: number;
	/** International support received + committed ("Support received and committed"). */
	receivedAndCommitted: number;
}

export interface FinanceNeedsData {
	total: FinanceNeedsFigures;
	bySector: ({ sector: string } & FinanceNeedsFigures)[];
	byType: ({ type: string } & FinanceNeedsFigures)[];
	/** Actions without support needed entered ("Information not available"); not in the sums. */
	actionsWithoutSupportNeeded: number;
}

// MARK: Finance flows

export interface FinanceFlowsData {
	international: {
		received: number;
		committed: number;
		needed: number;
		receivedPercent: number | null;
		committedPercent: number | null;
		neededPercent: number | null;
	};
	national: { received: number; committed: number; needed: number; nationalBudget: number };
	/** Support needed (international and national) by pipeline status. */
	neededByPipelineStatus: {
		pipelineStatus: string;
		international: number;
		national: number;
		total: number;
		percent: number | null;
	}[];
	/** International support received + committed by channel. */
	receivedAndCommittedByChannel: { channel: string; amount: number }[];
	/** International support; a record with several sources counts under each of them. */
	bySource: { source: string; received: number; committed: number }[];
	/** International support received, in the ten instrument columns. */
	receivedByInstrument: { instrument: string; amount: number }[];
	/** Support of activities without an action (in the totals above, not in needs and gaps). */
	notLinked: { received: number; committed: number; needed: number };
}

// MARK: Finance gaps

/**
 * Gap and overfunded amount are worked out for each action, then added up, so one action's
 * overfunding does not hide another's shortfall:
 * received + committed + needed + gap = supportNeeded + overfunded.
 * `withinNeed` is the funding of each action counted only up to its own need (received first, then
 * committed, then pipeline), added up: withinNeed.received + committed + needed + gap = supportNeeded.
 * What is above an action's need is `overfunded`; it is not in `withinNeed`.
 */
export interface GapFigures {
	supportNeeded: number;
	received: number;
	committed: number;
	needed: number;
	withinNeed: { received: number; committed: number; needed: number };
	gap: number;
	overfunded: number;
	/** (received + committed) as a % of support needed; null when no support is needed. */
	receivedAndCommittedPercent: number | null;
}

export interface FundingFlags {
	noReceived: boolean;
	noCommitted: boolean;
	noNeeded: boolean;
}

export interface FinanceGapsData {
	total: GapFigures;
	byType: ({ type: string } & GapFigures)[];
	bySector: ({ sector: string } & GapFigures)[];
	/**
	 * Actions with an international need (support needed above 0) and no international support
	 * received, committed or needed: a real international gap, even when national money covers it.
	 * Actions with support needed of 0 or not entered (meant to be paid nationally) are left out.
	 * Labelled "international" on the dashboard, e.g. "Actions with no international support received".
	 */
	withoutInternationalSupport: {
		noReceived: { actions: number; sectors: number };
		noCommitted: { actions: number; sectors: number };
		noNeeded: { actions: number; sectors: number };
		/** Actions with at least one of the three flags. */
		list: (ActionListItem & FundingFlags)[];
	};
	actionsWithoutSupportNeeded: number;
}

// MARK: KPI progress

export interface ProgressCounts {
	targetMet: number;
	underway: number;
	noProgress: number;
}

export interface KpiProgressData {
	/** Activities without KPIs are counted under No progress (TRAN-297). */
	overall: ProgressCounts;
	/**
	 * How many of the No progress activities have no KPIs in the set used (for the note under the
	 * charts): for the Climate action tab, no KPIs at all; for the donor summary, none of their own, so
	 * an activity with only its action's, programme's or project's KPIs is counted here too. A donor
	 * chart note (TRAN-291) should say "no KPIs of their own".
	 */
	activitiesWithoutKpis: number;
	/** An activity counts under each KPI type it has, so the bars add up to more than the activities. */
	byKpiType: ({ kpiType: KpiType } & ProgressCounts)[];
	bySector: ({ sector: string } & ProgressCounts)[];
}

// MARK: Donor summary

export interface DonorSummaryData {
	source: string;
	activities: {
		total: number;
		byStatus: Record<string, number>;
		/** Chart 1 (TRAN-291): by sector, stacked by Activity status. */
		bySector: { sector: string; activities: number; byStatus: Record<string, number> }[];
		/** Chart 2: by type of support (every action type, then notLinked). */
		byType: { type: string; activities: number }[];
	};
	/** That donor's support records only (charts 3 and 4). */
	finance: {
		received: number;
		committed: number;
		needed: number;
		receivedByInstrument: { instrument: string; amount: number }[];
		neededByPipelineStatus: { pipelineStatus: string; amount: number; percent: number | null }[];
	};
	/** Chart 5: number of activities and the donor's amount received, by means of implementation. */
	byMeansOfImplementation: { meansOfImplementation: string; activities: number; received: number }[];
	/** The activities' own KPIs only (TRAN-280, Donor report). */
	kpiProgress: KpiProgressData;
}
