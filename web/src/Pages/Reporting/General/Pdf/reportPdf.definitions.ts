/** Width the charts are drawn at, in pixels (the same as .report-pdf-area in generalReportList.scss). */
export const PRINT_WIDTH = 800;

/** A chart as a picture, with its size on screen in pixels. */
export type ChartPicture = { dataUrl: string; width: number; height: number };

export type PdfStatistic = { label: string; value: string };

export type PdfTable = { head: string[]; rows: string[][] };

/** One card of the screen: a title with its charts, counts or table, and a note. */
export type PdfCard = {
  kind: 'card';
  title: string;
  pictures: ChartPicture[];
  statistics: PdfStatistic[];
  table?: PdfTable;
  /** Shown when there is nothing to draw ("No data available"). */
  emptyMessage?: string;
  note?: string;
};

export type PdfBlock = { kind: 'section'; title: string } | PdfCard;

export type PdfFilterLine = { label: string; value: string };

export type PdfCover = {
  systemName: string;
  title: string;
  /** The date, then the filters used. */
  lines: PdfFilterLine[];
};
