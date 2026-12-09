import * as XLSX from "xlsx";

/**
 * Excel workbooks for the new General reports (TRAN-281): one sheet per table, each with a title,
 * lines from the report (what a row is, the filters used, the currency), wrapped headings and the
 * rows. The CTF downloads keep their own writer (DataExportService.generateCsvOrExcel).
 */

/** Text for a cell that does not apply to the row, as in the client's sample sheets. */
export const NOT_APPLICABLE = "Not applicable";

export enum ReportColumnType {
	TEXT = "text",
	/** Number with two decimals. */
	AMOUNT = "amount",
	/** Whole number. */
	COUNT = "count",
	/** A fraction (0.95) shown as a percentage (95.00%). */
	PERCENT = "percent",
}

/**
 * A cell: a number, text (also "Not applicable" or "Information not available" in a number column)
 * or empty.
 */
export type ReportCell = string | number | null | undefined;

export interface ReportColumn {
	header: string;
	type?: ReportColumnType;
	/** Width in characters; by default from the column type. */
	width?: number;
}

export interface ReportSheet {
	/** Sheet tab name (Excel allows 31 characters, without : \ / ? * [ ]). */
	name: string;
	title: string;
	/** Lines between the title and the headings, e.g. "Each Row Represents: …" and the filters used. */
	lines?: string[];
	columns: ReportColumn[];
	rows: ReportCell[][];
}

const NUMBER_FORMAT: Record<ReportColumnType, string | undefined> = {
	[ReportColumnType.TEXT]: undefined,
	[ReportColumnType.AMOUNT]: "#,##0.00",
	[ReportColumnType.COUNT]: "#,##0",
	[ReportColumnType.PERCENT]: "0.00%",
};

/** Amount and percentage columns fit "Information not available" (25 characters). */
const DEFAULT_WIDTH: Record<ReportColumnType, number> = {
	[ReportColumnType.TEXT]: 30,
	[ReportColumnType.AMOUNT]: 26,
	[ReportColumnType.COUNT]: 14,
	[ReportColumnType.PERCENT]: 26,
};

/** Excel's text number format; heading cells get it, and the wrap style is added to it on writing. */
const HEADING_FORMAT = "@";

/** A valid, unique sheet tab name. */
export const sheetName = (name: string, taken: string[] = []): string => {
	const base = (name.replace(/[:\\/?*[\]]/g, " ").trim() || "Sheet").slice(0, 31);
	let candidate = base;
	for (let i = 2; taken.includes(candidate); i++) {
		const suffix = ` (${i})`;
		candidate = base.slice(0, 31 - suffix.length) + suffix;
	}
	return candidate;
};

/** Row number (0-based) of the heading row: title, the lines, one empty row. */
export const headingRowIndex = (sheet: Pick<ReportSheet, "lines">) => 1 + (sheet.lines?.length ?? 0) + 1;

const cell = (value: ReportCell, type: ReportColumnType): XLSX.CellObject | undefined => {
	if (value === null || value === undefined || value === "") return undefined;
	if (typeof value === "number" && Number.isFinite(value)) {
		const format = NUMBER_FORMAT[type];
		return format ? { t: "n", v: value, z: format } : { t: "n", v: value };
	}
	return { t: "s", v: String(value) };
};

const worksheet = (sheet: ReportSheet): XLSX.WorkSheet => {
	const ws: XLSX.WorkSheet = {};
	const put = (row: number, col: number, value: XLSX.CellObject | undefined) => {
		if (value) ws[XLSX.utils.encode_cell({ r: row, c: col })] = value;
	};

	put(0, 0, { t: "s", v: sheet.title });
	(sheet.lines ?? []).forEach((line, i) => put(1 + i, 0, { t: "s", v: line }));

	const heading = headingRowIndex(sheet);
	const types = sheet.columns.map((column) => column.type ?? ReportColumnType.TEXT);
	sheet.columns.forEach((column, col) => put(heading, col, { t: "s", v: column.header, z: HEADING_FORMAT }));
	sheet.rows.forEach((row, i) =>
		types.forEach((type, col) => put(heading + 1 + i, col, cell(row[col], type)))
	);

	const lastRow = heading + Math.max(sheet.rows.length, 0);
	ws["!ref"] = XLSX.utils.encode_range({
		s: { r: 0, c: 0 },
		e: { r: lastRow, c: Math.max(sheet.columns.length - 1, 0) },
	});

	const widths = sheet.columns.map((column, col) => column.width ?? DEFAULT_WIDTH[types[col]]);
	ws["!cols"] = widths.map((wch) => ({ wch }));
	// Tall enough for the longest wrapped heading (about 15 points a line).
	const headingLines = Math.max(
		1,
		...sheet.columns.map((column, col) => Math.ceil(column.header.length / Math.max(widths[col] - 2, 1)))
	);
	const rows: XLSX.RowInfo[] = [];
	rows[heading] = { hpt: Math.min(15 * headingLines, 409) };
	ws["!rows"] = rows;
	return ws;
};

export const buildReportWorkbook = (sheets: ReportSheet[]): XLSX.WorkBook => {
	const workbook = XLSX.utils.book_new();
	const names: string[] = [];
	for (const sheet of sheets) {
		const name = sheetName(sheet.name, names);
		names.push(name);
		XLSX.utils.book_append_sheet(workbook, worksheet(sheet), name);
	}
	return workbook;
};

/**
 * Adds wrap text and top alignment to the text-format style (the heading cells). xlsx 0.18
 * (community edition) writes number formats but no cell styles, so the written styles part is
 * edited with its own zip reader and writer.
 */
export const addHeadingWrap = (file: Buffer): Buffer => {
	const zip = XLSX.CFB.read(file, { type: "buffer" });
	const index = zip.FullPaths.findIndex((path) => path.endsWith("xl/styles.xml"));
	if (index === -1) return file;
	const entry = zip.FileIndex[index];
	const styles = Buffer.from(entry.content as Uint8Array).toString("utf8");
	const wrapped = styles.replace(
		/<xf numFmtId="49"([^>]*?)\/>/g,
		'<xf numFmtId="49"$1 applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>'
	);
	if (wrapped === styles) return file;
	entry.content = Buffer.from(wrapped, "utf8");
	entry.size = entry.content.length;
	return Buffer.from(XLSX.CFB.write(zip, { fileType: "zip", type: "buffer" }) as Uint8Array);
};

/** The .xlsx file of the sheets. */
export const writeReportWorkbook = (sheets: ReportSheet[]): Buffer =>
	addHeadingWrap(XLSX.write(buildReportWorkbook(sheets), { type: "buffer", bookType: "xlsx" }) as Buffer);

/** File name as for the CTF downloads: name_YYYY-MM-DD_HH-mm-ss.xlsx. */
export const reportFileName = (name: string, at: Date = new Date()): string => {
	const pad = (value: number) => String(value).padStart(2, "0");
	const date = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
	const time = `${pad(at.getHours())}-${pad(at.getMinutes())}-${pad(at.getSeconds())}`;
	return `${name}_${date}_${time}.xlsx`;
};
