import { calculateIntelliSokoScenarioFee } from './intelliSokoBilling';

describe('calculateIntelliSokoScenarioFee', () => {
  it('charges the configured trial fee without scaling it', () => {
    expect(calculateIntelliSokoScenarioFee(20)).toBe(20);
    expect(calculateIntelliSokoScenarioFee(15.99)).toBe(15.99);
    expect(calculateIntelliSokoScenarioFee(0.4)).toBe(0.4);
    expect(calculateIntelliSokoScenarioFee(0.01)).toBe(0.01);
  });

  it('rejects invalid trial fees', () => {
    expect(() => calculateIntelliSokoScenarioFee(-1)).toThrow();
    expect(() => calculateIntelliSokoScenarioFee(Number.NaN)).toThrow();
  });
});
