import { ActionEntity } from "../entities/action.entity";
import { ActivityEntity } from "../entities/activity.entity";
import { ProgrammeEntity } from "../entities/programme.entity";
import { ProjectEntity } from "../entities/project.entity";
import { SupportEntity } from "../entities/support.entity";
import {
	OTHER_INSTRUMENT_COLUMN,
	RECEIVED_INSTRUMENT_COLUMNS,
	ReceivedInstrumentColumn,
	ReportCurrency,
} from "../enums/generalReport.enum";
import { Sector } from "../enums/sector.enum";
import { FinanceNature, FinancingStatus, SupportDirection } from "../enums/support.enum";
import { round2 } from "../support/support.finance";
import { INFORMATION_NOT_AVAILABLE } from "../util/informationNotAvailable";
import { OTHER_CODES } from "../util/otherSpecify";
import {
	ActionInvestmentNeeds,
	ActionReportRow,
	ActivityReportRow,
	GeneralReportFilter,
	SectorScope,
	SupportAmounts,
	SupportReportRow,
	SupportTotals,
} from "./generalReport.types";
import { inSectorScope } from "./generalReportAccess.util";

/** Records loaded for the General reports (TRAN-279). */
export interface GeneralReportData {
	/** All actions, programmes and projects: their titles are shown whatever their validation. */
	actions: ActionEntity[];
	programmes: ProgrammeEntity[];
	projects: ProjectEntity[];
	/** Validated activities, each with its validated support records. */
	activities: ActivityEntity[];
}

export const toNumber = (value: unknown): number | null =>
	value === null || value === undefined || value === "" ? null : Number(value);

/** The action's investment needs in the chosen currency (stored USD or VUV values). */
export const actionInvestmentNeeds = (
	action: ActionEntity,
	currency: ReportCurrency
): ActionInvestmentNeeds => {
	const usd = currency !== ReportCurrency.VUV;
	return {
		estimatedInvestmentNeeds: toNumber(
			usd ? action.estimatedInvestmentNeedsUsd : action.estimatedInvestmentNeedsVuv
		),
		conditionality: toNumber(action.conditionality),
		supportNeeded: toNumber(usd ? action.supportNeededUsd : action.supportNeededVuv),
		exchangeRate: toNumber(action.exchangeRate),
		internationalSource: action.internationalSource ?? null,
	};
};

/** The parents in an activity's path (action.programme.project, "_" where there is none). */
export const pathParts = (path: string | null | undefined) => {
	const [actionId, programmeId, projectId] = (path ?? "").split(".").map((part) =>
		part && part !== "_" ? part : null
	);
	return { actionId: actionId ?? null, programmeId: programmeId ?? null, projectId: projectId ?? null };
};

type SupportKind = "received" | "committed" | "needed";

/**
 * Needed: support needed. Committed: received support with financing status Committed. Received:
 * received support with financing status Received, or without a status (records saved before the
 * status was required).
 */
export const supportKind = (support: Pick<SupportEntity, "direction" | "financingStatus">): SupportKind => {
	if (support.direction === SupportDirection.NEEDED) return "needed";
	return support.financingStatus === FinancingStatus.COMMITTED ? "committed" : "received";
};

export const instrumentColumn = (instrument: string | null | undefined): ReceivedInstrumentColumn =>
	(RECEIVED_INSTRUMENT_COLUMNS as readonly string[]).includes(instrument ?? "")
		? (instrument as ReceivedInstrumentColumn)
		: OTHER_INSTRUMENT_COLUMN;

/**
 * The amounts of one support record in the chosen currency, using the USD and VUV values stored on
 * the record (converted with its own exchange rate when it was saved). A received international
 * amount goes into its instrument's column; the other columns are N/A (null). A national record has
 * N/A in every instrument column.
 */
export const supportAmounts = (support: SupportEntity, currency: ReportCurrency): SupportAmounts => {
	const usd = currency !== ReportCurrency.VUV;
	const received = toNumber(usd ? support.receivedAmount : support.receivedAmountDomestic);
	const required = toNumber(usd ? support.requiredAmount : support.requiredAmountDomestic);
	const kind = supportKind(support);
	const international = support.financeNature === FinanceNature.INTERNATIONAL;

	const receivedByInstrument = Object.fromEntries(
		RECEIVED_INSTRUMENT_COLUMNS.map((column) => [column, null])
	) as Record<ReceivedInstrumentColumn, number | null>;
	if (kind === "received" && international) {
		receivedByInstrument[instrumentColumn(support.internationalFinancialInstrument)] = received;
	}

	const nationalBudget =
		support.financeNature === FinanceNature.NATIONAL && support.nationallyBudgetSupported
			? toNumber(usd ? support.nationalBudgetTotal : support.nationalBudgetTotalDomestic)
			: null;

	return {
		receivedByInstrument,
		receivedTotal: kind === "received" ? received : null,
		nationalBudgetTotal: nationalBudget,
		committedTotal: kind === "committed" ? received : null,
		needed: kind === "needed" ? required : null,
	};
};

