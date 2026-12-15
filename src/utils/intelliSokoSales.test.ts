import { aggregateIntelliSokoRecordedSales } from './intelliSokoSales';

describe('aggregateIntelliSokoRecordedSales', () => {
  it('counts matched historical sales independently of when stock was recorded', () => {
    const result = aggregateIntelliSokoRecordedSales([
      { amountKes: 1200, quantity: 2 },
      { amountKes: 500, quantity: 1 },
    ]);

    expect(result).toEqual({ revenue: 1700, quantitySold: 3, hasUnmatchedRevenue: false });
  });

  it('marks positive revenue without a valid quantity as unreconciled', () => {
    const result = aggregateIntelliSokoRecordedSales([
      { amountKes: 1200, quantity: 2 },
      { amountKes: 500 },
      { amountKes: 0, quantity: 0 },
    ]);

    expect(result).toEqual({ revenue: 1700, quantitySold: 2, hasUnmatchedRevenue: true });
  });
});
