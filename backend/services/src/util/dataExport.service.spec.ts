import * as XLSX from "xlsx";
import { FileHandlerInterface } from "../file-handler/filehandler.interface";
import { DataExportService } from "./dataExport.service";
import { ReportColumnType } from "./reportWorkbook.util";

describe("DataExportService.generateReportWorkbook (TRAN-281)", () => {
	it("uploads the workbook under documents/exports and returns its link and file name", async () => {
		const fileHandler = { uploadFile: jest.fn().mockResolvedValue("https://files/x.xlsx"), getUrl: jest.fn() };
		const service = new DataExportService(fileHandler as unknown as FileHandlerInterface);

		const result = await service.generateReportWorkbook(
			[
				{ name: "Table 1", title: "Table 1", columns: [{ header: "A" }], rows: [["x"]] },
				{
					name: "Table 2",
					title: "Table 2",
					columns: [{ header: "B", type: ReportColumnType.AMOUNT }],
					rows: [[1.5]],
				},
			],
			"Climate finance report"
		);

		expect(result.url).toBe("https://files/x.xlsx");
		expect(result.outputFileName).toMatch(/^Climate finance report_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.xlsx$/);
		const [path, content] = fileHandler.uploadFile.mock.calls[0];
		expect(path).toBe("documents/exports/" + result.outputFileName);
		const workbook = XLSX.read(Buffer.from(content, "base64"), { type: "buffer" });
		expect(workbook.SheetNames).toEqual(["Table 1", "Table 2"]);
	});
});
