import { chartPicture } from './chartPicture';
import { ChartPicture, PdfBlock, PdfCard, PdfTable } from './reportPdf.definitions';

const SECTION_TITLES = '.dashboard-section-title, .donor-summary-section';

/** The text as it is shown (each part of a note on its own line). */
const textOf = (element: Element | null | undefined): string =>
  ((element as HTMLElement | null | undefined)?.innerText ?? '').trim();

const readTable = (card: Element): PdfTable | undefined => {
  const rows = Array.from(card.querySelectorAll('.ant-table-tbody tr.ant-table-row'));
  if (rows.length === 0) return undefined;
  return {
    head: Array.from(card.querySelectorAll('.ant-table-thead th')).map(textOf),
    rows: rows.map((row) => Array.from(row.querySelectorAll('td')).map(textOf)),
  };
};

const readCard = async (card: Element, chartStyles: string): Promise<PdfCard> => {
  // One after the other: each picture takes a lot of memory while it is made
  const pictures: ChartPicture[] = [];
  for (const svg of Array.from(card.querySelectorAll<SVGSVGElement>('svg.apexcharts-svg'))) {
    pictures.push(await chartPicture(svg, chartStyles));
  }
  return {
    kind: 'card',
    title: textOf(card.querySelector('.chart-title')),
    pictures,
    statistics: Array.from(card.querySelectorAll('.ant-statistic')).map((statistic) => ({
      label: textOf(
        statistic.querySelector('.ant-statistic-title') ?? card.querySelector('.stat-card-caption')
      ),
      value: textOf(statistic.querySelector('.ant-statistic-content')),
    })),
    table: readTable(card),
    emptyMessage: textOf(card.querySelector('.ant-empty-description')) || undefined,
    note: textOf(card.querySelector('.chart-note')) || undefined,
  };
};

/** The section titles and cards drawn for the PDF, in their order on the page. */
export const readPrintArea = async (area: Element, chartStyles: string): Promise<PdfBlock[]> => {
  const blocks: PdfBlock[] = [];
  const elements = area.querySelectorAll(`${SECTION_TITLES}, .chart-section-card`);
  for (const element of Array.from(elements)) {
    blocks.push(
      element.matches(SECTION_TITLES)
        ? { kind: 'section', title: textOf(element) }
        : await readCard(element, chartStyles)
    );
  }
  return blocks;
};
