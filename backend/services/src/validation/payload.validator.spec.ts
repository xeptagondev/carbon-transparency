import { HttpException } from "@nestjs/common";
import { PayloadValidator } from "./payload.validator";
import { KpiDto } from "../dtos/kpi.dto";
import { EntityType, KPIAction } from "../enums/shared.enum";
import { KpiType } from "../enums/kpi.enum";
import { KpiUpdateDto } from "../dtos/kpi.update.dto";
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

		it("should reject a KPI added or changed on update without a type", () => {
			for (const action of [KPIAction.CREATED, KPIAction.UPDATED]) {
				const kpi = updateKpi(action);
				kpi.kpiType = null;
				expectMessage(kpi, "kpi.kpiTypeCannotBeNull");
			}
		});

		it("should accept an unchanged existing KPI without a type", () => {
			const kpi = updateKpi(KPIAction.NONE);
			delete kpi.kpiType;
			expect(() => validator.validateKpiPayload(kpi, EntityType.ACTION)).not.toThrow();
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
