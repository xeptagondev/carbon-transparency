import { validateSync } from "class-validator";
import { applyInvestmentNeeds, investmentNeedsWithinLimit, MAX_INVESTMENT_AMOUNT } from "./action.investmentNeeds";
import { ActionDto } from "../dtos/action.dto";
import { ActionUpdateDto } from "../dtos/actionUpdate.dto";

describe("NDC investment needs: calculated values", () => {
  it("works out the VUV amounts and the support needed", () => {
    const action: any = applyInvestmentNeeds({
      exchangeRate: 119,
      estimatedInvestmentNeedsUsd: 1000000,
      conditionality: 40,
    });
    expect(action.estimatedInvestmentNeedsVuv).toBe(119000000);
    expect(action.supportNeededUsd).toBe(400000);
    expect(action.supportNeededVuv).toBe(47600000);
  });

  it("replaces calculated values sent by the client", () => {
    const action: any = applyInvestmentNeeds({
      exchangeRate: 100,
      estimatedInvestmentNeedsUsd: 10,
      conditionality: 50,
      estimatedInvestmentNeedsVuv: 1,
      supportNeededUsd: 1,
      supportNeededVuv: 1,
    });
    expect(action.estimatedInvestmentNeedsVuv).toBe(1000);
    expect(action.supportNeededUsd).toBe(5);
    expect(action.supportNeededVuv).toBe(500);
  });

  it("rounds to two decimal places", () => {
    const action: any = applyInvestmentNeeds({
      exchangeRate: 118.37,
      estimatedInvestmentNeedsUsd: 1234.56,
      conditionality: 33.33,
    });
    expect(action.estimatedInvestmentNeedsVuv).toBe(146134.87);
    expect(action.supportNeededUsd).toBe(411.48);
    expect(action.supportNeededVuv).toBe(48706.89);
  });

  it("leaves the calculated values out when the inputs are missing", () => {
    const action: any = applyInvestmentNeeds({ supportNeededUsd: 5 });
    expect(action).not.toHaveProperty("estimatedInvestmentNeedsVuv");
    expect(action).not.toHaveProperty("supportNeededUsd");
    expect(action).not.toHaveProperty("supportNeededVuv");
  });
});

describe.each([
  ["ActionDto", ActionDto],
  ["ActionUpdateDto", ActionUpdateDto],
])("%s: NDC investment needs validation", (_name, Dto) => {
  const errorsFor = (values: Record<string, unknown>, property: string) =>
    validateSync(Object.assign(new Dto(), values)).filter((error) => error.property === property);

  it("requires the exchange rate, investment needs and conditionality, naming the field", () => {
    const rate = errorsFor({}, "exchangeRate");
    const usd = errorsFor({}, "estimatedInvestmentNeedsUsd");
    const conditionality = errorsFor({}, "conditionality");
    expect(Object.values(rate[0].constraints).join()).toContain("Exchange Rate (USD/VUV)");
    expect(Object.values(usd[0].constraints).join()).toContain("Estimated Investment Needs (USD)");
    expect(Object.values(conditionality[0].constraints).join()).toContain("Conditionality (%)");
  });

  it("blocks conditionality outside 0 to 100", () => {
    expect(errorsFor({ conditionality: -1 }, "conditionality")).not.toHaveLength(0);
    expect(errorsFor({ conditionality: 100.01 }, "conditionality")).not.toHaveLength(0);
    expect(errorsFor({ conditionality: 0 }, "conditionality")).toHaveLength(0);
    expect(errorsFor({ conditionality: 100 }, "conditionality")).toHaveLength(0);
  });

  it("blocks a negative investment amount and accepts 0", () => {
    expect(errorsFor({ estimatedInvestmentNeedsUsd: -5 }, "estimatedInvestmentNeedsUsd")).not.toHaveLength(0);
    expect(errorsFor({ estimatedInvestmentNeedsUsd: 0 }, "estimatedInvestmentNeedsUsd")).toHaveLength(0);
  });

  it("requires a positive exchange rate", () => {
    expect(errorsFor({ exchangeRate: 0 }, "exchangeRate")).not.toHaveLength(0);
    expect(errorsFor({ exchangeRate: 119 }, "exchangeRate")).toHaveLength(0);
  });

  it("does not require the international source", () => {
    expect(errorsFor({}, "internationalSource")).toHaveLength(0);
    expect(errorsFor({ internationalSource: "GCF" }, "internationalSource")).toHaveLength(0);
  });
});

describe("NDC investment needs: amount limit", () => {
  it("accepts amounts that fit in the columns", () => {
    const action = applyInvestmentNeeds({
      exchangeRate: 119,
      estimatedInvestmentNeedsUsd: 80000000000,
      conditionality: 100,
    });
    expect(investmentNeedsWithinLimit(action)).toBe(true);
  });

  it("refuses an entered amount that does not fit", () => {
    expect(
      investmentNeedsWithinLimit({ exchangeRate: 1, estimatedInvestmentNeedsUsd: MAX_INVESTMENT_AMOUNT + 1, conditionality: 0 })
    ).toBe(false);
  });

  it("refuses a calculated VUV amount that does not fit, though the USD amount does", () => {
    // USD 90 billion at 119 VUV per USD is about 10.7 trillion VUV
    const action = applyInvestmentNeeds({
      exchangeRate: 119,
      estimatedInvestmentNeedsUsd: 90000000000,
      conditionality: 10,
    });
    expect(investmentNeedsWithinLimit(action)).toBe(false);
  });

  it("ignores values that are not entered", () => {
    expect(investmentNeedsWithinLimit({})).toBe(true);
  });
});
