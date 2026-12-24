import {
  calculateIntelliSokoBusinessFallback,
  forecastIntelliSokoDemand,
  forecastIntelliSokoScenarioDemand,
  isIntelliSokoStockRecorded,
} from './intelliSokoForecast';

const startAt = '2026-12-01T00:00:00.000Z';

describe('isIntelliSokoStockRecorded', () => {
  it('locks stock once it has been saved, including an explicit zero-stock entry', () => {
    expect(isIntelliSokoStockRecorded({ quantityAcquired: 0, stockRecordedAt: startAt })).toBe(true);
    expect(isIntelliSokoStockRecorded({ quantityAcquired: 4 })).toBe(true);
    expect(isIntelliSokoStockRecorded({ quantityAcquired: 0 })).toBe(false);
  });
});

describe('calculateIntelliSokoBusinessFallback', () => {
  it('does not invent demand for a business with no sales evidence', () => {
    expect(calculateIntelliSokoBusinessFallback({
      unitsSold: 0,
      exposureHours: 100,
      remainingStock: 21,
      forecastHours: 168,
    }).expectedSold).toBe(0);
  });

  it('uses limited evidence for a small business sales history', () => {
    const fallback = calculateIntelliSokoBusinessFallback({
      unitsSold: 2,
      exposureHours: 100,
      remainingStock: 21,
      forecastHours: 168,
    });
    expect(fallback.hasEvidence).toBe(true);
    expect(fallback.conversionFactor).toBe(0.35);
    expect(fallback.expectedSold).toBeGreaterThan(0);
  });

  it('uses stronger evidence for an established business', () => {
    const fallback = calculateIntelliSokoBusinessFallback({
      unitsSold: 10,
      exposureHours: 100,
      remainingStock: 21,
      forecastHours: 168,
    });
    expect(fallback.conversionFactor).toBe(1);
    expect(fallback.expectedSold).toBeLessThanOrEqual(21);
  });
});

describe('forecastIntelliSokoDemand', () => {
  it('uses a single recorded sale to estimate velocity and a preliminary forecast', () => {
    const forecast = forecastIntelliSokoDemand({
      quantityAcquired: 10,
      stockRecordedAt: startAt,
      periodStartAt: startAt,
      periodEndAt: '2026-12-02T00:00:00.000Z',
      nowAt: '2026-12-01T12:00:00.000Z',
      requestedForecastHours: 12,
      sales: [{ quantity: 1, occurredAt: '2026-12-01T06:00:00.000Z' }],
    });

    expect(forecast.observedQuantitySold).toBe(1);
    expect(forecast.observedSaleCount).toBe(1);
    expect(forecast.exposureHours).toBe(12);
    expect(forecast.expectedSold).toBeGreaterThan(0);
    expect(forecast.evidenceTier).toBe('LIMITED');
  });

  it('uses only in-stock exposure and caps the predictive range at remaining stock', () => {
    const forecast = forecastIntelliSokoDemand({
      quantityAcquired: 10,
      stockRecordedAt: startAt,
      periodStartAt: startAt,
      periodEndAt: '2026-12-02T00:00:00.000Z',
      nowAt: '2026-12-01T12:00:00.000Z',
      requestedForecastHours: 12,
      sales: [
        { quantity: 3, occurredAt: '2026-12-01T03:00:00.000Z' },
        { quantity: 2, occurredAt: '2026-12-01T06:00:00.000Z' },
      ],
    });

    expect(forecast.observedQuantitySold).toBe(5);
    expect(forecast.exposureHours).toBe(12);
    expect(forecast.forecastHours).toBe(12);
    expect(forecast.lowerSold).toBeGreaterThanOrEqual(0);
    expect(forecast.lowerSold).toBeLessThanOrEqual(forecast.medianSold);
    expect(forecast.medianSold).toBeLessThanOrEqual(forecast.upperSold);
    expect(forecast.upperSold).toBeLessThanOrEqual(forecast.remainingStock);
    expect(forecast.sellThroughProbability).toBeGreaterThanOrEqual(0);
    expect(forecast.sellThroughProbability).toBeLessThanOrEqual(1);
  });

  it('stops exposure when the recorded stock sells out', () => {
    const forecast = forecastIntelliSokoDemand({
      quantityAcquired: 2,
      stockRecordedAt: startAt,
      periodStartAt: startAt,
      periodEndAt: '2026-12-02T00:00:00.000Z',
      nowAt: '2026-12-01T12:00:00.000Z',
      requestedForecastHours: 12,
      sales: [
        { quantity: 2, occurredAt: '2026-12-01T06:00:00.000Z' },
        { quantity: 5, occurredAt: '2026-12-01T09:00:00.000Z' },
      ],
    });

    expect(forecast.observedQuantitySold).toBe(2);
    expect(forecast.observedSaleCount).toBe(1);
    expect(forecast.exposureHours).toBe(6);
    expect(forecast.remainingStock).toBe(0);
    expect(forecast.sellThroughProbability).toBe(1);
  });

  it('does not count sales before stock was recorded', () => {
    const forecast = forecastIntelliSokoDemand({
      quantityAcquired: 5,
      stockRecordedAt: '2026-12-01T04:00:00.000Z',
      periodStartAt: startAt,
      periodEndAt: '2026-12-02T00:00:00.000Z',
      nowAt: '2026-12-01T12:00:00.000Z',
      requestedForecastHours: 8,
      sales: [
        { quantity: 3, occurredAt: '2026-12-01T02:00:00.000Z' },
        { quantity: 1, occurredAt: '2026-12-01T08:00:00.000Z' },
      ],
    });

    expect(forecast.observedQuantitySold).toBe(1);
    expect(forecast.exposureHours).toBe(8);
  });
});

