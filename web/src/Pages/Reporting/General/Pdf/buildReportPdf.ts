import type { jsPDF as PdfDocument } from 'jspdf';
import { loadPdfFonts } from './pdfFonts';
import { CONTENT_WIDTH, fitPictures, needsNewPage, PAGE, PagePosition } from './pdfLayout';
import { PdfBlock, PdfCard, PdfCover, PRINT_WIDTH } from './reportPdf.definitions';

const FONT = 'Inter';
const COLOURS = { title: '#3a3541', text: '#615d67', note: '#757575', number: '#0468B1' };

/** Millimetres in a point, and the distance between lines as a multiple of the font size. */
const POINT = 0.3528;
const LINE_SPACING = 1.35;

const SECTION_HEIGHT = 11;
const STATISTIC_NUMBER_HEIGHT = 10;
const EMPTY_HEIGHT = 12;
/** Space under a block. */
const BLOCK_GAP = 8;
/** Least space for a table to start on a page: its header and a few rows. */
const TABLE_START_HEIGHT = 35;

type TextStyle = { size: number; colour: string; bold?: boolean };

const STYLES: Record<string, TextStyle> = {
  systemName: { size: 10, colour: COLOURS.text },
  reportTitle: { size: 20, colour: COLOURS.title, bold: true },
  coverLabel: { size: 9.5, colour: COLOURS.title, bold: true },
  coverText: { size: 9.5, colour: COLOURS.text },
  section: { size: 14, colour: COLOURS.title, bold: true },
  cardTitle: { size: 10.5, colour: COLOURS.title, bold: true },
  number: { size: 20, colour: COLOURS.number, bold: true },
  text: { size: 9, colour: COLOURS.text },
  note: { size: 8, colour: COLOURS.note },
};

const lineHeight = (style: TextStyle) => style.size * POINT * LINE_SPACING;

