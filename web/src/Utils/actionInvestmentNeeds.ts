// TRAN-273: NDC investment needs on the Action form.

/** Exchange rate (VUV per USD) offered on a new action. */
export const DEFAULT_ACTION_EXCHANGE_RATE = 119;

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

const toNumber = (value: unknown): number | undefined => {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }
  const num = parseFloat(String(value));
  return Number.isNaN(num) ? undefined : num;
};

export interface InvestmentNeedsValues {
  estimatedInvestmentNeedsVuv?: number;
  supportNeededUsd?: number;
  supportNeededVuv?: number;
}

/**
 * Calculated values of the section, worked out the same way as on the server:
 * - investment needs (VUV) = investment needs (USD) × exchange rate
 * - support needed (USD)   = investment needs (USD) × conditionality ÷ 100
 * - support needed (VUV)   = support needed (USD) × exchange rate
 * A value stays empty until its inputs are entered.
 */
export const calculateInvestmentNeeds = (
  investmentUsd: unknown,
  conditionality: unknown,
  exchangeRate: unknown
): InvestmentNeedsValues => {
  const usd = toNumber(investmentUsd);
  const cond = toNumber(conditionality);
  const rate = toNumber(exchangeRate);

  const result: InvestmentNeedsValues = {};
  if (usd !== undefined && rate !== undefined) {
    result.estimatedInvestmentNeedsVuv = round2(usd * rate);
  }
  if (usd !== undefined && cond !== undefined) {
    result.supportNeededUsd = round2((usd * cond) / 100);
    if (rate !== undefined) {
      result.supportNeededVuv = round2(result.supportNeededUsd * rate);
    }
  }
  return result;
};

/** "119,000,000.00" for display; empty when there is no value. */
export const formatInvestmentAmount = (value: number | undefined): string =>
  value === undefined
    ? ''
    : new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value);

/** A stored number (decimals come back from the API as strings) as a form value. */
export const investmentNeedsToFormValue = (value: unknown): number | undefined => toNumber(value);

/** A form value as a number for the payload, or undefined when empty. */
export const investmentNeedsToPayload = (value: unknown): number | undefined => toNumber(value);

/** Largest amount the server stores (numeric(15,2)); larger values are refused there too. */
export const MAX_INVESTMENT_AMOUNT = 9999999999999.99;

/** True when the entered values and every amount calculated from them fit within the limit. */
export const investmentNeedsWithinLimit = (
  investmentUsd: unknown,
  conditionality: unknown,
  exchangeRate: unknown
): boolean => {
  const calculated = calculateInvestmentNeeds(investmentUsd, conditionality, exchangeRate);
  return [
    toNumber(investmentUsd),
    toNumber(exchangeRate),
    calculated.estimatedInvestmentNeedsVuv,
    calculated.supportNeededUsd,
    calculated.supportNeededVuv,
  ].every((value) => value === undefined || Math.abs(value) <= MAX_INVESTMENT_AMOUNT);
};
