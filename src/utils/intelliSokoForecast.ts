export type IntelliSokoSaleObservation = {
  quantity: number;
  occurredAt: string;
};

export type IntelliSokoEvidenceTier = 'LIMITED' | 'MODERATE' | 'STRONG';

export type IntelliSokoBusinessFallback = {
  hasEvidence: boolean;
  unitsSold: number;
  exposureHours: number;
  conversionFactor: number;
  expectedSold: number;
};

export type IntelliSokoDemandForecast = {
  observedQuantitySold: number;
  observedSaleCount: number;
  historicalQuantitySold: number;
  historicalSaleCount: number;
  historicalExposureHours: number;
  demandEvidenceQuantitySold: number;
  demandEvidenceExposureHours: number;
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
  priorQuantitySold?: number;
  priorSaleCount?: number;
  priorExposureHours?: number;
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
  const historicalQuantitySold = input.priorQuantitySold !== undefined
    && Number.isFinite(input.priorQuantitySold)
    ? Math.max(0, input.priorQuantitySold)
    : 0;
  const historicalSaleCount = input.priorSaleCount !== undefined
    && Number.isFinite(input.priorSaleCount)
    ? Math.max(0, input.priorSaleCount)
    : 0;
  const historicalExposureHours = input.priorExposureHours !== undefined
    && Number.isFinite(input.priorExposureHours)
    ? Math.max(0, input.priorExposureHours)
    : 0;
  const demandEvidenceQuantitySold = observedQuantitySold + historicalQuantitySold;
  const demandEvidenceExposureHours = exposureHours + historicalExposureHours;
  const demandEvidenceSaleCount = observedSaleCount + historicalSaleCount;
  const evidenceTier: IntelliSokoEvidenceTier = !input.stockRecordedAt
    || demandEvidenceExposureHours < 24
    || demandEvidenceSaleCount < 3
    ? 'LIMITED'
    : demandEvidenceExposureHours >= 168 && demandEvidenceSaleCount >= 10
      ? 'STRONG'
      : 'MODERATE';

  if (remainingStock <= 0 || demandEvidenceExposureHours <= 0 || forecastHours <= 0) {
    return {
      observedQuantitySold,
      observedSaleCount,
      historicalQuantitySold,
      historicalSaleCount,
      historicalExposureHours,
      demandEvidenceQuantitySold,
      demandEvidenceExposureHours,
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
  const posteriorShape = demandEvidenceQuantitySold + 0.5;
  const successProbability = demandEvidenceExposureHours
    / (demandEvidenceExposureHours + forecastHours);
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
    historicalQuantitySold,
    historicalSaleCount,
    historicalExposureHours,
    demandEvidenceQuantitySold,
    demandEvidenceExposureHours,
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

export const calculateIntelliSokoBusinessFallback = (input: {
  unitsSold: number;
  exposureHours: number;
  remainingStock: number;
  forecastHours: number;
}): IntelliSokoBusinessFallback => {
  const unitsSold = Math.max(0, Number.isFinite(input.unitsSold) ? input.unitsSold : 0);
  const exposureHours = Math.max(0, Number.isFinite(input.exposureHours) ? input.exposureHours : 0);
  const remainingStock = Math.max(0, Number.isFinite(input.remainingStock) ? input.remainingStock : 0);
  const forecastHours = Math.max(0, Number.isFinite(input.forecastHours) ? input.forecastHours : 0);

  if (unitsSold <= 0 || exposureHours <= 0 || remainingStock <= 0 || forecastHours <= 0) {
    return {
      hasEvidence: false,
      unitsSold,
      exposureHours,
      conversionFactor: 0,
      expectedSold: 0,
    };
  }

  let conversionFactor = 0.35;
  if (unitsSold >= 10) conversionFactor = 1;
  else if (unitsSold >= 3) conversionFactor = 0.55;

  const businessVelocity = unitsSold / exposureHours;
  const expectedSold = Math.min(
    remainingStock,
    Math.max(0, businessVelocity * forecastHours * conversionFactor),
  );

  return {
    hasEvidence: true,
    unitsSold,
    exposureHours,
    conversionFactor,
    expectedSold,
  };
};

export const forecastIntelliSokoScenarioDemand = (input: {
  quantityAcquired: number;
  sales: IntelliSokoSaleObservation[];
  historicalSales?: IntelliSokoSaleObservation[];
  historicalPrior?: {
    quantitySold: number;
    saleCount: number;
    exposureHours: number;
  };
  stockRecordedAt?: string | null;
  legacyStockStartAt?: string | null;
  periodStartAt: string | number;
  periodEndAt: string | number;
  nowAt: string | number;
  requestedForecastHours: number;
}): IntelliSokoDemandForecast => {
  const { historicalSales: priorSales = [], ...forecastInput } = input;
  const acquired = Number.isFinite(input.quantityAcquired)
    ? Math.max(0, input.quantityAcquired)
    : 0;
  const periodStart = validTime(input.periodStartAt);
  const stockStart = validTime(input.stockRecordedAt || input.legacyStockStartAt || '');
  const observationEnd = Math.min(validTime(input.nowAt), validTime(input.periodEndAt));
  const historicalSales = priorSales
    .map(sale => ({ ...sale, timestamp: validTime(sale.occurredAt) }))
    .filter(sale =>
      Number.isFinite(sale.timestamp)
      && sale.quantity > 0
      && sale.timestamp < periodStart
      && sale.timestamp <= observationEnd
    );
  const historicalSalesQuantity = historicalSales.reduce((total, sale) => total + sale.quantity, 0);
  const firstHistoricalSaleAt = historicalSales.reduce(
    (earliest, sale) => Math.min(earliest, sale.timestamp),
    Number.POSITIVE_INFINITY,
  );
  const fallbackExposureHours = Number.isFinite(firstHistoricalSaleAt)
    ? Math.max(0, (periodStart - firstHistoricalSaleAt) / HOUR_MS)
    : 0;
  const historicalPrior = input.historicalPrior
    && Number.isFinite(input.historicalPrior.quantitySold)
    && Number.isFinite(input.historicalPrior.saleCount)
    && Number.isFinite(input.historicalPrior.exposureHours)
    && input.historicalPrior.exposureHours > 0
    ? input.historicalPrior
    : null;
  const historicalQuantitySold = historicalPrior
    ? Math.max(0, historicalPrior.quantitySold)
    : historicalSalesQuantity;
  const historicalSaleCount = historicalPrior
    ? Math.max(0, historicalPrior.saleCount)
    : historicalSales.length;
  const historicalExposureHours = historicalPrior
    ? Math.max(0, historicalPrior.exposureHours)
    : fallbackExposureHours;
  const hasSalesBeforeStockStart = Number.isFinite(stockStart)
    && input.sales.some(sale => {
      const timestamp = validTime(sale.occurredAt);
      return Number.isFinite(timestamp)
        && timestamp >= periodStart
        && timestamp < stockStart
        && timestamp <= observationEnd;
    });
  const sessionDemandStart = Number.isFinite(stockStart) && !hasSalesBeforeStockStart
    ? Math.max(periodStart, stockStart)
    : periodStart;
  const historicalForecast = forecastIntelliSokoDemand({
    ...forecastInput,
    quantityAcquired: acquired + historicalQuantitySold,
    stockRecordedAt: null,
    priorQuantitySold: historicalQuantitySold,
    priorSaleCount: historicalSaleCount,
    priorExposureHours: historicalExposureHours,
    legacyStockStartAt: Number.isFinite(sessionDemandStart)
      ? new Date(sessionDemandStart).toISOString()
      : null,
  });
  const stockForecast = forecastIntelliSokoDemand({
    ...forecastInput,
    requestedForecastHours: 0,
  });

  return {
    ...historicalForecast,
    expectedSold: Math.min(stockForecast.remainingStock, historicalForecast.expectedSold),
    remainingStock: stockForecast.remainingStock,
  };
};
