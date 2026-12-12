import { ActionStatus, ActionType } from "../enums/action.enum";
import { ActivityStatus, ImpleMeans } from "../enums/activity.enum";
import { RECEIVED_INSTRUMENT_COLUMNS } from "../enums/generalReport.enum";
import { KpiProgressStatus, KpiType } from "../enums/kpi.enum";
import { Sector } from "../enums/sector.enum";
import { IntSupChannel, SupportDirection } from "../enums/support.enum";
import { round2 } from "../support/support.finance";
import { KpiProgress } from "../util/kpiProgress.util";
import {
	ActionListItem,
	DashboardGroup,
	DonorSummaryData,
	FinanceFlowsData,
	FinanceGapsData,
	FinanceNeedsData,
	FinanceNeedsFigures,
	FundingFlags,
	GapFigures,
	KpiProgressData,
	OverviewData,
	ProgressCounts,
} from "./dashboard.types";
import { ActionReportRow, ActivityReportRow, SupportReportRow } from "./generalReport.types";

/** Totals and counts for the dashboard charts (TRAN-286), built from the General report rows. */

const round1 = (value: number): number => Math.round((value + Number.EPSILON) * 10) / 10;

/** part as a % of total (1 decimal); null when the total is 0. */
export const percentOf = (part: number, total: number): number | null =>
	total > 0 ? round1((part / total) * 100) : null;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** Sorts group keys by the given order; other keys after them, the special groups last. */
const byOrder = (order: readonly string[]) => {
	const last: string[] = [
		DashboardGroup.INFORMATION_NOT_AVAILABLE,
		DashboardGroup.NOT_ENTERED,
		DashboardGroup.NOT_LINKED,
	];
	const rank = (key: string) => {
		if (last.includes(key)) return order.length + 1 + last.indexOf(key);
		const index = order.indexOf(key);
		return index === -1 ? order.length : index;
	};
	return (a: string, b: string) => rank(a) - rank(b) || a.localeCompare(b);
};

const SECTOR_ORDER = Object.values(Sector) as string[];
const sectorKey = (sector: string | null | undefined) => sector ?? DashboardGroup.NOT_ENTERED;
const meansKey = (means: string | null | undefined) => means || DashboardGroup.NOT_ENTERED;

const groupBy = <T>(items: T[], key: (item: T) => string): Map<string, T[]> => {
	const groups = new Map<string, T[]>();
	for (const item of items) {
		const k = key(item);
		groups.set(k, [...(groups.get(k) ?? []), item]);
	}
	return groups;
};

/** An activity is linked when its action is found (its type comes from that action). */
const isLinked = (activity: ActivityReportRow) => activity.type !== null && activity.type !== undefined;

const listItem = (action: ActionReportRow): ActionListItem => ({
	actionId: action.actionId,
	title: action.title,
	sector: action.sector,
	type: action.type,
});

const meansOfImplementation = (activities: ActivityReportRow[]) => {
	const counts = groupBy(activities, (activity) => meansKey(activity.meansOfImplementation));
	const keys = new Set<string>([...Object.values(ImpleMeans), ...counts.keys()]);
	return [...keys].sort(byOrder(Object.values(ImpleMeans))).map((key) => ({
		meansOfImplementation: key,
		activities: counts.get(key)?.length ?? 0,
	}));
};

/** Activities by type of support: every action type (Loss and Damage included), then notLinked. */
const activityTypes = (activities: ActivityReportRow[]) => {
	const typeOf = (activity: ActivityReportRow) =>
		isLinked(activity) ? activity.type : DashboardGroup.NOT_LINKED;
	return ([...Object.values(ActionType), DashboardGroup.NOT_LINKED] as string[]).map((type) => ({
		type,
		activities: activities.filter((activity) => typeOf(activity) === type).length,
	}));
};

// MARK: Overview

/**
 * Activities are the report's population (its statuses), so every activity figure here comes from
 * the same rows; the actions' own activity counts (every status) are not used.
 */
