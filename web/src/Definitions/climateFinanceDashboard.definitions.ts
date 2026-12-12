// Shapes of POST national/dashboard/financeNeeds | financeFlows | financeGaps (TRAN-286),
// used by the Climate finance tab (TRAN-288).

export type FinanceFilter = {
  currency: string;
  types?: string[];
  sectors?: string[];
};

// Needs

export type FinanceNeedsFigures = {
  investmentNeeds: number;
  supportNeeded: number;
  receivedAndCommitted: number;
};

export type FinanceNeedsData = {
  total: FinanceNeedsFigures;
  bySector: ({ sector: string } & FinanceNeedsFigures)[];
  byType: ({ type: string } & FinanceNeedsFigures)[];
  actionsWithoutSupportNeeded: number;
};

// Flows

export type FinanceFlowsData = {
  international: {
    received: number;
    committed: number;
    needed: number;
    receivedPercent: number | null;
    committedPercent: number | null;
    neededPercent: number | null;
  };
  national: { received: number; committed: number; needed: number; nationalBudget: number };
  neededByPipelineStatus: {
    pipelineStatus: string;
    international: number;
    national: number;
    total: number;
    percent: number | null;
  }[];
  receivedAndCommittedByChannel: { channel: string; amount: number }[];
  bySource: { source: string; received: number; committed: number }[];
  receivedByInstrument: { instrument: string; amount: number }[];
  notLinked: { received: number; committed: number; needed: number };
};

// Gaps

export type GapFigures = {
  supportNeeded: number;
  received: number;
  committed: number;
  needed: number;
  /** The funding of each action counted only up to its own need (bar + gap = support needed). */
  withinNeed: { received: number; committed: number; needed: number };
  gap: number;
  overfunded: number;
  receivedAndCommittedPercent: number | null;
};

export type FundingFlags = {
  noReceived: boolean;
  noCommitted: boolean;
  noNeeded: boolean;
};

export type FinanceGapsData = {
  total: GapFigures;
  byType: ({ type: string } & GapFigures)[];
  bySector: ({ sector: string } & GapFigures)[];
  withoutInternationalSupport: {
    noReceived: { actions: number; sectors: number };
    noCommitted: { actions: number; sectors: number };
    noNeeded: { actions: number; sectors: number };
    list: ({
      actionId: string;
      title: string;
      sector: string | null;
      type: string;
    } & FundingFlags)[];
  };
  actionsWithoutSupportNeeded: number;
};
