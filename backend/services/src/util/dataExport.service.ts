import { Injectable } from "@nestjs/common";
import * as fs from 'fs';
import { FileHandlerInterface } from '../file-handler/filehandler.interface';
import { ExportFileType } from "../enums/shared.enum";
import { DataExportDto } from "../dtos/data.export.dto";
import * as XLSX from 'xlsx';
import { ReportSheet, exportTimestamp, reportFileName, writeReportWorkbook } from "./reportWorkbook.util";

@Injectable()
export class DataExportService {
  constructor(private fileHandler: FileHandlerInterface,) {

  };

	async generateCsvOrExcel(data: DataExportDto[], headers: string[], fileName: string, fileType: ExportFileType) {

		const formattedDateTime = exportTimestamp();
		const fileExtension = fileType === ExportFileType.CSV ? 'csv' : 'xlsx';
		const outputFileName = `${fileName}_${formattedDateTime}.${fileExtension}`;
	
		if (fileType === ExportFileType.CSV) {
			let csvContent = '';
	
			const refinedData = [];
			refinedData.push(headers);
	
			data.forEach(item => {
				const values = Object.values(item).map(value => (value === undefined || value === null) ? "" : value);
				refinedData.push(values);
			});
	
			refinedData.forEach(row => {
				const rowValues = row.map(value => `"${value}"`).join(',');
				csvContent += rowValues + '\n';
			});
	
			fs.writeFileSync(outputFileName, csvContent);
		} else if (fileType === ExportFileType.XLSX) {
			const worksheetData = [headers, ...data.map(item => Object.values(item).map(value => {
				if (Array.isArray(value)) {
					return value.join('; '); // Convert array to a semicolon-separated string
				}
				return value === undefined || value === null ? "" : value;
			}))];
	
			const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
			const workbook = XLSX.utils.book_new();
			XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');
			XLSX.writeFile(workbook, outputFileName);
		}
	
		const content = fs.readFileSync(outputFileName, { encoding: 'base64' });
		const url = await this.fileHandler.uploadFile('documents/exports/' + outputFileName, content);
	
		console.log('Export completed', 'exports/', url);
		return { url, outputFileName };
	}

	/** An Excel file with one sheet per table, for the new General reports (TRAN-281). */
	async generateReportWorkbook(sheets: ReportSheet[], fileName: string) {
		const outputFileName = reportFileName(fileName);
		const content = writeReportWorkbook(sheets).toString('base64');
		const url = await this.fileHandler.uploadFile('documents/exports/' + outputFileName, content);
		return { url, outputFileName };
	}
}