export const supportRow = (support: SupportEntity, currency: ReportCurrency): SupportReportRow => ({
	supportId: support.supportId,
	direction: support.direction,
	financeNature: support.financeNature,
	international: support.financeNature === FinanceNature.INTERNATIONAL,
	internationalSupportChannel: support.internationalSupportChannel ?? null,
	internationalFinancialInstrument: support.internationalFinancialInstrument ?? null,
	nationalFinancialInstrument: support.nationalFinancialInstrument ?? null,
	internationalSource: support.internationalSource ?? [],
	financingStatus: support.financingStatus ?? null,
	pipelineStatus: support.pipelineStatus ?? null,
	pipelineStatusOther: support.pipelineStatusOther ?? null,
	amounts: supportAmounts(support, currency),
});

/**
 * A list of entities as names: a list value, or the user's text when the value is "Other". An
 * "Other" without text is left out, so its internal code never shows in a report.
 */
export const entityNames = (values: string[] | null | undefined, other: string | null | undefined): string[] =>
	(values ?? [])
		.map((value) => (OTHER_CODES.includes(value) ? other?.trim() : value))
		.filter((value): value is string => !!value);

/**
 * How an international source is compared (the donor filter and the donor list): without spaces
 * around it and without regard to case, so "ADB", " ADB " and "adb" are one donor. The list of
 * sources and the filter both use this, so every listed source gives its report.
 */
export const sourceKey = (source: string | null | undefined): string => (source ?? "").trim().toLowerCase();

/** True when one of the record's sources is the wanted one (see sourceKey). */
export const hasSource = (sources: string[] | null | undefined, wanted: string): boolean =>
	(sources ?? []).some((source) => sourceKey(source) === sourceKey(wanted));

/**
 * Implementing entities as one report cell, "A; B", or Information not available when there are none
 * (an "Other" without text counts as none). One helper for every report that shows them.
 */
export const entityCell = (values: string[] | null | undefined, other: string | null | undefined): string => {
	const names = entityNames(values, other);
	return names.length > 0 ? names.join("; ") : INFORMATION_NOT_AVAILABLE;
};

/** Names without duplicates, sorted, so the same list reads the same in every download. */
export const uniqueSorted = (names: string[]): string[] =>
	[...new Set(names)].sort((a, b) => a.localeCompare(b));

const byId = <T>(items: T[], id: (item: T) => string) => new Map(items.map((item) => [id(item), item]));

const matchesType = (type: string | null, filter: GeneralReportFilter) =>
	!filter.types || filter.types.length === 0 || (!!type && filter.types.includes(type));

/**
 * One row per validated activity in the sector scope and filters, with its validated support records.
 * With an international source, only that source's support records are kept, and activities without
 * any are left out.
 */
export const buildActivityRows = (
	data: GeneralReportData,
	filter: GeneralReportFilter,
	scope: SectorScope
): ActivityReportRow[] => {
	const actions = byId(data.actions, (action) => action.actionId);
	const programmes = byId(data.programmes, (programme) => programme.programmeId);
	const projects = byId(data.projects, (project) => project.projectId);

	const rows: ActivityReportRow[] = [];
	for (const activity of data.activities) {
		if (!inSectorScope(activity.sector, scope)) continue;
		const parents = pathParts(activity.path);
		const action = parents.actionId ? actions.get(parents.actionId) : undefined;
		const type = action?.type ?? null;
		if (!matchesType(type, filter)) continue;

		let support = activity.support ?? [];
		if (filter.internationalSource) {
			support = support.filter((record) =>
				hasSource(record.internationalSource, filter.internationalSource)
			);
			if (support.length === 0) continue;
		}

		rows.push({
			activityId: activity.activityId,
			title: activity.title,
			description: activity.description,
			status: activity.status,
			sector: activity.sector ?? null,
			type,
			actionId: parents.actionId,
			actionTitle: action?.title ?? null,
			programmeId: parents.programmeId,
			programmeTitle: parents.programmeId ? programmes.get(parents.programmeId)?.title ?? null : null,
			projectId: parents.projectId,
			projectTitle: parents.projectId ? projects.get(parents.projectId)?.title ?? null : null,
			gipActivityCode: activity.gipActivityCode ?? null,
			gipProjectCode: activity.gipProjectCode ?? null,
			gipNppCode: activity.gipNppCode ?? null,
			additionalFundingProposalNo: activity.additionalFundingProposalNo ?? null,
			projectLocation: activity.projectLocation ?? null,
			nationalImplementingEntity: activity.nationalImplementingEntity ?? [],
			nationalImplementingEntityOther: activity.nationalImplementingEntityOther ?? null,
			internationalImplementingEntity: activity.internationalImplementingEntity ?? [],
			internationalImplementingEntityOther: activity.internationalImplementingEntityOther ?? null,
			recipientEntities: activity.recipientEntities ?? [],
			startYear: activity.startYear ?? null,
			endYear: activity.endYear ?? null,
			expectedTimeFrame: activity.expectedTimeFrame ?? null,
			meansOfImplementation: activity.meansOfImplementation ?? null,
			expectedUseImpactsResults: activity.expectedUseImpactsResults ?? null,
			support: support
				.slice()
				.sort((a, b) => a.supportId.localeCompare(b.supportId))
				.map((record) => supportRow(record, filter.currency)),
		});
	}
	return rows.sort((a, b) => a.activityId.localeCompare(b.activityId));
};

