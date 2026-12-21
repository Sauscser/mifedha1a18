export type IntelliSokoSaleObservation = {
  quantity: number;
  occurredAt: string;
};

export type IntelliSokoEvidenceTier = 'LIMITED' | 'MODERATE' | 'STRONG';

export type IntelliSokoDemandForecast = {
  observedQuantitySold: number;
  observedSaleCount: number;
  remainingStock: number;
  exposureHours: number;
  forecastHours: number;
  expectedSold: number;
  lowerSold: number;
  medianSold: number;
  upperSold: number;
  sellThroughProbability: number;
  evidenceTier: IntelliSokoEvidenceTier;
};

const HOUR_MS = 60 * 60 * 1000;

const logGamma = (value: number): number => {
  const coefficients = [
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];

  if (value < 0.5) {
    return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * value)) - logGamma(1 - value);
  }

  const adjustedValue = value - 1;
  let series = 0.99999999999980993;
  coefficients.forEach((coefficient, index) => {
    series += coefficient / (adjustedValue + index + 1);
  });
  const t = adjustedValue + coefficients.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI)
    + (adjustedValue + 0.5) * Math.log(t)
    - t
    + Math.log(series);
};

const negativeBinomialProbability = (sales: number, shape: number, successProbability: number) => {
  const logProbability = logGamma(sales + shape)
    - logGamma(shape)
    - logGamma(sales + 1)
    + shape * Math.log(successProbability)
    + sales * Math.log1p(-successProbability);
  return Math.exp(logProbability);
};

const validTime = (value: string | number) => {
  const timestamp = typeof value === 'number' ? value : new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : Number.NaN;
};

export const isIntelliSokoStockRecorded = (batch: {
  quantityAcquired?: number | null;
  stockRecordedAt?: string | null;
}) => Boolean(batch.stockRecordedAt) || Number(batch.quantityAcquired) > 0;

