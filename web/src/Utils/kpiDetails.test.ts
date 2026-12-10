import { KpiType } from '../Enums/kpi.enum';
import {
  achievementForForm,
  achievementFromApi,
  activityKpiPayload,
  parentAchievementPayload,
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
      nameOther: null,
      kpiType: KpiType.IMPACT,
      baseline: null,
      targetDescription: 'text',
    });
    expect(kpiDetailsPayload({ baseline: 0, targetDescription: '   ' })).toEqual({
      nameOther: null,
      kpiType: null,
      baseline: 0,
      targetDescription: null,
    });
  });

  it('sends the typed name only with "Others" (TRAN-296)', () => {
    expect(kpiDetailsPayload({ name: 'Others', nameOther: '  Tanks  ' }).nameOther).toBe('Tanks');
    expect(kpiDetailsPayload({ name: 'Others', nameOther: '   ' }).nameOther).toBeNull();
    expect(kpiDetailsPayload({ name: 'S10.1', nameOther: 'Tanks' }).nameOther).toBeNull();
    expect(kpiDetailsFromApi({ nameOther: 'Tanks' }).nameOther).toBe('Tanks');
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

  describe('activity KPIs (TRAN-275)', () => {
    const apiKpi = {
      achievements: [
        { activityId: 'T00002', achieved: '5.00', additionalInfo: null },
        { activityId: 'T00010', achieved: '12.50', additionalInfo: 'From the survey' },
      ],
    };

    it("reads this activity's achieved value and additional information", () => {
      expect(achievementFromApi(apiKpi, 'T00010')).toEqual({
        achieved: 12.5,
        additionalInfo: 'From the survey',
      });
      expect(achievementFromApi(apiKpi, 'T00099')).toEqual({
        achieved: undefined,
        additionalInfo: undefined,
      });
    });

    it('shows 0 only for an unreported parent KPI, and keeps an empty saved value empty', () => {
      const none = { achieved: undefined, additionalInfo: undefined };
      const infoOnly = { achieved: undefined, additionalInfo: 'Not measured yet' };
      expect(achievementForForm(none, false)).toEqual({ ...none, achieved: 0, reported: false });
      expect(achievementForForm(none, true)).toEqual({ ...none, reported: false });
      expect(achievementForForm(infoOnly, false)).toEqual({ ...infoOnly, reported: true });
      expect(achievementForForm({ achieved: 12.5 }, false)).toMatchObject({
        achieved: 12.5,
        reported: true,
      });

      // saving again does not turn the empty value into 0
      const shown = achievementForForm(infoOnly, false);
      expect(parentAchievementPayload({ id: 3, ...shown }, 'T1')).toEqual({
        kpiId: 3,
        activityId: 'T1',
        achieved: null,
        additionalInfo: 'Not measured yet',
      });
    });

    it('sends an own KPI with an empty achieved value as null and only existing KPIs with an id', () => {
      const base = { name: 'AS1', unit: 'ha', expected: 40, kpiType: KpiType.OUTPUT };
      expect(activityKpiPayload({ ...base, achieved: undefined, additionalInfo: '  ' })).toEqual({
        name: 'AS1',
        kpiUnit: 'ha',
        creatorType: 'activity',
        expected: 40,
        nameOther: null,
        kpiType: KpiType.OUTPUT,
        baseline: null,
        targetDescription: null,
        achieved: null,
        additionalInfo: null,
      });
      expect(
        activityKpiPayload({
          ...base,
          id: 7,
          kpiAction: 'Updated',
          achieved: 0,
          additionalInfo: ' x ',
        })
      ).toMatchObject({ kpiId: 7, kpiAction: 'Updated', achieved: 0, additionalInfo: 'x' });
    });

    it('does not post a parent KPI that was never reported and is still 0', () => {
      expect(parentAchievementPayload({ id: 3, achieved: 0 }, 'T1')).toBeUndefined();
      expect(parentAchievementPayload({ id: 3, achieved: undefined }, 'T1')).toBeUndefined();
    });

    it('posts 0 once reported or changed, a value above 0, and information alone (empty value)', () => {
      const zero = { kpiId: 3, activityId: 'T1', achieved: 0, additionalInfo: null };
      expect(parentAchievementPayload({ id: 3, achieved: 0, reported: true }, 'T1')).toEqual(zero);
      expect(parentAchievementPayload({ id: 3, achieved: 0, touched: true }, 'T1')).toEqual(zero);
      expect(parentAchievementPayload({ id: 3, achieved: 4 }, 'T1')).toMatchObject({ achieved: 4 });
      expect(parentAchievementPayload({ id: 3, additionalInfo: ' Delayed ' }, 'T1')).toEqual({
        kpiId: 3,
        activityId: 'T1',
        achieved: null,
        additionalInfo: 'Delayed',
      });
    });
  });
});