const addTotals = (totals: SupportTotals, amounts: SupportAmounts) => {
	totals.received += amounts.receivedTotal ?? 0;
	totals.committed += amounts.committedTotal ?? 0;
	totals.needed += amounts.needed ?? 0;
};

const roundTotals = (totals: SupportTotals): SupportTotals => ({
	received: round2(totals.received),
	committed: round2(totals.committed),
	needed: round2(totals.needed),
});

/**
 * One row per validated action in the sector scope and type filter, with the number of validated
 * programmes, projects, activities and support records below it (linked directly or through its
 * programmes and projects) and their received, committed and needed totals. What is counted below
 * the action follows the same sector scope as the activity rows, and with an international source
 * only that source's support records and the activities that have one.
 */
export const buildActionRows = (
	data: GeneralReportData,
	filter: GeneralReportFilter,
	scope: SectorScope
): ActionReportRow[] => {
	return data.actions
		.filter((action) => action.validated)
		.filter((action) => inSectorScope(action.sector, scope))
		.filter((action) => matchesType(action.type, filter))
		.sort((a, b) => a.actionId.localeCompare(b.actionId))
		.map((action) => {
			const below = (path: string | null | undefined) => pathParts(path).actionId === action.actionId;
			const inScope = (record: { sector?: Sector | null }) => inSectorScope(record.sector, scope);
			const activities = data.activities
				.filter((activity) => below(activity.path) && inScope(activity))
				.map((activity) => ({
					activity,
					support: (activity.support ?? []).filter(
						(record) =>
							!filter.internationalSource ||
							hasSource(record.internationalSource, filter.internationalSource)
					),
				}))
				.filter(({ support }) => !filter.internationalSource || support.length > 0);
			const support = activities.flatMap((activity) => activity.support);

			const supportTotals: SupportTotals = { received: 0, committed: 0, needed: 0 };
			const internationalSupportTotals: SupportTotals = { received: 0, committed: 0, needed: 0 };
			for (const record of support) {
				const amounts = supportAmounts(record, filter.currency);
				addTotals(supportTotals, amounts);
				if (record.financeNature === FinanceNature.INTERNATIONAL) {
					addTotals(internationalSupportTotals, amounts);
				}
			}

			return {
				actionId: action.actionId,
				title: action.title,
				description: action.description,
				objective: action.objective ?? null,
				type: action.type,
				status: action.status,
				sector: action.sector ?? null,
				subSector: action.subSector ?? null,
				instrumentType: action.instrumentType ?? [],
				startYear: action.startYear ?? null,
				targetYear: action.targetYear ?? null,
				institutionResponsible: action.institutionResponsible ?? null,
				institutionResponsibleOther: action.institutionResponsibleOther ?? null,
				natAnchor: action.natAnchor ?? [],
				natAnchorOther: action.natAnchorOther ?? null,
				ndcReference: action.ndcReference ?? null,
				policyReference: action.policyReference ?? [],
				policyReferenceOther: action.policyReferenceOther ?? null,
				nsdpReference: action.nsdpReference ?? null,
				contributionToSdgs: action.contributionToSdgs ?? [],
				investmentNeeds: actionInvestmentNeeds(action, filter.currency),
				programmeCount: data.programmes.filter(
					(p) => p.validated && p.path === action.actionId && inScope(p)
				).length,
				projectCount: data.projects.filter((p) => p.validated && below(p.path) && inScope(p)).length,
				activityCount: activities.length,
				activityIds: activities.map(({ activity }) => activity.activityId).sort(),
				nationalImplementingEntities: uniqueSorted(
					activities.flatMap(({ activity }) =>
						entityNames(activity.nationalImplementingEntity, activity.nationalImplementingEntityOther)
					)
				),
				internationalImplementingEntities: uniqueSorted(
					activities.flatMap(({ activity }) =>
						entityNames(
							activity.internationalImplementingEntity,
							activity.internationalImplementingEntityOther
						)
					)
				),
				supportCount: support.length,
				supportTotals: roundTotals(supportTotals),
				internationalSupportTotals: roundTotals(internationalSupportTotals),
			};
		});
};
