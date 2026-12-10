import { HttpException } from "@nestjs/common";
import { PayloadValidator } from "./payload.validator";
import { KpiDto } from "../dtos/kpi.dto";
import { EntityType, KPIAction } from "../enums/shared.enum";
import { KpiType } from "../enums/kpi.enum";
import { KpiUpdateDto } from "../dtos/kpi.update.dto";
import { KpiEntity } from "../entities/kpi.entity";
import { HelperService } from "../util/helpers.service";

describe("PayloadValidator", () => {
	let validator: PayloadValidator;
	let helperServiceMock: Partial<HelperService>;

	const validKpi = (): KpiDto => {
		const kpi = new KpiDto();
		kpi.name = "S1.1: Share of population with safely managed drinking water";
		kpi.kpiUnit = "percent";
		kpi.creatorType = EntityType.ACTION;
		kpi.expected = 10;
		kpi.kpiType = KpiType.OUTPUT;
		return kpi;
	};

	beforeEach(() => {
		helperServiceMock = {
			formatReqMessagesString: jest.fn((key: string) => key),
		};
		validator = new PayloadValidator(helperServiceMock as HelperService);
	});

	describe("validateKpiPayload", () => {
		it("should accept expected target of 0", () => {
			const kpi = validKpi();
			kpi.expected = 0;
			expect(() => validator.validateKpiPayload(kpi, EntityType.ACTION)).not.toThrow();
		});

		it("should reject missing expected target", () => {
			const kpi = validKpi();
			(kpi as any).expected = undefined;
			expect(() => validator.validateKpiPayload(kpi, EntityType.ACTION)).toThrow(HttpException);
			expect(helperServiceMock.formatReqMessagesString).toHaveBeenCalledWith(
				"kpi.expectedCannotBeNull",
				[]
			);
		});

		it("should reject null expected target", () => {
			const kpi = validKpi();
			(kpi as any).expected = null;
			expect(() => validator.validateKpiPayload(kpi, EntityType.ACTION)).toThrow(HttpException);
		});

		it("should reject expected with more than two decimal places", () => {
			const kpi = validKpi();
			kpi.expected = 1.234;
			expect(() => validator.validateKpiPayload(kpi, EntityType.ACTION)).toThrow(HttpException);
			expect(helperServiceMock.formatReqMessagesString).toHaveBeenCalledWith(
				"kpi.expectCanHaveOnlyTwoDecimals",
				[]
			);
		});
	});

	describe("validateKpiPayload: type, baseline and target description (TRAN-274)", () => {
		const expectMessage = (kpi: KpiDto | KpiUpdateDto, message: string) => {
			expect(() => validator.validateKpiPayload(kpi, EntityType.ACTION)).toThrow(HttpException);
			expect(helperServiceMock.formatReqMessagesString).toHaveBeenCalledWith(message, []);
		};

		const updateKpi = (kpiAction: KPIAction): KpiUpdateDto => {
			const kpi = Object.assign(new KpiUpdateDto(), validKpi());
			kpi.kpiId = 5;
			kpi.kpiAction = kpiAction;
			return kpi;
		};

		it("should accept a KPI with all three fields", () => {
			const kpi = validKpi();
			kpi.kpiType = KpiType.IMPACT;
			kpi.baseline = 12.5;
			kpi.targetDescription = "Close to 100% renewable electricity";
			expect(() => validator.validateKpiPayload(kpi, EntityType.ACTION)).not.toThrow();
		});

		it("should reject a new KPI without a type", () => {
			const kpi = validKpi();
			delete kpi.kpiType;
			expectMessage(kpi, "kpi.kpiTypeCannotBeNull");
		});

		// the saved KPI: created before Type of KPI existed, so without a type
		const savedWithoutType = (): KpiEntity =>
			Object.assign(new KpiEntity(), { kpiId: 5, name: validKpi().name, kpiUnit: "percent", expected: "10.00", kpiType: null, baseline: null, targetDescription: null });
		const typeCheck = (kpi: KpiDto | KpiUpdateDto, stored?: KpiEntity) => () => validator.validateKpiPayload(kpi, EntityType.ACTION, stored);

		it("should accept an existing KPI without a type when it is sent back with its saved values", () => {
			const kpi = updateKpi(KPIAction.NONE);
			delete kpi.kpiType;
			expect(typeCheck(kpi, savedWithoutType())).not.toThrow();
			kpi.kpiType = null;
			kpi.baseline = null;
			kpi.targetDescription = "  ";
			expect(typeCheck(kpi, savedWithoutType())).not.toThrow();
		});

		it("should reject a KPI without a type when there is no saved KPI, whatever kpiAction says", () => {
			for (const action of [KPIAction.NONE, KPIAction.CREATED, KPIAction.UPDATED]) {
				const kpi = updateKpi(action);
				kpi.kpiType = null;
				expect(typeCheck(kpi)).toThrow(HttpException);
			}
			expect(helperServiceMock.formatReqMessagesString).toHaveBeenCalledWith("kpi.kpiTypeCannotBeNull", []);
		});

		it("should reject a change to an existing KPI without a type, even with kpiAction None", () => {
			for (const change of [{ expected: 11 }, { name: "Other KPI" }, { kpiUnit: "ha" }, { baseline: 3 }, { targetDescription: "New text" }]) {
				const kpi = Object.assign(updateKpi(KPIAction.NONE), { kpiType: null }, change);
				expect(typeCheck(kpi, savedWithoutType())).toThrow(HttpException);
			}
		});

		it("should not let a saved type be removed", () => {
			const stored = Object.assign(savedWithoutType(), { kpiType: KpiType.OUTPUT });
			const kpi = Object.assign(updateKpi(KPIAction.NONE), { kpiType: null });
			expect(typeCheck(kpi, stored)).toThrow(HttpException);
			expect(helperServiceMock.formatReqMessagesString).toHaveBeenCalledWith("kpi.kpiTypeCannotBeNull", []);
		});

		it("should reject values with more than two decimals written in exponent form", () => {
			const baseline = validKpi();
			baseline.baseline = 0.0000001; // "1e-7"
			expectMessage(baseline, "kpi.baselineCanHaveOnlyTwoDecimals");
			const expected = validKpi();
			expected.expected = 1e-7;
			expectMessage(expected, "kpi.expectCanHaveOnlyTwoDecimals");
			expect(validator.validateKpiValues(99999999.99)).toBe(true);
			expect(validator.validateKpiValues(0.29)).toBe(true);
			expect(validator.validateKpiValues(Infinity)).toBe(false);
		});

		it("should reject a type outside the list", () => {
			const kpi = validKpi();
			(kpi as any).kpiType = "Output indicator";
			expectMessage(kpi, "kpi.kpiTypeInvalid");
		});

		it("should accept a baseline of 0 and of the column maximum", () => {
			for (const baseline of [0, 99999999.99]) {
				const kpi = validKpi();
				kpi.baseline = baseline;
				expect(() => validator.validateKpiPayload(kpi, EntityType.ACTION)).not.toThrow();
			}
		});

		it("should reject a baseline with more than two decimals or that is not a number", () => {
			for (const baseline of [1.234, "12" as any]) {
				const kpi = validKpi();
				kpi.baseline = baseline;
				expectMessage(kpi, "kpi.baselineCanHaveOnlyTwoDecimals");
			}
		});

		it("should reject a negative or too large baseline", () => {
			for (const baseline of [-1, 100000000]) {
				const kpi = validKpi();
				kpi.baseline = baseline;
				expectMessage(kpi, "kpi.baselineOutOfRange");
			}
		});

		it("should accept a target description of 500 characters and reject 501", () => {
			const kpi = validKpi();
			kpi.targetDescription = "a".repeat(500);
			expect(() => validator.validateKpiPayload(kpi, EntityType.ACTION)).not.toThrow();
			kpi.targetDescription = "a".repeat(501);
			expectMessage(kpi, "kpi.targetDescriptionTooLong");
		});

		it("should reject a target description that is not text", () => {
			const kpi = validKpi();
			(kpi as any).targetDescription = 12;
			expectMessage(kpi, "kpi.targetDescriptionInvalid");
		});
	});

	describe("validateKpiPayload: the name \"Others\" (TRAN-296)", () => {
		const others = (nameOther?: any): KpiDto => Object.assign(validKpi(), { name: "Others", nameOther });
		const fails = (kpi: KpiDto, message: string) => {
			expect(() => validator.validateKpiPayload(kpi, EntityType.ACTION)).toThrow(HttpException);
			expect(helperServiceMock.formatReqMessagesString).toHaveBeenCalledWith(message, []);
		};

		it("needs the typed name", () => {
			for (const text of [undefined, null, "", "   ", 5]) {
				fails(others(text), "kpi.kpiNameOtherRequired");
			}
		});

		it("accepts 250 characters and rejects 251", () => {
			expect(() => validator.validateKpiPayload(others("a".repeat(250)), EntityType.ACTION)).not.toThrow();
			fails(others("a".repeat(251)), "kpi.kpiNameOtherTooLong");
		});

		it("does not ask for it with a listed name", () => {
			expect(() => validator.validateKpiPayload(validKpi(), EntityType.ACTION)).not.toThrow();
		});
	});

	describe("validateAchievementDetails (TRAN-275)", () => {
		const fails = (achieved: any, info: any, message: string) => {
			expect(() => validator.validateAchievementDetails(achieved, info)).toThrow(HttpException);
			expect(helperServiceMock.formatReqMessagesString).toHaveBeenCalledWith(message, []);
		};

		it("accepts empty values, 0, the column maximum and 500 characters", () => {
			for (const [achieved, info] of [[undefined, undefined], [null, null], [0, ""], [99999999.99, "a".repeat(500)], [12.5, "From the survey"]]) {
				expect(() => validator.validateAchievementDetails(achieved, info)).not.toThrow();
			}
		});

		it("rejects more than two decimals, text, negative and too large values", () => {
			fails(1.234, undefined, "kpi.achievedCanHaveOnlyTwoDecimals");
			fails("5", undefined, "kpi.achievedCanHaveOnlyTwoDecimals");
			fails(-1, undefined, "kpi.achievedOutOfRange");
			fails(100000000, undefined, "kpi.achievedOutOfRange");
		});

		it("rejects additional information that is not text or longer than 500 characters", () => {
			fails(1, 5, "kpi.additionalInfoInvalid");
			fails(1, "a".repeat(501), "kpi.additionalInfoTooLong");
		});
	});
});
