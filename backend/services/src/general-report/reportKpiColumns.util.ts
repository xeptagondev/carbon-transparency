import { ReportKpi } from "../util/kpiProgress.util";
import { INFORMATION_NOT_AVAILABLE } from "../util/informationNotAvailable";
import { NOT_APPLICABLE, ReportCell, ReportColumn, ReportColumnType } from "../util/reportWorkbook.util";

/**
 * The seven KPI columns of the Donor and Climate action reports (TRAN-284, TRAN-283), each with its
 * heading text key, type, width and the cell it shows. The columns, the cells of a KPI row and the
 * cells of a record without KPIs all come from this one list, so they cannot get out of step.
 *
 * A value never entered says "Information not available"; an achieved value not reported yet stays
 * empty (TRAN-275), so the column stays numeric; a real 0 stays 0.
 */
interface KpiField {
	key: string;
	type?: ReportColumnType;
	width?: number;
	cell: (kpi: ReportKpi) => ReportCell;
}

const orNotAvailable = (value: string | number | null | undefined): ReportCell =>
	value === null || value === undefined || value === "" ? INFORMATION_NOT_AVAILABLE : value;

const KPI_FIELDS: KpiField[] = [
	{ key: "kpiName", width: 30, cell: (kpi) => kpi.name },
	{ key: "kpiUnit", width: 16, cell: (kpi) => kpi.unit },
	{ key: "kpiType", width: 22, cell: (kpi) => orNotAvailable(kpi.kpiType) },
	{ key: "kpiBaseline", type: ReportColumnType.AMOUNT, cell: (kpi) => orNotAvailable(kpi.baseline) },
	{ key: "kpiExpected", type: ReportColumnType.AMOUNT, cell: (kpi) => kpi.expected },
	{ key: "kpiTargetDescription", width: 40, cell: (kpi) => orNotAvailable(kpi.targetDescription) },
	{ key: "kpiAchieved", type: ReportColumnType.AMOUNT, cell: (kpi) => kpi.achieved },
];

/** The KPI columns, with their headings from `text`. */
export const kpiColumns = (text: (key: string) => string): ReportColumn[] =>
	KPI_FIELDS.map((field) => ({ header: text(field.key), type: field.type, width: field.width }));

/** The cells of one KPI row. */
export const kpiCells = (kpi: ReportKpi): ReportCell[] => KPI_FIELDS.map((field) => field.cell(kpi));

/** The KPI cells of a record without KPIs: Not applicable. */
export const noKpiCells = (): ReportCell[] => KPI_FIELDS.map(() => NOT_APPLICABLE);