export const buildOverview = (actions: ActionReportRow[], activities: ActivityReportRow[]): OverviewData => {
	const zeros = (statuses: string[]) => Object.fromEntries(statuses.map((status) => [status, 0]));
	const sectors = new Map<string, { actions: Record<string, number>; activities: Record<string, number> }>();
	const sectorEntry = (sector: string) => {
		if (!sectors.has(sector)) {
			sectors.set(sector, {
				actions: zeros(Object.values(ActionStatus)),
				activities: zeros(Object.values(ActivityStatus)),
			});
		}
		return sectors.get(sector);
	};
	for (const action of actions) {
		const counts = sectorEntry(sectorKey(action.sector)).actions;
		counts[action.status] = (counts[action.status] ?? 0) + 1;
	}
	for (const activity of activities) {
		const counts = sectorEntry(sectorKey(activity.sector)).activities;
		counts[activity.status] = (counts[activity.status] ?? 0) + 1;
	}

	const activitiesOfAction = new Map<string, number>();
	for (const activity of activities) {
		if (activity.actionId) {
			activitiesOfAction.set(activity.actionId, (activitiesOfAction.get(activity.actionId) ?? 0) + 1);
		}
	}
	const activityCountOf = (action: ActionReportRow) => activitiesOfAction.get(action.actionId) ?? 0;

	const types = [...Object.values(ActionType), DashboardGroup.NOT_LINKED] as string[];
	const activitiesByType = new Map(activityTypes(activities).map((entry) => [entry.type, entry.activities]));

	const withoutActivities = actions.filter((action) => activityCountOf(action) === 0);

	return {
		totals: { actions: actions.length, activities: activities.length },
		bySector: [...sectors.keys()]
			.sort(byOrder(SECTOR_ORDER))
			.map((sector) => ({ sector, ...sectors.get(sector) })),
		byType: types.map((type) => ({
			type,
			actions: actions.filter((action) => action.type === type).length,
			activities: activitiesByType.get(type) ?? 0,
		})),
		actionsWithoutActivities: { count: withoutActivities.length, actions: withoutActivities.map(listItem) },
		topActionsByActivities: actions
			.filter((action) => activityCountOf(action) > 0)
			.sort((a, b) => activityCountOf(b) - activityCountOf(a) || a.actionId.localeCompare(b.actionId))
			.slice(0, 10)
			.map((action) => ({ actionId: action.actionId, title: action.title, activities: activityCountOf(action) })),
		actionsWithoutChildren: actions
			.filter((action) => action.programmeCount + action.projectCount + activityCountOf(action) === 0)
			.map(listItem),
		activitiesByMeansOfImplementation: meansOfImplementation(activities),
	};
};

// MARK: Finance needs and gaps (actions with support needed, international support)

const hasSupportNeeded = (action: ActionReportRow) => action.investmentNeeds.supportNeeded !== null;

const needsFigures = (actions: ActionReportRow[]): FinanceNeedsFigures => ({
	investmentNeeds: round2(sum(actions.map((a) => a.investmentNeeds.estimatedInvestmentNeeds ?? 0))),
	supportNeeded: round2(sum(actions.map((a) => a.investmentNeeds.supportNeeded ?? 0))),
	receivedAndCommitted: round2(
		sum(actions.map((a) => a.internationalSupportTotals.received + a.internationalSupportTotals.committed))
	),
});

export const buildFinanceNeeds = (actions: ActionReportRow[]): FinanceNeedsData => {
	const counted = actions.filter(hasSupportNeeded);
	const bySector = groupBy(counted, (action) => sectorKey(action.sector));
	return {
		total: needsFigures(counted),
		bySector: [...bySector.keys()]
			.sort(byOrder(SECTOR_ORDER))
			.map((sector) => ({ sector, ...needsFigures(bySector.get(sector)) })),
		byType: (Object.values(ActionType) as string[]).map((type) => ({
			type,
			...needsFigures(counted.filter((action) => action.type === type)),
		})),
		actionsWithoutSupportNeeded: actions.length - counted.length,
	};
};

