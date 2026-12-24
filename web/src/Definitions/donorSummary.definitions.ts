import { KpiProgressData } from './climateActionDashboard.definitions';

/** Shape of POST national/dashboard/donorSummary (TRAN-286), used by the Donor report card (TRAN-291). */
export type DonorSummaryData = {
  source: string;
  activities: {
    total: number;
    byStatus: Record<string, number>;
    bySector: { sector: string; activities: number; byStatus: Record<string, number> }[];
    /** Every type of support, then the activities without an action (notLinked). */
    byType: { type: string; activities: number }[];
  };
  /** The donor's support records only. */
  finance: {
    received: number;
    committed: number;
    needed: number;
    receivedByInstrument: { instrument: string; amount: number }[];
    neededByPipelineStatus: { pipelineStatus: string; amount: number; percent: number | null }[];
  };
  byMeansOfImplementation: {
    meansOfImplementation: string;
    activities: number;
    received: number;
  }[];
  /** The activities' own KPIs only (not those of their action, programme or project). */
  kpiProgress: KpiProgressData;
};
