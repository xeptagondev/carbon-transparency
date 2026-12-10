import { round2 } from "../support/support.finance";

export interface ActionInvestmentNeeds {
  exchangeRate?: number | null;
  estimatedInvestmentNeedsUsd?: number | null;
  estimatedInvestmentNeedsVuv?: number | null;
  conditionality?: number | null;
  supportNeededUsd?: number | null;
  supportNeededVuv?: number | null;
}

const isNumber = (value: unknown): boolean =>
  value !== null && value !== undefined && value !== "" && !isNaN(Number(value));

/**
 * TRAN-273: works out the calculated "NDC investment needs" values of an action and sets them on it.
 * Whatever the client sent for the calculated fields is replaced.
 *
 * - Investment needs (VUV) = investment needs (USD) × exchange rate
 * - Support needed (USD)   = investment needs (USD) × conditionality ÷ 100
 * - Support needed (VUV)   = support needed (USD) × exchange rate
 *
 * A value whose inputs are missing is left out (undefined), so a partial update does not
 * overwrite what is stored.
 */
export function applyInvestmentNeeds<T extends ActionInvestmentNeeds>(action: T): T {
  delete action.estimatedInvestmentNeedsVuv;
  delete action.supportNeededUsd;
  delete action.supportNeededVuv;

  const hasUsd = isNumber(action.estimatedInvestmentNeedsUsd);
  const hasRate = isNumber(action.exchangeRate);
  const hasConditionality = isNumber(action.conditionality);

  const usd = Number(action.estimatedInvestmentNeedsUsd);
  const rate = Number(action.exchangeRate);
  const conditionality = Number(action.conditionality);

  if (hasUsd && hasRate) {
    action.estimatedInvestmentNeedsVuv = round2(usd * rate);
  }
  if (hasUsd && hasConditionality) {
    const supportUsd = round2((usd * conditionality) / 100);
    action.supportNeededUsd = supportUsd;
    if (hasRate) {
      action.supportNeededVuv = round2(supportUsd * rate);
    }
  }
  return action;
}

/**
 * Largest amount the investment needs columns hold (numeric(15,2)). A larger value would make the
 * database reject the save with an overflow error, so it is refused first with a clear message.
 */
export const MAX_INVESTMENT_AMOUNT = 9999999999999.99;

/**
 * True when every investment needs value of the action, entered or calculated, fits in its column.
 * Call it after applyInvestmentNeeds, so the calculated VUV amounts are checked too.
 */
export function investmentNeedsWithinLimit(action: ActionInvestmentNeeds): boolean {
  return [
    action.exchangeRate,
    action.estimatedInvestmentNeedsUsd,
    action.estimatedInvestmentNeedsVuv,
    action.supportNeededUsd,
    action.supportNeededVuv,
  ].every((value) => !isNumber(value) || Math.abs(Number(value)) <= MAX_INVESTMENT_AMOUNT);
}