/** The gap of one action: never below 0, with the amount above the need as overfunded. */
export const actionGap = (action: ActionReportRow) => {
	const supportNeeded = action.investmentNeeds.supportNeeded ?? 0;
	const { received, committed, needed } = action.internationalSupportTotals;
	const funded = received + committed + needed;
	// The funding up to the need, filled in the order received, committed, pipeline, so that
	// within-need funding + gap = support needed for the action.
	const receivedWithinNeed = Math.min(received, supportNeeded);
	const committedWithinNeed = Math.min(committed, supportNeeded - receivedWithinNeed);
	const neededWithinNeed = Math.min(needed, supportNeeded - receivedWithinNeed - committedWithinNeed);
	return {
		supportNeeded,
		received,
		committed,
		needed,
		receivedWithinNeed,
		committedWithinNeed,
		neededWithinNeed,
		gap: Math.max(0, supportNeeded - funded),
		overfunded: Math.max(0, funded - supportNeeded),
	};
};

/** Each action's gap and overfunded amount first, then added up. */
export const gapFigures = (actions: ActionReportRow[]): GapFigures => {
	const gaps = actions.map(actionGap);
	const total = (key: keyof ReturnType<typeof actionGap>) => round2(sum(gaps.map((gap) => gap[key])));
	const supportNeeded = total("supportNeeded");
	const received = total("received");
	const committed = total("committed");
	const withinNeed = {
		received: total("receivedWithinNeed"),
		committed: total("committedWithinNeed"),
		needed: total("neededWithinNeed"),
	};
	return {
		supportNeeded,
		received,
		committed,
		needed: total("needed"),
		withinNeed,
		// The sum of each action's own gap. Worked out from the rounded figures, so that the rounded
		// within-need amounts and the gap always add up to the rounded support needed to the cent.
		gap: Math.max(0, round2(supportNeeded - withinNeed.received - withinNeed.committed - withinNeed.needed)),
		overfunded: total("overfunded"),
		receivedAndCommittedPercent: percentOf(received + committed, supportNeeded),
	};
};

const fundingFlags = (actions: ActionReportRow[]): FundingFlags => ({
	noReceived: sum(actions.map((a) => a.internationalSupportTotals.received)) === 0,
	noCommitted: sum(actions.map((a) => a.internationalSupportTotals.committed)) === 0,
	noNeeded: sum(actions.map((a) => a.internationalSupportTotals.needed)) === 0,
});

export const buildFinanceGaps = (actions: ActionReportRow[]): FinanceGapsData => {
	const counted = actions.filter(hasSupportNeeded);
	const bySector = groupBy(counted, (action) => sectorKey(action.sector));

	const withNeed = counted.filter((action) => action.investmentNeeds.supportNeeded > 0);
	const actionFlags = withNeed.map((action) => ({ action, flags: fundingFlags([action]) }));
	const sectorFlags = [...groupBy(withNeed, (action) => sectorKey(action.sector)).values()].map(fundingFlags);
	const count = (flag: keyof FundingFlags) => ({
		actions: actionFlags.filter((entry) => entry.flags[flag]).length,
		sectors: sectorFlags.filter((flags) => flags[flag]).length,
	});

	return {
		total: gapFigures(counted),
		byType: (Object.values(ActionType) as string[]).map((type) => ({
			type,
			...gapFigures(counted.filter((action) => action.type === type)),
		})),
		bySector: [...bySector.keys()]
			.sort(byOrder(SECTOR_ORDER))
			.map((sector) => ({ sector, ...gapFigures(bySector.get(sector)) })),
		withoutInternationalSupport: {
			noReceived: count("noReceived"),
			noCommitted: count("noCommitted"),
			noNeeded: count("noNeeded"),
			list: actionFlags
				.filter(({ flags }) => flags.noReceived || flags.noCommitted || flags.noNeeded)
				.map(({ action, flags }) => ({ ...listItem(action), ...flags })),
		},
		actionsWithoutSupportNeeded: actions.length - counted.length,
	};
};

// MARK: Finance flows (all validated support, international and national apart)

const supportOf = (activities: ActivityReportRow[]) =>
	activities.flatMap((activity) => activity.support.map((support) => ({ activity, support })));

const amountsOf = (support: SupportReportRow) => ({
	received: support.amounts.receivedTotal ?? 0,
	committed: support.amounts.committedTotal ?? 0,
	needed: support.amounts.needed ?? 0,
});

