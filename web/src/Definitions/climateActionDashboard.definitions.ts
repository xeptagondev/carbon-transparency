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

export type ApexSeries = { name: string; data: number[] };
