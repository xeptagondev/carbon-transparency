import * as XLSX from "xlsx";
import {
	NOT_APPLICABLE,
	ReportColumnType,
	ReportSheet,
	exportDate,
	exportTimestamp,
	headingRowIndex,
	reportFileName,
	sheetName,
	writeReportWorkbook,
} from "./reportWorkbook.util";

const sheets: ReportSheet[] = [
	{
		name: "Table 1",
		title: "Table 1: Climate Finance Needs",
		lines: ["Each Row Represents: Action Level Data", "Currency: USD · Downloaded: 2026-12-08 23:30"],
		columns: [
			{ header: "Action ID" },
			{ header: "Estimated investment needs (USD)", type: ReportColumnType.AMOUNT },
			{ header: "Conditionality (%)", type: ReportColumnType.PERCENT },
			{ header: "Total number of activities linked to the action", type: ReportColumnType.COUNT },
			{
				header:
					"Total value of support linked to the action - Received (Note: This value is not comparable to " +
					"the Estimated Investment Needs or Support Needed values)",
				type: ReportColumnType.AMOUNT,
			},
		],
		rows: [
			["A1", 1000.5, 0.95, 3, 10.1],
			["A2", "Information not available", "Information not available", 0, 20.2],
			["A3", 0, 1, 1, null],
		],
	},
	{
		name: "Table 2",
		title: "Table 2: Climate Finance Flows",
		columns: [
			{ header: "Activity ID" },
			{ header: "Amount Received – Grant", type: ReportColumnType.AMOUNT },
		],
		rows: [
			["T1", NOT_APPLICABLE],
			["T2", 5],
		],
	},
];

describe("writeReportWorkbook (TRAN-281)", () => {
	const file = writeReportWorkbook(sheets);
	const workbook = XLSX.read(file, { type: "buffer", cellNF: true });
	const table1 = workbook.Sheets["Table 1"];
	const at = (sheet: XLSX.WorkSheet, row: number, col: number) =>
		sheet[XLSX.utils.encode_cell({ r: row, c: col })];
	const heading = headingRowIndex(sheets[0]);

	it("one sheet per table, each with its title, lines and headings", () => {
		expect(workbook.SheetNames).toEqual(["Table 1", "Table 2"]);
		expect(at(table1, 0, 0).v).toBe("Table 1: Climate Finance Needs");
		expect(at(table1, 1, 0).v).toBe("Each Row Represents: Action Level Data");
		expect(at(table1, 2, 0).v).toBe("Currency: USD · Downloaded: 2026-12-08 23:30");
		expect(heading).toBe(4);
		expect(at(table1, heading, 0).v).toBe("Action ID");
		expect(at(workbook.Sheets["Table 2"], headingRowIndex(sheets[1]), 1).v).toBe("Amount Received – Grant");
	});

	it("amounts are numbers with two decimals, so SUM adds them; counts whole numbers", () => {
		const amount = at(table1, heading + 1, 1);
		expect(amount).toMatchObject({ t: "n", v: 1000.5, z: "#,##0.00" });
		expect(at(table1, heading + 3, 1)).toMatchObject({ t: "n", v: 0 });
		expect(at(table1, heading + 1, 3)).toMatchObject({ t: "n", v: 3, z: "#,##0" });
		const received = [1, 2].map((i) => at(table1, heading + i, 4).v as number);
		expect(received.reduce((a, b) => a + b, 0)).toBeCloseTo(30.3);
	});

	it("percentages are fractions with a percentage format (0.95 shows as 95.00%)", () => {
		expect(at(table1, heading + 1, 2)).toMatchObject({ t: "n", v: 0.95, z: "0.00%" });
	});

	it("'Not applicable' and 'Information not available' are text; empty stays empty", () => {
		expect(at(table1, heading + 2, 1)).toMatchObject({ t: "s", v: "Information not available" });
		expect(at(workbook.Sheets["Table 2"], headingRowIndex(sheets[1]) + 1, 1)).toMatchObject({
			t: "s",
			v: NOT_APPLICABLE,
		});
		expect(at(table1, heading + 3, 4)).toBeUndefined();
	});

	it("the heading cells wrap (styles written into the file) and the heading row is taller", () => {
		const zip = XLSX.CFB.read(file, { type: "buffer" });
		const part = (name: string) =>
			Buffer.from(zip.FileIndex[zip.FullPaths.findIndex((path) => path.endsWith(name))].content as Uint8Array)
				.toString("utf8");
		const styles = part("xl/styles.xml");
		expect(styles).toContain('<alignment wrapText="1" vertical="top"/>');
		const xfs = styles.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/)[1].match(/<xf [\s\S]*?(\/>|<\/xf>)/g);
		const wrapIndex = xfs.findIndex((xf) => xf.includes("wrapText"));
		const sheetXml = part("xl/worksheets/sheet1.xml");
		expect(sheetXml).toContain(`<c r="A5" s="${wrapIndex}"`);
		expect(sheetXml).not.toContain(`<c r="A6" s="${wrapIndex}"`);
		const headingRow = sheetXml.match(/<row r="5"[^>]*>/)[0];
		expect(headingRow).toContain('customHeight="1"');
		expect(Number(headingRow.match(/ht="([\d.]+)"/)[1])).toBeGreaterThan(15);
	});
});

