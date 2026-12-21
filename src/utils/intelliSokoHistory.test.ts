import {
  summarizeIntelliSokoHistoricalStock,
  summarizeIntelliSokoSaleHistory,
} from './intelliSokoHistory';

describe('summarizeIntelliSokoSaleHistory', () => {
  it('aggregates all sales and reports monthly peaks, lows, and observed price change', () => {
    const summary = summarizeIntelliSokoSaleHistory([
      { quantity: 1, unitPrice: 10, occurredAt: '2026-01-01T10:00:00.000Z' },
      { quantity: 1, unitPrice: 10, occurredAt: '2026-01-15T10:00:00.000Z' },
      { quantity: 1, unitPrice: 10, occurredAt: '2026-01-31T10:00:00.000Z' },
      { quantity: 2, unitPrice: 12, occurredAt: '2026-02-01T10:00:00.000Z' },
      { quantity: 2, unitPrice: 12, occurredAt: '2026-02-15T10:00:00.000Z' },
      { quantity: 2, unitPrice: 12, occurredAt: '2026-02-28T10:00:00.000Z' },
    ]);

    expect(summary.recordCount).toBe(6);
    expect(summary.units).toBe(9);
    expect(summary.revenue).toBe(102);
    expect(summary.averageUnitPrice).toBeCloseTo(102 / 9);
    expect(summary.monthly.buckets).toHaveLength(2);
    expect(summary.monthly.peakSalesBucket?.units).toBe(6);
    expect(summary.monthly.peakSalesBucket?.averageUnitPrice).toBe(12);
    expect(summary.monthly.lowSalesBucket?.units).toBe(3);
    expect(summary.monthly.priceChangePercent).toBeCloseTo(20);
    expect(summary.daily.buckets).toHaveLength(0);
    expect(summary.hourly.buckets).toHaveLength(0);
  });

  it('includes hourly detail only when a bucket has enough sale records', () => {
    const summary = summarizeIntelliSokoSaleHistory([
      { quantity: 1, unitPrice: 5, occurredAt: '2026-03-04T10:05:00.000Z' },
      { quantity: 1, unitPrice: 6, occurredAt: '2026-03-04T10:25:00.000Z' },
      { quantity: 1, unitPrice: 7, occurredAt: '2026-03-04T10:55:00.000Z' },
      { quantity: 1, unitPrice: 8, occurredAt: '2026-03-04T11:05:00.000Z' },
    ]);

    expect(summary.hourly.buckets).toHaveLength(1);
    expect(summary.hourly.buckets[0].recordCount).toBe(3);
    expect(summary.hourly.buckets[0].averageUnitPrice).toBe(6);
    expect(summary.hourly.peakSalesBucket?.startAt).toBe(summary.hourly.lowSalesBucket?.startAt);
  });
});

