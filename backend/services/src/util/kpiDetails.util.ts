import { KpiEntity } from "../entities/kpi.entity";
import { KpiDto } from "../dtos/kpi.dto";
import { KpiUpdateDto } from "../dtos/kpi.update.dto";
import { applyOtherText } from "./otherSpecify";

// Copies Type of KPI, baseline and target description from a KPI payload.
// A field left out of the payload stays undefined, so saving does not touch it;
// a field sent as null or empty clears it.
// The typed name (TRAN-296) follows the name, which must already be set on `kpi`: it is saved with
// "Others" and cleared with any other name.
export const applyKpiDetails = (kpi: KpiEntity, dto: KpiDto | KpiUpdateDto): KpiEntity => {
	kpi.nameOther = dto.nameOther;
	applyOtherText(kpi, "name", "nameOther");
	if (dto.kpiType !== undefined) {
		kpi.kpiType = dto.kpiType ?? null;
	}
	if (dto.baseline !== undefined) {
		kpi.baseline = dto.baseline === null ? null : parseFloat(dto.baseline.toFixed(2));
	}
	if (dto.targetDescription !== undefined) {
		const description = dto.targetDescription?.trim();
		kpi.targetDescription = description ? description : null;
	}
	return kpi;
};