describe('forecastIntelliSokoScenarioDemand', () => {
  it('combines stable-item history with live demand without reducing current stock', () => {
    const input = {
      quantityAcquired: 10,
      stockRecordedAt: '2026-12-01T10:00:00.000Z',
      periodStartAt: '2026-12-01T10:00:00.000Z',
      periodEndAt: '2026-12-02T00:00:00.000Z',
      nowAt: '2026-12-01T12:00:00.000Z',
      requestedForecastHours: 12,
      sales: [{ quantity: 1, occurredAt: '2026-12-01T11:00:00.000Z' }],
    };
    const forecast = forecastIntelliSokoScenarioDemand({
      ...input,
      historicalSales: [
        { quantity: 3, occurredAt: '2026-12-01T09:00:00.000Z' },
        { quantity: 100, occurredAt: '2026-12-01T11:30:00.000Z' },
      ],
    });
    const sessionOnlyForecast = forecastIntelliSokoScenarioDemand(input);

    expect(forecast.historicalQuantitySold).toBe(3);
    expect(forecast.historicalSaleCount).toBe(1);
    expect(forecast.historicalExposureHours).toBe(1);
    expect(forecast.demandEvidenceQuantitySold).toBe(4);
    expect(forecast.demandEvidenceExposureHours).toBe(3);
    expect(forecast.expectedSold).toBeGreaterThan(sessionOnlyForecast.expectedSold);
    expect(forecast.remainingStock).toBe(9);
  });

  it('uses recorded prior-session stock exposure instead of estimating it from the first sale', () => {
    const forecast = forecastIntelliSokoScenarioDemand({
      quantityAcquired: 10,
      stockRecordedAt: '2026-12-01T10:00:00.000Z',
      periodStartAt: '2026-12-01T10:00:00.000Z',
      periodEndAt: '2026-12-02T00:00:00.000Z',
      nowAt: '2026-12-01T12:00:00.000Z',
      requestedForecastHours: 12,
      sales: [{ quantity: 1, occurredAt: '2026-12-01T11:00:00.000Z' }],
      historicalSales: [{ quantity: 40, occurredAt: '2026-11-20T09:00:00.000Z' }],
      historicalPrior: {
        quantitySold: 4,
        saleCount: 3,
        exposureHours: 48,
      },
    });

    expect(forecast.historicalQuantitySold).toBe(4);
    expect(forecast.historicalSaleCount).toBe(3);
    expect(forecast.historicalExposureHours).toBe(48);
    expect(forecast.demandEvidenceQuantitySold).toBe(5);
    expect(forecast.demandEvidenceExposureHours).toBe(50);
    expect(forecast.remainingStock).toBe(9);
  });

  it('uses the recorded stock time as the velocity start when there are no earlier sales', () => {
    const forecast = forecastIntelliSokoScenarioDemand({
      quantityAcquired: 10,
      stockRecordedAt: '2026-12-01T10:00:00.000Z',
      periodStartAt: startAt,
      periodEndAt: '2026-12-02T00:00:00.000Z',
      nowAt: '2026-12-01T12:00:00.000Z',
      requestedForecastHours: 12,
      sales: [{ quantity: 1, occurredAt: '2026-12-01T11:00:00.000Z' }],
    });

    expect(forecast.observedQuantitySold).toBe(1);
    expect(forecast.exposureHours).toBe(2);
    expect(forecast.remainingStock).toBe(9);
  });

  it('uses sales before stock entry for velocity without subtracting them from entered stock', () => {
    const forecast = forecastIntelliSokoScenarioDemand({
      quantityAcquired: 10,
      stockRecordedAt: '2026-12-01T10:00:00.000Z',
      periodStartAt: startAt,
      periodEndAt: '2026-12-02T00:00:00.000Z',
      nowAt: '2026-12-01T12:00:00.000Z',
      requestedForecastHours: 12,
      sales: [{ quantity: 1, occurredAt: '2026-12-01T06:00:00.000Z' }],
    });

    expect(forecast.observedQuantitySold).toBe(1);
    expect(forecast.observedSaleCount).toBe(1);
    expect(forecast.exposureHours).toBe(12);
    expect(forecast.expectedSold).toBeGreaterThan(0);
    expect(forecast.remainingStock).toBe(10);
  });
});
