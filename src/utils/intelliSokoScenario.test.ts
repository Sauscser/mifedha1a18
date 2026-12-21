import {
  calculateIntelliSokoDemandMultiplier,
  estimateIntelliSokoPriceResponse,
  getIntelliSokoRecordedSaleUnitPrice,
  INTELLISOKO_FALLBACK_PRICE_ELASTICITIES,
} from './intelliSokoScenario';

describe('getIntelliSokoRecordedSaleUnitPrice', () => {
  it('uses the gross CHF item amount for cascade sales recorded net of fees', () => {
    expect(getIntelliSokoRecordedSaleUnitPrice({
      amountKes: 90,
      feesKes: 10,
      originalAmount: 100,
      currency: 'CHF',
      source: 'CASCADE_SHOPPING',
      quantity: 2,
    })).toBe(50);
  });

  it('does not treat a foreign-currency original amount as the stored CHF sale price', () => {
    expect(getIntelliSokoRecordedSaleUnitPrice({
      amountKes: 20,
      originalAmount: 400,
      currency: 'KES',
      source: 'INTELLISOKO_MANUAL',
      quantity: 2,
    })).toBe(10);
  });
});

describe('estimateIntelliSokoPriceResponse', () => {
  it('uses observed price and quantity history to estimate directional demand changes', () => {
    const observations = [
      { unitPrice: 10, quantity: 8 },
      { unitPrice: 20, quantity: 4 },
      { unitPrice: 40, quantity: 2 },
    ];

    const lowerPrice = estimateIntelliSokoPriceResponse(observations, 20, 10);
    const higherPrice = estimateIntelliSokoPriceResponse(observations, 20, 40);

    expect(lowerPrice.estimated).toBe(true);
    expect(lowerPrice.multiplier).toBeGreaterThan(1);
    expect(higherPrice.multiplier).toBeLessThan(1);
  });

  it('does not infer price response without enough distinct completed-sale prices', () => {
    expect(estimateIntelliSokoPriceResponse([
      { unitPrice: 10, quantity: 2 },
      { unitPrice: 10, quantity: 4 },
      { unitPrice: 10, quantity: 1 },
    ], 10, 5)).toEqual({
      multiplier: 1,
      elasticity: null,
      evidenceCount: 3,
      estimated: false,
    });
  });

  it('ignores negligible price differences that may come from rounding noise', () => {
    const result = estimateIntelliSokoPriceResponse([
      { unitPrice: 10, quantity: 3 },
      { unitPrice: 10.001, quantity: 2 },
      { unitPrice: 10.002, quantity: 1 },
    ], 10, 5);

    expect(result.estimated).toBe(false);
    expect(result.multiplier).toBe(1);
  });

  it('bounds large extrapolations beyond the observed price history', () => {
    const result = estimateIntelliSokoPriceResponse([
      { unitPrice: 10, quantity: 10 },
      { unitPrice: 20, quantity: 2 },
      { unitPrice: 40, quantity: 1 },
    ], 20, 1_000);

    expect(result.multiplier).toBeGreaterThanOrEqual(0.2);
    expect(result.multiplier).toBeLessThanOrEqual(3);
  });
});

describe('calculateIntelliSokoDemandMultiplier', () => {
  it('reduces projected demand more under higher assumed price sensitivity', () => {
    const priceSensitive = calculateIntelliSokoDemandMultiplier(
      120,
      500,
      INTELLISOKO_FALLBACK_PRICE_ELASTICITIES.moreSensitive,
    );
    const base = calculateIntelliSokoDemandMultiplier(
      120,
      500,
      INTELLISOKO_FALLBACK_PRICE_ELASTICITIES.base,
    );
    const lessSensitive = calculateIntelliSokoDemandMultiplier(
      120,
      500,
      INTELLISOKO_FALLBACK_PRICE_ELASTICITIES.lessSensitive,
    );

    expect(priceSensitive).toBeLessThan(base);
    expect(base).toBeLessThan(lessSensitive);
    expect(lessSensitive).toBeLessThan(1);
  });

  it('increases projected demand when price is lowered', () => {
    expect(calculateIntelliSokoDemandMultiplier(
      120,
      60,
      INTELLISOKO_FALLBACK_PRICE_ELASTICITIES.base,
    )).toBeGreaterThan(1);
  });
});
