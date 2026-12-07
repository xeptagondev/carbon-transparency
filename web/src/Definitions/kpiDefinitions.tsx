import { KpiDetails } from '../Utils/kpiDetails';

export type NewKpiData = KpiDetails & {
  index: number;
  name: string;
  unit: string;
  achieved: undefined;
  expected: number;
};

export type CreatedKpiData = KpiDetails & {
  index: number;
  creator: string;
  id: number;
  name: string;
  unit: string;
  achieved: number;
  expected: number;
  kpiAction: string;
};
