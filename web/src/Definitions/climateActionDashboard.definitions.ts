// Shape of POST national/dashboard/overview (TRAN-286), used by the Climate action tab (TRAN-287).

export const NOT_ENTERED = 'notEntered';
export const NOT_LINKED = 'notLinked';

export type OverviewActionListItem = {
  actionId: string;
  title: string;
  sector: string | null;
  type: string;
};

export type OverviewData = {
  totals: { actions: number; activities: number };
  bySector: {
    sector: string;
    actions: Record<string, number>;
    activities: Record<string, number>;
  }[];
  byType: { type: string; actions: number; activities: number }[];
  actionsWithoutActivities: { count: number; actions: OverviewActionListItem[] };
  topActionsByActivities: { actionId: string; title: string; activities: number }[];
  actionsWithoutChildren: OverviewActionListItem[];
  activitiesByMeansOfImplementation: { meansOfImplementation: string; activities: number }[];
};

export type OverviewFilter = {
  types?: string[];
  sectors?: string[];
};

// Shape of POST national/dashboard/kpiProgress (TRAN-286), used by the KPI progress charts (TRAN-289).

export type KpiProgressCounts = { targetMet: number; underway: number; noProgress: number };

/** The progress statuses in the order the charts show them. */
export const KPI_PROGRESS_STATUSES: (keyof KpiProgressCounts)[] = [
  'targetMet',
  'underway',
  'noProgress',
];

export type KpiProgressData = {
  overall: KpiProgressCounts;
  /**
   * How many activities have no KPIs. They are counted under No progress in `overall` and
   * `bySector` (TRAN-297), and under no type of KPI.
   */
  activitiesWithoutKpis: number;
  /** An activity counts under each type of KPI it has. */
  byKpiType: ({ kpiType: string } & KpiProgressCounts)[];
  bySector: ({ sector: string } & KpiProgressCounts)[];
};

export type ApexSeries = { name: string; data: number[] };