const instrumentTotals = (records: SupportReportRow[]) =>
	RECEIVED_INSTRUMENT_COLUMNS.map((instrument) => ({
		instrument,
		amount: round2(sum(records.map((record) => record.amounts.receivedByInstrument[instrument] ?? 0))),
	}));

/** Support needed by pipeline status (empty: notEntered), international and national apart. */
const neededByPipelineStatus = (records: SupportReportRow[]) => {
	const needed = records.filter((support) => support.direction === SupportDirection.NEEDED);
	const byPipeline = groupBy(needed, (support) => support.pipelineStatus || DashboardGroup.NOT_ENTERED);
	const neededTotal = sum(needed.map((support) => amountsOf(support).needed));
	return [...byPipeline.keys()].sort(byOrder([])).map((pipelineStatus) => {
		const list = byPipeline.get(pipelineStatus);
		const part = (international: boolean) =>
			round2(sum(list.filter((s) => s.international === international).map((s) => amountsOf(s).needed)));
		const total = round2(sum(list.map((s) => amountsOf(s).needed)));
		return {
			pipelineStatus,
			international: part(true),
			national: part(false),
			total,
			percent: percentOf(total, neededTotal),
		};
	});
};

export const buildFinanceFlows = (activities: ActivityReportRow[]): FinanceFlowsData => {
	const records = supportOf(activities);
	const international = records.filter(({ support }) => support.international).map(({ support }) => support);
	const national = records.filter(({ support }) => !support.international).map(({ support }) => support);
	const totals = (list: SupportReportRow[]) => {
		const amounts = list.map(amountsOf);
		return {
			received: round2(sum(amounts.map((a) => a.received))),
			committed: round2(sum(amounts.map((a) => a.committed))),
			needed: round2(sum(amounts.map((a) => a.needed))),
		};
	};
	const internationalTotals = totals(international);
	const internationalSum =
		internationalTotals.received + internationalTotals.committed + internationalTotals.needed;

	const receivedRecords = international.filter((support) => support.direction === SupportDirection.RECEIVED);
	const byChannel = groupBy(
		receivedRecords,
		(support) => support.internationalSupportChannel || DashboardGroup.NOT_ENTERED
	);
	const sources = new Map<string, { received: number; committed: number }>();
	for (const support of receivedRecords) {
		for (const source of support.internationalSource) {
			const entry = sources.get(source) ?? { received: 0, committed: 0 };
			entry.received += amountsOf(support).received;
			entry.committed += amountsOf(support).committed;
			sources.set(source, entry);
		}
	}

	return {
		international: {
			...internationalTotals,
			receivedPercent: percentOf(internationalTotals.received, internationalSum),
			committedPercent: percentOf(internationalTotals.committed, internationalSum),
			neededPercent: percentOf(internationalTotals.needed, internationalSum),
		},
		national: {
			...totals(national),
			nationalBudget: round2(sum(national.map((support) => support.amounts.nationalBudgetTotal ?? 0))),
		},
		neededByPipelineStatus: neededByPipelineStatus(records.map(({ support }) => support)),
		receivedAndCommittedByChannel: [...byChannel.keys()]
			.sort(byOrder(Object.values(IntSupChannel)))
			.map((channel) => ({
				channel,
				amount: round2(sum(byChannel.get(channel).map((s) => amountsOf(s).received + amountsOf(s).committed))),
			})),
		bySource: [...sources.entries()]
			.map(([source, entry]) => ({
				source,
				received: round2(entry.received),
				committed: round2(entry.committed),
			}))
			.sort((a, b) => b.received + b.committed - (a.received + a.committed) || a.source.localeCompare(b.source)),
		receivedByInstrument: instrumentTotals(international),
		notLinked: totals(records.filter(({ activity }) => !isLinked(activity)).map(({ support }) => support)),
	};
};

// MARK: KPI progress

const STATUS_KEY: Partial<Record<KpiProgressStatus, keyof ProgressCounts>> = {
	[KpiProgressStatus.TARGET_MET]: "targetMet",
	[KpiProgressStatus.UNDERWAY]: "underway",
	[KpiProgressStatus.NO_PROGRESS]: "noProgress",
};

