export type IntelliSokoPriceObservation = {
  unitPrice: number;
  quantity: number;
};

export const INTELLISOKO_FALLBACK_PRICE_ELASTICITIES = {
  moreSensitive: -1.5,
  base: -1,
  lessSensitive: -0.5,
} as const;

export const getIntelliSokoRecordedSaleUnitPrice = (record: {
  amountKes: number;
  quantity?: number | null;
  feesKes?: number | null;
  originalAmount?: number | null;
  currency?: string | null;
  source?: string | null;
}) => {
  const quantity = Number(record.quantity);
  const amount = Number(record.amountKes);
  if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(amount)) return null;

  const originalAmount = Number(record.originalAmount);
  const hasCascadeGrossAmount = record.source === 'CASCADE_SHOPPING'
    && record.currency === 'CHF'
    && Number.isFinite(originalAmount)
    && originalAmount > 0;
  const grossAmount = hasCascadeGrossAmount
    ? originalAmount
    : amount + (Number(record.feesKes) || 0);
  if (grossAmount <= 0) return null;
  const unitPrice = grossAmount / quantity;
  return Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : null;
};

const clamp = (value: number, minimum: number, maximum: number) => (
  Math.min(maximum, Math.max(minimum, value))
);

export const calculateIntelliSokoDemandMultiplier = (
  currentPrice: number,
  scenarioPrice: number,
  elasticity: number,
) => {
  if (
    !Number.isFinite(currentPrice)
    || currentPrice <= 0
    || !Number.isFinite(scenarioPrice)
    || scenarioPrice <= 0
    || !Number.isFinite(elasticity)
  ) return 1;

  return clamp(
    (scenarioPrice / currentPrice) ** clamp(elasticity, -3, 0),
    0.2,
    3,
  );
};

export const estimateIntelliSokoPriceResponse = (
  observations: IntelliSokoPriceObservation[],
  currentPrice: number,
  scenarioPrice: number,
) => {
  const validObservations = observations.filter(observation =>
    Number.isFinite(observation.unitPrice)
    && observation.unitPrice > 0
    && Number.isFinite(observation.quantity)
    && observation.quantity > 0
  );
  const distinctPrices = new Set(validObservations.map(observation => observation.unitPrice));
  const priceExtremes = validObservations.reduce(
    (extremes, observation) => ({
      minimum: Math.min(extremes.minimum, observation.unitPrice),
      maximum: Math.max(extremes.maximum, observation.unitPrice),
    }),
    { minimum: Number.POSITIVE_INFINITY, maximum: 0 },
  );
  const priceSpread = validObservations.length
    ? priceExtremes.maximum / priceExtremes.minimum
    : 1;
  if (
    validObservations.length < 3
    || distinctPrices.size < 2
    || priceSpread < 1.05
    || !Number.isFinite(currentPrice)
    || currentPrice <= 0
    || !Number.isFinite(scenarioPrice)
    || scenarioPrice <= 0
  ) {
    return {
      multiplier: 1,
      elasticity: null,
      evidenceCount: validObservations.length,
      estimated: false,
    };
  }

  const points = validObservations.map(observation => ({
    price: Math.log(observation.unitPrice),
    quantity: Math.log(observation.quantity),
  }));
  const meanPrice = points.reduce((sum, point) => sum + point.price, 0) / points.length;
  const meanQuantity = points.reduce((sum, point) => sum + point.quantity, 0) / points.length;
  const variance = points.reduce((sum, point) => sum + (point.price - meanPrice) ** 2, 0);
  if (variance <= Number.EPSILON) {
    return {
      multiplier: 1,
      elasticity: null,
      evidenceCount: validObservations.length,
      estimated: false,
    };
  }

  const covariance = points.reduce(
    (sum, point) => sum + (point.price - meanPrice) * (point.quantity - meanQuantity),
    0,
  );
  const elasticity = covariance / variance;
  if (!Number.isFinite(elasticity) || elasticity >= -0.05) {
    return {
      multiplier: 1,
      elasticity: null,
      evidenceCount: validObservations.length,
      estimated: false,
    };
  }

  const multiplier = calculateIntelliSokoDemandMultiplier(currentPrice, scenarioPrice, elasticity);
  return { multiplier, elasticity, evidenceCount: validObservations.length, estimated: true };
};
