import { KpiType } from '../Enums/kpi.enum';
import {
  isValidKpiBaseline,
  kpiDetailsFromApi,
  kpiDetailsPayload,
  parseKpiInput,
} from './kpiDetails';

describe('kpiDetails', () => {
  it('reads the three fields from the API, with decimals sent as text', () => {
    expect(
      kpiDetailsFromApi({
        kpiType: 'Outcome',
        baseline: '12.50',
        targetDescription: 'Close to 100%',
      })
    ).toEqual({ kpiType: KpiType.OUTCOME, baseline: 12.5, targetDescription: 'Close to 100%' });
  });

  it('reads a KPI created before the fields existed as empty', () => {
    expect(kpiDetailsFromApi({ kpiType: null, baseline: null, targetDescription: null })).toEqual({
      kpiType: undefined,
      baseline: undefined,
      targetDescription: undefined,
    });
  });

  it('sends empty fields as null and trims the description', () => {
    expect(kpiDetailsPayload({ kpiType: KpiType.IMPACT, targetDescription: '  text  ' })).toEqual({
      kpiType: KpiType.IMPACT,
      baseline: null,
      targetDescription: 'text',
    });
    expect(kpiDetailsPayload({ baseline: 0, targetDescription: '   ' })).toEqual({
      kpiType: null,
      baseline: 0,
      targetDescription: null,
    });
  });

  it('parses typed values', () => {
    expect(parseKpiInput('expected', '3.5')).toBe(3.5);
    expect(parseKpiInput('baseline', '7.25')).toBe(7.25);
    expect(parseKpiInput('baseline', '')).toBeUndefined();
    expect(parseKpiInput('kpiType', KpiType.OUTPUT)).toBe(KpiType.OUTPUT);
  });

  it('accepts an empty baseline or a number from 0 to 99,999,999.99 with two decimals', () => {
    ['', undefined, null, '0', '12.5', '99999999.99', 10].forEach((value) =>
      expect(isValidKpiBaseline(value)).toBe(true)
    );
    ['-1', '1.234', '100000000', 'abc'].forEach((value) =>
      expect(isValidKpiBaseline(value)).toBe(false)
    );
  });
});