/** The A4 PDF of a report: the cover block, then the blocks in order, with page numbers. */
export const buildReportPdf = async (
  cover: PdfCover,
  blocks: PdfBlock[],
  pageLabel: (page: number, total: number) => string
): Promise<PdfDocument> => {
  // Loaded when the first PDF is made, not with the page
  const [{ jsPDF }, { default: autoTable }, fonts] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    loadPdfFonts(),
  ]);

  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.addFileToVFS('Inter-Regular.ttf', fonts.normal);
  doc.addFont('Inter-Regular.ttf', FONT, 'normal');
  doc.addFileToVFS('Inter-SemiBold.ttf', fonts.bold);
  doc.addFont('Inter-SemiBold.ttf', FONT, 'bold');
  doc.setProperties({ title: cover.title });

  let position: PagePosition = { y: PAGE.top, charts: 0 };

  const newPage = () => {
    doc.addPage();
    position = { y: PAGE.top, charts: 0 };
  };

  const use = (style: TextStyle) => {
    doc.setFont(FONT, style.bold ? 'bold' : 'normal');
    doc.setFontSize(style.size);
    doc.setTextColor(style.colour);
  };

  const linesOf = (text: string, style: TextStyle, width = CONTENT_WIDTH): string[] => {
    use(style);
    return doc.splitTextToSize(text, width);
  };

  const drawLines = (
    lines: string[],
    style: TextStyle,
    x: number,
    y: number,
    align: 'left' | 'center' | 'right' = 'left'
  ) => {
    use(style);
    lines.forEach((line, index) =>
      doc.text(line, x, y + index * lineHeight(style), { baseline: 'top', align })
    );
  };

  /** Writes the lines at the position and moves it below them. */
  const writeLines = (lines: string[], style: TextStyle) => {
    drawLines(lines, style, PAGE.margin, position.y);
    position.y += lines.length * lineHeight(style);
  };

  const drawCover = () => {
    writeLines(linesOf(cover.systemName, STYLES.systemName), STYLES.systemName);
    position.y += 3;
    writeLines(linesOf(cover.title, STYLES.reportTitle), STYLES.reportTitle);
    position.y += 3;

    const labelWidth =
      Math.max(
        ...cover.lines.map(({ label }) => {
          use(STYLES.coverLabel);
          return doc.getTextWidth(label);
        })
      ) + 6;
    cover.lines.forEach(({ label, value }) => {
      const lines = linesOf(value, STYLES.coverText, CONTENT_WIDTH - labelWidth);
      drawLines([label], STYLES.coverLabel, PAGE.margin, position.y);
      drawLines(lines, STYLES.coverText, PAGE.margin + labelWidth, position.y);
      position.y += Math.max(1, lines.length) * lineHeight(STYLES.coverText) + 1;
    });

    position.y += 3;
    doc.setDrawColor('#d9d9d9');
    doc.line(PAGE.margin, position.y, PAGE.width - PAGE.margin, position.y);
    position.y += BLOCK_GAP;
  };

  const drawCard = (card: PdfCard, sectionTitle?: string) => {
    const titleLines = linesOf(card.title, STYLES.cardTitle);
    const noteLines = card.note ? linesOf(card.note, STYLES.note) : [];
    const noteHeight = noteLines.length > 0 ? noteLines.length * lineHeight(STYLES.note) + 2 : 0;
    const headerHeight =
      (sectionTitle ? SECTION_HEIGHT : 0) + titleLines.length * lineHeight(STYLES.cardTitle) + 3;

    const statisticWidth = CONTENT_WIDTH / Math.max(1, card.statistics.length);
    const statistics = card.statistics.map(({ label, value }) => ({
      value,
      labelLines: linesOf(label, STYLES.text, statisticWidth - 6),
    }));
    const statisticsHeight =
      statistics.length > 0
        ? STATISTIC_NUMBER_HEIGHT +
          Math.max(...statistics.map(({ labelLines }) => labelLines.length)) *
            lineHeight(STYLES.text)
        : 0;
    const emptyHeight = card.emptyMessage ? EMPTY_HEIGHT : 0;

    const otherHeight = headerHeight + noteHeight + statisticsHeight + emptyHeight;
    const sizes = fitPictures(card.pictures, PRINT_WIDTH, PAGE.bottom - PAGE.top - otherHeight);
    const picturesHeight = sizes.reduce((sum, { height }) => sum + height, 0);

    const height = card.table ? headerHeight + TABLE_START_HEIGHT : otherHeight + picturesHeight;
    if (needsNewPage(position, { height, charts: card.pictures.length })) newPage();

    if (sectionTitle) {
      drawLines([sectionTitle], STYLES.section, PAGE.margin, position.y);
      position.y += SECTION_HEIGHT;
    }
    writeLines(titleLines, STYLES.cardTitle);
    position.y += 3;

    card.pictures.forEach(({ dataUrl }, index) => {
      const { width, height: pictureHeight } = sizes[index];
      const x = PAGE.margin + (CONTENT_WIDTH - width) / 2;
      doc.addImage(dataUrl, 'PNG', x, position.y, width, pictureHeight, undefined, 'FAST');
      position.y += pictureHeight;
    });
    position.charts += card.pictures.length;

    statistics.forEach(({ value, labelLines }, index) => {
      const centre = PAGE.margin + statisticWidth * (index + 0.5);
      drawLines([value], STYLES.number, centre, position.y, 'center');
      drawLines(labelLines, STYLES.text, centre, position.y + STATISTIC_NUMBER_HEIGHT, 'center');
    });
    position.y += statisticsHeight;

    if (card.emptyMessage) {
      drawLines([card.emptyMessage], STYLES.text, PAGE.width / 2, position.y + 3, 'center');
      position.y += emptyHeight;
    }

    if (card.table) {
      const firstPage = doc.getNumberOfPages();
      autoTable(doc, {
        head: [card.table.head],
        body: card.table.rows,
        startY: position.y,
        margin: {
          top: PAGE.top,
          bottom: PAGE.height - PAGE.bottom,
          left: PAGE.margin,
          right: PAGE.margin,
        },
        theme: 'grid',
        showHead: 'everyPage',
        rowPageBreak: 'avoid',
        styles: {
          font: FONT,
          fontSize: 8,
          cellPadding: 1.8,
          textColor: COLOURS.text,
          lineColor: '#d9d9d9',
          lineWidth: 0.1,
          overflow: 'linebreak',
        },
        headStyles: { fontStyle: 'bold', fillColor: '#f0f0f5', textColor: COLOURS.title },
      });
      position.y = (doc as any).lastAutoTable.finalY;
      if (doc.getNumberOfPages() > firstPage) position.charts = 0;
      if (needsNewPage(position, { height: noteHeight, charts: 0 })) newPage();
    }

    if (noteLines.length > 0) {
      position.y += 2;
      writeLines(noteLines, STYLES.note);
    }
    position.y += BLOCK_GAP;
  };

  drawCover();
  // A section title is drawn with the first card under it, so that it never ends a page
  let sectionTitle: string | undefined;
  blocks.forEach((block) => {
    if (block.kind === 'section') {
      sectionTitle = block.title;
      return;
    }
    drawCard(block, sectionTitle);
    sectionTitle = undefined;
  });

  const total = doc.getNumberOfPages();
  for (let page = 1; page <= total; page++) {
    doc.setPage(page);
    const y = PAGE.height - 12;
    drawLines([cover.title], STYLES.note, PAGE.margin, y);
    drawLines([pageLabel(page, total)], STYLES.note, PAGE.width - PAGE.margin, y, 'right');
  }
  return doc;
};
