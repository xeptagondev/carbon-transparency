import { climateActionColors } from '../Definitions/dashboard.definitions';
import {
  activityStatusSeries,
  amountLabel,
  amountWithPercentLabel,
  countLabel,
  kpiProgressSeries,
} from './donorSummaryCharts';

describe('activityStatusSeries', () => {
  it('has one series per status, "Information not available" included, with 0 for a missing one', () => {
    const { series, colors } = activityStatusSeries(
      [{ Planned: 2, 'Information not available': 1 }, { Ongoing: 3 }],
      (status) => `label ${status}`
    );
    expect(series).toEqual([
      { name: 'label Planned', data: [2, 0] },
      { name: 'label Ongoing', data: [0, 3] },
      { name: 'label Completed', data: [0, 0] },
      { name: 'label Information not available', data: [1, 0] },
    ]);
    expect(colors).toEqual(climateActionColors.status);
  });

  it('adds a status that is not a known one, in a spare colour', () => {
    const { series, colors } = activityStatusSeries([{ Suspended: 4 }], (status) => status);
    expect(series[4]).toEqual({ name: 'Suspended', data: [4] });
    expect(colors[4]).toBe(climateActionColors.statusOther[0]);
  });
});

describe('kpiProgressSeries', () => {
  it('has target met, underway and no progress in that order', () => {
    expect(
      kpiProgressSeries(
        [
          { targetMet: 1, underway: 2, noProgress: 3 },
          { targetMet: 4, underway: 5, noProgress: 6 },
        ],
        { targetMet: 'Met', underway: 'Underway', noProgress: 'None' }
      )
    ).toEqual([
      { name: 'Met', data: [1, 4] },
      { name: 'Underway', data: [2, 5] },
      { name: 'None', data: [3, 6] },
    ]);
  });
});

describe('labels', () => {
  it('are empty for 0', () => {
    expect([countLabel(0), amountLabel(0), amountWithPercentLabel(0, 0)]).toEqual(['', '', '']);
  });

  it('show the count, the amount, and the amount with its share', () => {
    expect(countLabel(7)).toBe('7');
    expect(amountLabel(1500)).toBe('1,500');
    expect(amountWithPercentLabel(1500, 37.5)).toBe('1,500 (37.5%)');
    expect(amountWithPercentLabel(1500, null)).toBe('1,500 (–)');
  });
});
