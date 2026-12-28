import { GeneralReport } from '../../../../Enums/report.enum';
import { filterLines, pdfFileName } from './reportPdfText';

const t = (key: string) => key.replace('report:general.', '');

describe('filterLines', () => {
  it('has the currency, types and sectors of the finance report, "All" when none is chosen', () => {
    expect(
      filterLines(GeneralReport.CLIMATE_FINANCE, { currency: 'VUV', sectors: ['A', 'B'] }, t)
    ).toEqual([
      { label: 'filterCurrency', value: 'VUV' },
      { label: 'filterTypeOfSupport', value: 'filterAll' },
      { label: 'filterSector', value: 'A, B' },
    ]);
  });

  it('has no currency for the action report', () => {
    expect(filterLines(GeneralReport.CLIMATE_ACTION, {}, t).map((line) => line.label)).toEqual([
      'filterTypeOfSupport',
      'filterSector',
    ]);
  });

  it('names the own sectors of a restricted user who chose none', () => {
    const sectorOf = (sectors?: string[]) =>
      filterLines(GeneralReport.CLIMATE_ACTION, { sectors }, t, ['A', 'B'])[1].value;
    expect(sectorOf()).toBe('A, B');
    expect(sectorOf(['B'])).toBe('B');
  });

  it('has the source and currency of the donor report', () => {
    expect(
      filterLines(GeneralReport.DONOR, { internationalSource: 'GCF', currency: 'USD' }, t)
    ).toEqual([
      { label: 'filterInternationalSource', value: 'GCF' },
      { label: 'filterCurrency', value: 'USD' },
    ]);
  });
});

describe('pdfFileName', () => {
  it('replaces characters that a file name cannot have', () => {
    expect(pdfFileName('Donor report', 'Australia (DFAT / ACIAR)')).toBe(
      'Donor report - Australia (DFAT - ACIAR).pdf'
    );
    expect(pdfFileName('Climate finance report')).toBe('Climate finance report.pdf');
  });
});
