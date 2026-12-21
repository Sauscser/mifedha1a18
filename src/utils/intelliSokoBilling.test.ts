import { calculateIntelliSokoScenarioFee } from './intelliSokoBilling';

describe('calculateIntelliSokoScenarioFee', () => {
  it('preserves fractional precision when charging one quarter of the session fee', () => {
    expect(calculateIntelliSokoScenarioFee(20)).toBe(5);
    expect(calculateIntelliSokoScenarioFee(15.99)).toBe(3.9975);
    expect(calculateIntelliSokoScenarioFee(1.33)).toBe(0.3325);
    expect(calculateIntelliSokoScenarioFee(0.01)).toBe(0.0025);
  });

  it('rejects invalid session fees', () => {
    expect(() => calculateIntelliSokoScenarioFee(-1)).toThrow();
    expect(() => calculateIntelliSokoScenarioFee(Number.NaN)).toThrow();
  });
});