describe('summarizeIntelliSokoHistoricalStock', () => {
  it('uses recorded batch stock and sold quantities, and counts overlapping stock exposure once', () => {
    const summary = summarizeIntelliSokoHistoricalStock({
      adId: 'item-1',
      beforeAt: '2026-02-04T00:00:00.000Z',
      records: [
        {
          batchId: 'batch-1',
          sessionId: 'session-1',
          adId: 'item-1',
          sessionStatus: 'CLOSED',
          sessionPeriodStartAt: '2026-02-01T00:00:00.000Z',
          sessionPeriodEndAt: '2026-02-03T00:00:00.000Z',
          batchStatus: 'CLOSED',
          quantityAcquired: 10,
          quantitySold: 6,
          quantityRemaining: 0,
          quantityWasted: 4,
          stockRecordedAt: '2026-02-01T06:00:00.000Z',
          batchCreatedAt: '2026-02-01T00:00:00.000Z',
          batchUpdatedAt: '2026-02-02T12:00:00.000Z',
        },
        {
          batchId: 'batch-2',
          sessionId: 'session-1',
          adId: 'item-1',
          sessionStatus: 'CLOSED',
          sessionPeriodStartAt: '2026-02-01T00:00:00.000Z',
          sessionPeriodEndAt: '2026-02-03T00:00:00.000Z',
          batchStatus: 'ACTIVE',
          quantityAcquired: 5,
          quantitySold: 2,
          quantityRemaining: 3,
          stockRecordedAt: '2026-02-01T12:00:00.000Z',
          batchCreatedAt: '2026-02-01T10:00:00.000Z',
          batchUpdatedAt: '2026-02-02T18:00:00.000Z',
        },
      ],
      sales: [
        { batchId: 'batch-1', adId: 'item-1', quantity: 2, occurredAt: '2026-02-01T08:00:00.000Z' },
        { batchId: 'batch-1', adId: 'item-1', quantity: 4, occurredAt: '2026-02-02T08:00:00.000Z' },
        { batchId: 'batch-2', adId: 'item-1', quantity: 2, occurredAt: '2026-02-02T10:00:00.000Z' },
      ],
    });

    expect(summary).toEqual({
      sessionCount: 1,
      batchCount: 2,
      startingStock: 15,
      quantitySold: 8,
      unsoldAtEnd: 7,
      saleCount: 3,
      exposureHours: 42,
    });
  });

  it('excludes cancelled, draft, current, and not-yet-ended sessions', () => {
    const template = {
      adId: 'item-1',
      sessionPeriodStartAt: '2026-01-01T00:00:00.000Z',
      sessionPeriodEndAt: '2026-01-02T00:00:00.000Z',
      quantityAcquired: 4,
      quantitySold: 2,
    };
    const summary = summarizeIntelliSokoHistoricalStock({
      adId: 'item-1',
      currentSessionId: 'current',
      beforeAt: '2026-01-03T00:00:00.000Z',
      records: [
        { ...template, batchId: 'batch-cancelled', sessionId: 'cancelled', sessionStatus: 'CANCELLED' },
        { ...template, batchId: 'batch-draft', sessionId: 'draft', sessionStatus: 'DRAFT' },
        { ...template, batchId: 'batch-current', sessionId: 'current', sessionStatus: 'CLOSED' },
        {
          ...template,
          batchId: 'batch-future',
          sessionId: 'future',
          sessionStatus: 'CLOSED',
          sessionPeriodEndAt: '2026-01-04T00:00:00.000Z',
        },
      ],
      sales: [],
    });

    expect(summary.batchCount).toBe(0);
    expect(summary.exposureHours).toBe(0);
  });

  it('ends a batch exposure at the sale that exhausts recorded stock', () => {
    const summary = summarizeIntelliSokoHistoricalStock({
      adId: 'item-1',
      beforeAt: '2026-02-04T00:00:00.000Z',
      records: [{
        batchId: 'batch-1',
        sessionId: 'session-1',
        adId: 'item-1',
        sessionStatus: 'CLOSED',
        sessionPeriodStartAt: '2026-02-01T00:00:00.000Z',
        sessionPeriodEndAt: '2026-02-03T00:00:00.000Z',
        batchStatus: 'ACTIVE',
        quantityAcquired: 3,
        quantitySold: 3,
        quantityRemaining: 0,
        stockRecordedAt: '2026-02-01T00:00:00.000Z',
        batchUpdatedAt: '2026-02-02T00:00:00.000Z',
      }],
      sales: [
        { batchId: 'batch-1', adId: 'item-1', quantity: 1, occurredAt: '2026-02-01T04:00:00.000Z' },
        { batchId: 'batch-1', adId: 'item-1', quantity: 2, occurredAt: '2026-02-01T06:00:00.000Z' },
      ],
    });

    expect(summary.quantitySold).toBe(3);
    expect(summary.unsoldAtEnd).toBe(0);
    expect(summary.exposureHours).toBe(6);
  });
});
