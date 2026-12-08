import { KpiDetails } from '../Utils/kpiDetails';

export type NewKpiData = KpiDetails & {
  index: number;
  name: string;
  unit: string;
  achieved: number | undefined;
  expected: number;
  additionalInfo?: string;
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
  additionalInfo?: string;
  // on the activity form: a value or information was saved before / was changed on the form
  reported?: boolean;
  touched?: boolean;
};