export const forecastIntelliSokoDemand = (input: {
  quantityAcquired: number;
  sales: IntelliSokoSaleObservation[];
  stockRecordedAt?: string | null;
  legacyStockStartAt?: string | null;
  periodStartAt: string | number;
  periodEndAt: string | number;
  nowAt: string | number;
  requestedForecastHours: number;
}): IntelliSokoDemandForecast => {
  const quantityAcquired = Number.isFinite(input.quantityAcquired)
    ? Math.max(0, input.quantityAcquired)
    : 0;
  const nowAt = validTime(input.nowAt);
  const periodStartAt = validTime(input.periodStartAt);
  const periodEndAt = validTime(input.periodEndAt);
  const recordedAt = validTime(input.stockRecordedAt || input.legacyStockStartAt || '');
  const stockStartAt = Math.max(periodStartAt, recordedAt);
  const exposureEndAt = Math.min(nowAt, periodEndAt);
  const forecastHours = Math.max(0, Math.min(
    Number.isFinite(input.requestedForecastHours) ? input.requestedForecastHours : 0,
    (periodEndAt - nowAt) / HOUR_MS,
  ));
  const boundedExposureEndAt = Math.max(stockStartAt, exposureEndAt);
  const sortedSales = input.sales
    .map(sale => ({ ...sale, timestamp: validTime(sale.occurredAt) }))
    .filter(sale =>
      Number.isFinite(sale.timestamp)
      && sale.quantity > 0
      && sale.timestamp >= stockStartAt
      && sale.timestamp <= exposureEndAt
    )
    .sort((left, right) => left.timestamp - right.timestamp);

  let observedQuantitySold = 0;
  let observedSaleCount = 0;
  let actualExposureEndAt = boundedExposureEndAt;
  for (const sale of sortedSales) {
    const remainingBeforeSale = quantityAcquired - observedQuantitySold;
    if (remainingBeforeSale <= 0) break;
    observedQuantitySold += Math.min(remainingBeforeSale, sale.quantity);
    observedSaleCount += 1;
    if (observedQuantitySold >= quantityAcquired) {
      actualExposureEndAt = sale.timestamp;
      break;
    }
  }

  const remainingStock = Math.max(0, quantityAcquired - observedQuantitySold);
  const exposureHours = Math.max(0, (actualExposureEndAt - stockStartAt) / HOUR_MS);
  const evidenceTier: IntelliSokoEvidenceTier = !input.stockRecordedAt
    || exposureHours < 24
    || observedSaleCount < 3
    ? 'LIMITED'
    : exposureHours >= 168 && observedSaleCount >= 10
      ? 'STRONG'
      : 'MODERATE';

  if (remainingStock <= 0 || exposureHours <= 0 || forecastHours <= 0) {
    return {
      observedQuantitySold,
      observedSaleCount,
      remainingStock,
      exposureHours,
      forecastHours,
      expectedSold: 0,
      lowerSold: 0,
      medianSold: 0,
      upperSold: 0,
      sellThroughProbability: remainingStock <= 0 ? 1 : 0,
      evidenceTier,
    };
  }

  const saleThreshold = Math.ceil(remainingStock);
  const posteriorShape = observedQuantitySold + 0.5;
  const successProbability = exposureHours / (exposureHours + forecastHours);
  let cumulativeProbability = 0;
  let expectedSold = 0;
  let lowerSold: number | null = null;
  let medianSold: number | null = null;
  let upperSold: number | null = null;

  for (let sales = 0; sales < saleThreshold; sales += 1) {
    const probability = negativeBinomialProbability(sales, posteriorShape, successProbability);
    cumulativeProbability += probability;
    expectedSold += sales * probability;
    if (lowerSold === null && cumulativeProbability >= 0.1) lowerSold = sales;
    if (medianSold === null && cumulativeProbability >= 0.5) medianSold = sales;
    if (upperSold === null && cumulativeProbability >= 0.9) upperSold = sales;
  }

  const sellThroughProbability = Math.min(1, Math.max(0, 1 - cumulativeProbability));
  expectedSold += remainingStock * sellThroughProbability;

  return {
    observedQuantitySold,
    observedSaleCount,
    remainingStock,
    exposureHours,
    forecastHours,
    expectedSold: Math.min(remainingStock, expectedSold),
    lowerSold: lowerSold === null ? remainingStock : Math.min(remainingStock, lowerSold),
    medianSold: medianSold === null ? remainingStock : Math.min(remainingStock, medianSold),
    upperSold: upperSold === null ? remainingStock : Math.min(remainingStock, upperSold),
    sellThroughProbability,
    evidenceTier,
  };
};

export const forecastIntelliSokoScenarioDemand = (input: {
  quantityAcquired: number;
  sales: IntelliSokoSaleObservation[];
  stockRecordedAt?: string | null;
  legacyStockStartAt?: string | null;
  periodStartAt: string | number;
  periodEndAt: string | number;
  nowAt: string | number;
  requestedForecastHours: number;
}): IntelliSokoDemandForecast => {
  const acquired = Number.isFinite(input.quantityAcquired)
    ? Math.max(0, input.quantityAcquired)
    : 0;
  const historicalSalesQuantity = input.sales.reduce((total, sale) => {
    const quantity = Number(sale.quantity);
    return total + (Number.isFinite(quantity) && quantity > 0 ? quantity : 0);
  }, 0);
  const periodStart = validTime(input.periodStartAt);
  const historicalForecast = forecastIntelliSokoDemand({
    ...input,
    quantityAcquired: acquired + historicalSalesQuantity,
    stockRecordedAt: null,
    legacyStockStartAt: Number.isFinite(periodStart)
      ? new Date(periodStart).toISOString()
      : null,
  });
  const stockForecast = forecastIntelliSokoDemand({
    ...input,
    requestedForecastHours: 0,
  });

  return {
    ...historicalForecast,
    expectedSold: Math.min(stockForecast.remainingStock, historicalForecast.expectedSold),
    remainingStock: stockForecast.remainingStock,
  };
};
