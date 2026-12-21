export type IntelliSokoHistoryGranularity = 'month' | 'day' | 'hour';

export type IntelliSokoHistoryObservation = {
  quantity: number;
  unitPrice?: number | null;
  occurredAt: string;
};

export type IntelliSokoHistoryBucket = {
  startAt: number;
  recordCount: number;
  units: number;
  pricedUnits: number;
  revenue: number;
  averageUnitPrice: number | null;
};

export type IntelliSokoHistoryRollup = {
  buckets: IntelliSokoHistoryBucket[];
  peakSalesBucket: IntelliSokoHistoryBucket | null;
  lowSalesBucket: IntelliSokoHistoryBucket | null;
  priceChangePercent: number | null;
};

export type IntelliSokoHistorySummary = {
  recordCount: number;
  units: number;
  pricedUnits: number;
  revenue: number;
  averageUnitPrice: number | null;
  monthly: IntelliSokoHistoryRollup;
  daily: IntelliSokoHistoryRollup;
  hourly: IntelliSokoHistoryRollup;
};

export type IntelliSokoHistoricalStockRecord = {
  batchId: string;
  sessionId: string;
  adId: string;
  sessionStatus: string;
  sessionPeriodStartAt: string;
  sessionPeriodEndAt: string;
  batchStatus?: string | null;
  quantityAcquired: number;
  quantitySold?: number | null;
  quantityRemaining?: number | null;
  quantityWasted?: number | null;
  stockRecordedAt?: string | null;
  batchCreatedAt?: string | null;
  batchUpdatedAt?: string | null;
};

export type IntelliSokoHistoricalStockSale = {
  batchId?: string | null;
  adId?: string | null;
  quantity: number;
  occurredAt: string;
};

export type IntelliSokoHistoricalStockSummary = {
  sessionCount: number;
  batchCount: number;
  startingStock: number;
  quantitySold: number;
  unsoldAtEnd: number;
  saleCount: number;
  exposureHours: number;
};

const MIN_RECORDS_PER_BUCKET = 3;
const HOUR_MS = 60 * 60 * 1000;

const validTimestamp = (value?: string | null) => {
  const timestamp = value ? new Date(value).getTime() : Number.NaN;
  return Number.isFinite(timestamp) ? timestamp : Number.NaN;
};

const validQuantity = (value?: number | null): value is number => (
  typeof value === 'number' && Number.isFinite(value) && value >= 0
);

const bucketStart = (date: Date, granularity: IntelliSokoHistoryGranularity) => {
  const start = new Date(date);
  start.setMinutes(0, 0, 0);
  if (granularity === 'hour') return start.getTime();
  start.setHours(0, 0, 0, 0);
  if (granularity === 'day') return start.getTime();
  start.setDate(1);
  return start.getTime();
};

const emptyRollup = (): IntelliSokoHistoryRollup => ({
  buckets: [],
  peakSalesBucket: null,
  lowSalesBucket: null,
  priceChangePercent: null,
});

const summarizeRollup = (
  observations: IntelliSokoHistoryObservation[],
  granularity: IntelliSokoHistoryGranularity,
): IntelliSokoHistoryRollup => {
  const grouped = new Map<number, IntelliSokoHistoryBucket>();
  observations.forEach(observation => {
    const quantity = Number(observation.quantity);
    const occurredAt = new Date(observation.occurredAt);
    if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(occurredAt.getTime())) return;

    const startAt = bucketStart(occurredAt, granularity);
    const bucket = grouped.get(startAt) || {
      startAt,
      recordCount: 0,
      units: 0,
      pricedUnits: 0,
      revenue: 0,
      averageUnitPrice: null,
    };
    const unitPrice = Number(observation.unitPrice);
    bucket.recordCount += 1;
    bucket.units += quantity;
    if (Number.isFinite(unitPrice) && unitPrice > 0) {
      bucket.pricedUnits += quantity;
      bucket.revenue += unitPrice * quantity;
    }
    bucket.averageUnitPrice = bucket.pricedUnits > 0
      ? bucket.revenue / bucket.pricedUnits
      : null;
    grouped.set(startAt, bucket);
  });

  const buckets = Array.from(grouped.values())
    .filter(bucket => bucket.recordCount >= MIN_RECORDS_PER_BUCKET)
    .sort((left, right) => left.startAt - right.startAt);
  if (!buckets.length) return emptyRollup();

  const firstPrice = buckets[0].averageUnitPrice;
  const latestPrice = buckets[buckets.length - 1].averageUnitPrice;
  const priceChangePercent = buckets.length >= 2
    && firstPrice !== null
    && latestPrice !== null
    && firstPrice > 0
    ? ((latestPrice / firstPrice) - 1) * 100
    : null;

  return {
    buckets,
    peakSalesBucket: buckets.reduce(
      (peak, bucket) => bucket.units > peak.units ? bucket : peak,
      buckets[0],
    ),
    lowSalesBucket: buckets.reduce(
      (low, bucket) => bucket.units < low.units ? bucket : low,
      buckets[0],
    ),
    priceChangePercent,
  };
};

