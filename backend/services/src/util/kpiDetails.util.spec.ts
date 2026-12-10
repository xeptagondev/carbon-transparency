import { KpiEntity } from "../entities/kpi.entity";
import { KpiUpdateDto } from "../dtos/kpi.update.dto";
import { KpiType } from "../enums/kpi.enum";
import { applyKpiDetails } from "./kpiDetails.util";

describe("applyKpiDetails", () => {
	it("copies type, rounded baseline and trimmed target description", () => {
		const dto = Object.assign(new KpiUpdateDto(), {
			kpiType: KpiType.OUTCOME,
			baseline: 10.5,
			targetDescription: "  At least 17% of important biodiversity areas  ",
		});
		const kpi = applyKpiDetails(new KpiEntity(), dto);
		expect(kpi.kpiType).toBe(KpiType.OUTCOME);
		expect(kpi.baseline).toBe(10.5);
		expect(kpi.targetDescription).toBe("At least 17% of important biodiversity areas");
	});

	it("clears fields sent as null or empty", () => {
		const dto = Object.assign(new KpiUpdateDto(), { kpiType: null, baseline: null, targetDescription: "  " });
		const kpi = applyKpiDetails(new KpiEntity(), dto);
		expect(kpi.kpiType).toBeNull();
		expect(kpi.baseline).toBeNull();
		expect(kpi.targetDescription).toBeNull();
	});

	it("keeps the typed name with \"Others\", trimmed, and clears it with a listed name (TRAN-296)", () => {
		const saved = (name: string, nameOther?: string) =>
			applyKpiDetails(
				Object.assign(new KpiEntity(), { name }),
				Object.assign(new KpiUpdateDto(), { name, nameOther })
			).nameOther;
		expect(saved("Others", "  Rainwater tanks  ")).toBe("Rainwater tanks");
		expect(saved("S10.3: Renewable energy capacity installed", "Rainwater tanks")).toBeNull();
		expect(saved("S10.3: Renewable energy capacity installed")).toBeNull();
	});

	it("leaves fields that are not in the payload untouched, so saving keeps them", () => {
		const kpi = applyKpiDetails(new KpiEntity(), new KpiUpdateDto());
		expect(kpi.kpiType).toBeUndefined();
		expect(kpi.baseline).toBeUndefined();
		expect(kpi.targetDescription).toBeUndefined();
	});
});
