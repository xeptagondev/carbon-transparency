import { ActionType } from "../enums/action.enum";
import { isAdaptationFlowType } from "./actionFlow.util";

describe("isAdaptationFlowType", () => {
	it.each([ActionType.ADAPTION, ActionType.CROSSCUT, ActionType.LOSS_AND_DAMAGE])(
		"is true for %s",
		(type) => {
			expect(isAdaptationFlowType(type)).toBe(true);
		}
	);

	it.each([ActionType.MITIGATION, ActionType.TRANSPARENCY, ActionType.OTHER, undefined])(
		"is false for %s",
		(type) => {
			expect(isAdaptationFlowType(type)).toBe(false);
		}
	);
});