export const summarizeIntelliSokoSaleHistory = (
  observations: IntelliSokoHistoryObservation[],
): IntelliSokoHistorySummary => {
  const validObservations = observations.filter(observation => {
    const quantity = Number(observation.quantity);
    const occurredAt = new Date(observation.occurredAt).getTime();
    return Number.isFinite(quantity) && quantity > 0 && Number.isFinite(occurredAt);
  });
  let units = 0;
  let pricedUnits = 0;
  let revenue = 0;
  validObservations.forEach(observation => {
    const quantity = Number(observation.quantity);
    units += quantity;
    const unitPrice = Number(observation.unitPrice);
    if (Number.isFinite(unitPrice) && unitPrice > 0) {
      pricedUnits += quantity;
      revenue += unitPrice * quantity;
    }
  });

  return {
    recordCount: validObservations.length,
    units,
    pricedUnits,
    revenue,
    averageUnitPrice: pricedUnits > 0 ? revenue / pricedUnits : null,
    monthly: summarizeRollup(validObservations, 'month'),
    daily: summarizeRollup(validObservations, 'day'),
    hourly: summarizeRollup(validObservations, 'hour'),
  };
};

export const summarizeIntelliSokoHistoricalStock = (input: {
  records: IntelliSokoHistoricalStockRecord[];
  sales: IntelliSokoHistoricalStockSale[];
  adId: string;
  beforeAt: string | number;
  currentSessionId?: string;
}): IntelliSokoHistoricalStockSummary => {
  const beforeAt = typeof input.beforeAt === 'number'
    ? input.beforeAt
    : new Date(input.beforeAt).getTime();
  const uniqueRecords = new Map<string, IntelliSokoHistoricalStockRecord>();
  input.records.forEach(record => {
    if (record.adId !== input.adId || record.sessionId === input.currentSessionId) return;
    const sessionStatus = String(record.sessionStatus).toUpperCase();
    const batchStatus = String(record.batchStatus || '').toUpperCase();
    const sessionStartAt = validTimestamp(record.sessionPeriodStartAt);
    const sessionEndAt = validTimestamp(record.sessionPeriodEndAt);
    const acquired = Number(record.quantityAcquired);
    if (
      !record.batchId
      || !Number.isFinite(beforeAt)
      || !Number.isFinite(sessionStartAt)
      || !Number.isFinite(sessionEndAt)
      || sessionEndAt > beforeAt
      || sessionStatus === 'DRAFT'
      || sessionStatus === 'CANCELLED'
      || batchStatus === 'CANCELLED'
      || !Number.isFinite(acquired)
      || acquired <= 0
    ) return;
    uniqueRecords.set(record.batchId, record);
  });

  const intervals: Array<[number, number]> = [];
  let startingStock = 0;
  let quantitySold = 0;
  let unsoldAtEnd = 0;
  let saleCount = 0;
  const sessionIds = new Set<string>();

  uniqueRecords.forEach(record => {
    const acquired = Number(record.quantityAcquired);
    const sessionStartAt = validTimestamp(record.sessionPeriodStartAt);
    const sessionEndAt = validTimestamp(record.sessionPeriodEndAt);
    const recordedStockAt = validTimestamp(record.stockRecordedAt);
    const batchCreatedAt = validTimestamp(record.batchCreatedAt);
    const stockAt = Number.isFinite(recordedStockAt) ? recordedStockAt : batchCreatedAt;
    const startAt = Number.isFinite(stockAt) ? Math.max(sessionStartAt, stockAt) : Number.NaN;
    const closedAt = String(record.batchStatus || '').toUpperCase() === 'CLOSED'
      ? validTimestamp(record.batchUpdatedAt)
      : Number.NaN;
    let endAt = Math.min(sessionEndAt, beforeAt);
    if (Number.isFinite(closedAt)) endAt = Math.min(endAt, closedAt);

    const batchSales = input.sales
      .filter(sale => {
        if (sale.batchId !== record.batchId || (sale.adId && sale.adId !== input.adId)) return false;
        const occurredAt = validTimestamp(sale.occurredAt);
        const quantity = Number(sale.quantity);
        return Number.isFinite(occurredAt)
          && Number.isFinite(quantity)
          && quantity > 0
          && occurredAt >= sessionStartAt
          && occurredAt <= sessionEndAt
          && (!Number.isFinite(startAt) || occurredAt >= startAt);
      })
      .sort((left, right) => validTimestamp(left.occurredAt) - validTimestamp(right.occurredAt));
    const eventQuantitySold = batchSales.reduce((total, sale) => {
      const quantity = Number(sale.quantity);
      return total + (Number.isFinite(quantity) && quantity > 0 ? quantity : 0);
    }, 0);
    const storedQuantitySold = validQuantity(record.quantitySold) ? record.quantitySold : null;
    const closed = String(record.batchStatus || '').toUpperCase() === 'CLOSED';
    const recordedUnsold = closed
      ? record.quantityWasted
      : record.quantityRemaining;
    const inferredUnsold = validQuantity(recordedUnsold)
      ? recordedUnsold
      : acquired - (storedQuantitySold ?? eventQuantitySold);
    const quantityFromInventory = Math.max(0, acquired - inferredUnsold);
    const sold = Math.min(acquired, Math.max(
      eventQuantitySold,
      storedQuantitySold ?? 0,
      quantityFromInventory,
    ));
    const unsold = Math.max(0, acquired - sold);
    let soldOutAt = Number.NaN;
    let cumulativeSold = 0;
    for (const sale of batchSales) {
      const quantity = Number(sale.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0) continue;
      cumulativeSold += quantity;
      if (cumulativeSold >= acquired) {
        soldOutAt = validTimestamp(sale.occurredAt);
        break;
      }
    }

    startingStock += acquired;
    quantitySold += sold;
    unsoldAtEnd += unsold;
    saleCount += batchSales.length || (sold > 0 ? 1 : 0);
    sessionIds.add(record.sessionId);

    if (Number.isFinite(startAt) && Number.isFinite(endAt) && endAt > startAt) {
      if (Number.isFinite(soldOutAt)) endAt = Math.min(endAt, soldOutAt);
      else if (unsold <= 0 && !closed) {
        const updatedAt = validTimestamp(record.batchUpdatedAt);
        if (Number.isFinite(updatedAt)) endAt = Math.min(endAt, updatedAt);
      }
      if (endAt > startAt) intervals.push([startAt, endAt]);
    }
  });

  intervals.sort((left, right) => left[0] - right[0]);
  let exposureMs = 0;
  let intervalStart = Number.NaN;
  let intervalEnd = Number.NaN;
  intervals.forEach(([startAt, endAt]) => {
    if (!Number.isFinite(intervalStart)) {
      intervalStart = startAt;
      intervalEnd = endAt;
    } else if (startAt <= intervalEnd) {
      intervalEnd = Math.max(intervalEnd, endAt);
    } else {
      exposureMs += intervalEnd - intervalStart;
      intervalStart = startAt;
      intervalEnd = endAt;
    }
  });
  if (Number.isFinite(intervalStart)) exposureMs += intervalEnd - intervalStart;

  return {
    sessionCount: sessionIds.size,
    batchCount: uniqueRecords.size,
    startingStock,
    quantitySold,
    unsoldAtEnd,
    saleCount,
    exposureHours: exposureMs / HOUR_MS,
  };
};