describe("numbers that arrive as text or are not finite", () => {
	const columns = [
		{ header: "Id" },
		{ header: "Amount", type: ReportColumnType.AMOUNT },
		{ header: "Share", type: ReportColumnType.PERCENT },
	];
	const written = (rows: ReportSheet["rows"]) =>
		XLSX.read(writeReportWorkbook([{ name: "T", title: "T", columns, rows }]), { type: "buffer", cellNF: true })
			.Sheets["T"];
	const at = (sheet: XLSX.WorkSheet, row: number, col: number) =>
		sheet[XLSX.utils.encode_cell({ r: row, c: col })];

	it("numeric strings (PostgreSQL numeric values) in number columns are written as numbers", () => {
		const sheet = written([["a", "1234.50", "0.95"], ["b", "10", ".5"]]);
		expect(at(sheet, 3, 1)).toMatchObject({ t: "n", v: 1234.5, z: "#,##0.00" });
		expect(at(sheet, 3, 2)).toMatchObject({ t: "n", v: 0.95, z: "0.00%" });
		expect(at(sheet, 4, 2)).toMatchObject({ t: "n", v: 0.5 });
		const sum = [3, 4].reduce((total, row) => total + (at(sheet, row, 1).v as number), 0);
		expect(sum).toBe(1244.5);
	});

	it("text in number columns and numeric strings in text columns stay text", () => {
		const sheet = written([["1000", "Information not available", NOT_APPLICABLE], ["1e5", "12abc", "NaN"]]);
		expect(at(sheet, 3, 0)).toMatchObject({ t: "s", v: "1000" });
		expect(at(sheet, 3, 1)).toMatchObject({ t: "s", v: "Information not available" });
		expect(at(sheet, 3, 2)).toMatchObject({ t: "s", v: NOT_APPLICABLE });
		expect(at(sheet, 4, 1)).toMatchObject({ t: "s", v: "12abc" });
		expect(at(sheet, 4, 2)).toMatchObject({ t: "s", v: "NaN" });
	});

	it("NaN and Infinity are left empty, not written as text", () => {
		const sheet = written([["a", NaN, Infinity], ["b", -Infinity, 0]]);
		expect(at(sheet, 3, 1)).toBeUndefined();
		expect(at(sheet, 3, 2)).toBeUndefined();
		expect(at(sheet, 4, 1)).toBeUndefined();
		expect(at(sheet, 4, 2)).toMatchObject({ t: "n", v: 0 });
	});
});

describe("sheetName", () => {
	it("removes characters Excel refuses, keeps 31 characters, and makes names unique", () => {
		expect(sheetName("Table 1: Needs / flows?")).toBe("Table 1  Needs   flows");
		expect(sheetName("x".repeat(40))).toHaveLength(31);
		expect(sheetName("Table 1", ["Table 1"])).toBe("Table 1 (2)");
	});

	it("treats names that differ only in case as the same name", () => {
		expect(sheetName("TABLE 1", ["Table 1"])).toBe("TABLE 1 (2)");
		expect(sheetName("table 1", ["Table 1", "TABLE 1 (2)", "Table 1 (3)"])).toBe("table 1 (4)");
		const long = "A".repeat(40);
		const first = sheetName(long);
		const second = sheetName(long.toLowerCase(), [first]);
		expect(second.toLowerCase()).not.toBe(first.toLowerCase());
		expect(second.length).toBeLessThanOrEqual(31);
	});

	it("drops apostrophes at the ends, avoids the reserved name History, and re-trims after cutting", () => {
		expect(sheetName("'Table 1'")).toBe("Table 1");
		expect(sheetName("History")).toBe("History sheet");
		expect(sheetName("history")).toBe("history sheet");
		expect(sheetName(`${"x".repeat(30)} yz`)).toBe("x".repeat(30));
		expect(sheetName("   ")).toBe("Sheet");
	});

	it("the workbook is written when two tables have names that differ only in case", () => {
		const two: ReportSheet[] = [
			{ name: "Table 1", title: "a", columns: [{ header: "H" }], rows: [] },
			{ name: "TABLE 1", title: "b", columns: [{ header: "H" }], rows: [] },
		];
		const workbook = XLSX.read(writeReportWorkbook(two), { type: "buffer" });
		expect(workbook.SheetNames).toEqual(["Table 1", "TABLE 1 (2)"]);
	});
});

describe("reportFileName", () => {
	it("name plus date and time, as the CTF downloads", () => {
		expect(reportFileName("Climate finance report", new Date(2026, 11, 8, 9, 5, 7))).toBe(
			"Climate finance report_2026-12-08_09-05-07.xlsx"
		);
	});

	it("keeps the file in the exports folder: no separators, no '..', no characters that break the address", () => {
		const at = new Date(2026, 11, 8, 9, 5, 7);
		expect(reportFileName("Finance/Needs", at)).toBe("Finance_Needs_2026-12-08_09-05-07.xlsx");
		expect(reportFileName("../../x", at)).toBe("x_2026-12-08_09-05-07.xlsx");
		expect(reportFileName("a\\b#c?d%e", at)).toBe("a_b_c_d_e_2026-12-08_09-05-07.xlsx");
		expect(reportFileName("///", at)).toBe("report_2026-12-08_09-05-07.xlsx");
	});

	it("the date is the local date (the one in the file name), not the UTC date", () => {
		const at = new Date(2026, 11, 10, 0, 30, 0);
		expect(exportDate(at)).toBe("2026-12-10");
		expect(reportFileName("x", at)).toContain("x_2026-12-10_");
	});

	it("uses the same timestamp as the CTF downloads", () => {
		const at = new Date(2026, 11, 8, 9, 5, 7);
		expect(exportTimestamp(at)).toBe("2026-12-08_09-05-07");
	});
});
