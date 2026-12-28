import { GeneralReportFilter } from '../../../../Definitions/generalReport.definitions';
import { GeneralReport } from '../../../../Enums/report.enum';
import { PdfFilterLine } from './reportPdf.definitions';

export type Translate = (key: string, options?: Record<string, unknown>) => string;

export const reportTitle = (report: GeneralReport, t: Translate): string =>
  ({
    [GeneralReport.CLIMATE_FINANCE]: t('report:general.climateFinanceTitle'),
    [GeneralReport.CLIMATE_ACTION]: t('report:general.climateActionTitle'),
    [GeneralReport.DONOR]: t('report:general.donorTitle'),
  }[report]);

/**
 * The filters of the report for the cover block. `ownSectors` are the sectors of a sector-restricted
 * user: without a chosen sector the report has only those, not all of them.
 */
export const filterLines = (
  report: GeneralReport,
  filter: GeneralReportFilter,
  t: Translate,
  ownSectors?: string[]
): PdfFilterLine[] => {
  const list = (values?: string[]) =>
    values && values.length > 0 ? values.join(', ') : t('report:general.filterAll');
  const currency = { label: t('report:general.filterCurrency'), value: filter.currency ?? '' };

  if (report === GeneralReport.DONOR) {
    return [
      {
        label: t('report:general.filterInternationalSource'),
        value: filter.internationalSource ?? '',
      },
      currency,
    ];
  }

  const chosenSectors = filter.sectors?.length ? filter.sectors : ownSectors;
  return [
    ...(report === GeneralReport.CLIMATE_FINANCE ? [currency] : []),
    { label: t('report:general.filterTypeOfSupport'), value: list(filter.types) },
    { label: t('report:general.filterSector'), value: list(chosenSectors) },
  ];
};

/** The name of the Excel file, with characters that a file name cannot have replaced. */
export const pdfFileName = (title: string, source?: string): string =>
  `${(source ? `${title} - ${source}` : title).replace(/[\\/:*?"<>|]/g, '-')}.pdf`;
