import {
  calculateInvestmentNeeds,
  formatInvestmentAmount,
  investmentNeedsToPayload,
} from './actionInvestmentNeeds';

describe('NDC investment needs on the Action form', () => {
  it('works out the acceptance criteria example', () => {
    const values = calculateInvestmentNeeds(1000000, 40, 119);
    expect(values.estimatedInvestmentNeedsVuv).toBe(119000000);
    expect(values.supportNeededUsd).toBe(400000);
    expect(values.supportNeededVuv).toBe(47600000);
    expect(formatInvestmentAmount(values.estimatedInvestmentNeedsVuv)).toBe('119,000,000.00');
  });

  it('accepts typed text values', () => {
    const values = calculateInvestmentNeeds('1000000', '40', '119');
    expect(values.supportNeededVuv).toBe(47600000);
  });

  it('leaves a value empty until its inputs are entered', () => {
    expect(calculateInvestmentNeeds(1000, undefined, 119)).toEqual({
      estimatedInvestmentNeedsVuv: 119000,
    });
    expect(calculateInvestmentNeeds(1000, 50, '')).toEqual({ supportNeededUsd: 500 });
    expect(calculateInvestmentNeeds(undefined, 50, 119)).toEqual({});
    expect(formatInvestmentAmount(undefined)).toBe('');
  });

  it('turns empty form values into undefined in the payload', () => {
    expect(investmentNeedsToPayload('')).toBeUndefined();
    expect(investmentNeedsToPayload('12.5')).toBe(12.5);
    expect(investmentNeedsToPayload(0)).toBe(0);
  });
});