const emptyCounts = (): ProgressCounts => ({ targetMet: 0, underway: 0, noProgress: 0 });

/**
 * Activities by Target met / Underway / No progress, from the progress chosen for each activity
 * (all KPIs for the Climate action tab, own KPIs for the donor summary). An activity without KPIs,
 * or with no progress at all, counts as No progress (TRAN-297); `activitiesWithoutKpis` says how
 * many of them have no KPIs in the set used (all KPIs, or for the donor summary their own), for the
 * note under the charts. By KPI type, an activity counts under
 * each type it has, and under no type when it has no KPIs.
 */
export const buildKpiProgress = (
	activities: ActivityReportRow[],
	progress: Map<string, KpiProgress>
): KpiProgressData => {
	const overall = emptyCounts();
	const byType = new Map<KpiType, ProgressCounts>(Object.values(KpiType).map((type) => [type, emptyCounts()]));
	const bySector = new Map<string, ProgressCounts>();
	let activitiesWithoutKpis = 0;

	for (const activity of activities) {
		const kpis = progress.get(activity.activityId);
		// counted from the KPIs, not the status: without KPIs the status is No progress too
		if (!kpis || !kpis.kpiCount) activitiesWithoutKpis++;
		const key = (kpis && STATUS_KEY[kpis.overall]) ?? "noProgress";
		overall[key]++;
		const sector = sectorKey(activity.sector);
		if (!bySector.has(sector)) bySector.set(sector, emptyCounts());
		bySector.get(sector)[key]++;
		if (!kpis) continue;
		for (const type of Object.values(KpiType)) {
			const typeKey = STATUS_KEY[kpis.byType[type]];
			if (typeKey) byType.get(type)[typeKey]++;
		}
	}

	return {
		overall,
		activitiesWithoutKpis,
		byKpiType: Object.values(KpiType).map((kpiType) => ({ kpiType, ...byType.get(kpiType) })),
		bySector: [...bySector.keys()]
			.sort(byOrder(SECTOR_ORDER))
			.map((sector) => ({ sector, ...bySector.get(sector) })),
	};
};

// MARK: Donor summary

/** Activity rows already hold only the donor's support records (TRAN-279 source filter). */
export const buildDonorSummary = (
	source: string,
	activities: ActivityReportRow[],
	ownProgress: Map<string, KpiProgress>
): DonorSummaryData => {
	const statusCounts = (list: ActivityReportRow[]) => {
		const counts: Record<string, number> = {};
		for (const status of Object.values(ActivityStatus)) {
			counts[status] = list.filter((activity) => activity.status === status).length;
		}
		return counts;
	};
	const bySector = groupBy(activities, (activity) => sectorKey(activity.sector));
	const records = activities.flatMap((activity) => activity.support);
	const amounts = records.map(amountsOf);
	const receivedOf = (list: ActivityReportRow[]) =>
		round2(sum(list.flatMap((activity) => activity.support).map((support) => amountsOf(support).received)));
	const byMeans = groupBy(activities, (activity) => meansKey(activity.meansOfImplementation));

	return {
		source,
		activities: {
			total: activities.length,
			byStatus: statusCounts(activities),
			bySector: [...bySector.keys()].sort(byOrder(SECTOR_ORDER)).map((sector) => ({
				sector,
				activities: bySector.get(sector).length,
				byStatus: statusCounts(bySector.get(sector)),
			})),
			byType: activityTypes(activities),
		},
		finance: {
			received: round2(sum(amounts.map((a) => a.received))),
			committed: round2(sum(amounts.map((a) => a.committed))),
			needed: round2(sum(amounts.map((a) => a.needed))),
			receivedByInstrument: instrumentTotals(records),
			neededByPipelineStatus: neededByPipelineStatus(records).map(({ pipelineStatus, total, percent }) => ({
				pipelineStatus,
				amount: total,
				percent,
			})),
		},
		byMeansOfImplementation: meansOfImplementation(activities).map((entry) => ({
			...entry,
			received: receivedOf(byMeans.get(entry.meansOfImplementation) ?? []),
		})),
		kpiProgress: buildKpiProgress(activities, ownProgress),
	};
};
