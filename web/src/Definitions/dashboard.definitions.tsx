export type ChartData = {
  chartId: 1 | 2 | 3 | 4 | 5 | 6;
  categories: string[];
  values: number[];
  chartTitle: string;
  chartDescription: string;
  lastUpdatedTime: number;
};

export type DashboardActionItem = {
  key: number;
  actionId: number;
  title: string;
  actionType: string;
  affectedSectors: string[];
  financeNeeded: number;
  financeReceived: number;
  status: string;
  nationalImplementingEntity: string[];
};

export const chartColorMappings = {
  sectors: [
    '#16B1FF',
    '#0468B1',
    '#FF9FDE',
    '#7FEABF',
    '#FFD086',
    '#C1867B',
    '#FF8183',
    '#B7A4FE',
    '#6B8E23',
    '#B44DD3',
    '#2E8B57',
    '#4682B4',
    '#D2691E',
    '#708090',
    '#9370DB',
    '#20B2AA',
    '#CD5C5C',
    '#F4A460',
    '#5F9EA0',
    '#BC8F8F',
    '#6495ED',
    '#DA70D6',
    '#3CB371',
    '#778899',
    '#E9967A',
    '#87CEEB',
  ],
  finance: ['#FF8183', '#16B1FF'],
  support: ['#FF8183', '#16B1FF'],
};

/** Colours of the Climate action tab charts (TRAN-287). "Information not available" is the grey, last status. */
export const climateActionColors = {
  actions: '#0468B1',
  activities: '#16B1FF',
  status: ['#16B1FF', '#7FEABF', '#FFD086', '#B0B7C3'],
  // For a status that is not one of the known ones: never the grey of "Information not available"
  statusOther: ['#B7A4FE', '#FF8A8A', '#5BC0BE', '#E5A8F0'],
  topActions: '#0468B1',
  means: '#B7A4FE',
};

/** Colours of the KPI progress charts (TRAN-289): target met, underway, no progress. */
export const kpiProgressColors = ['#7FEABF', '#FFD086', '#FF8183'];

/** Colours of the Climate finance tab charts (TRAN-288). */
export const climateFinanceColors = {
  investmentNeeds: '#0468B1',
  supportNeeded: '#16B1FF',
  receivedAndCommitted: '#7FEABF',
  received: '#7FEABF',
  committed: '#16B1FF',
  needed: '#FFD086',
  gap: '#FF8183',
  aboveNeed: '#B7A4FE',
  pipeline: '#0468B1',
  gapRank: '#FF8183',
};
