import {
  allocateIntelliSokoSharedCost,
  calculateIntelliSokoItemCostPerUnit,
  calculateIntelliSokoBatchProfit,
  calculateIntelliSokoSessionClosingCost,
  calculateIntelliSokoScenarioBreakEvenPrice,
  calculateIntelliSokoScenarioProfit,
} from './intelliSokoProfit';

describe('allocateIntelliSokoSharedCost', () => {
  const batches = [
    { id: 'a', quantityAcquired: 2, revenue: 300 },
    { id: 'b', quantityAcquired: 6, revenue: 100 },
  ];

  it('allocates shared cost by the selected batch basis', () => {
    expect(allocateIntelliSokoSharedCost(batches, 'a', 80, 'quantity')).toBe(20);
    expect(allocateIntelliSokoSharedCost(batches, 'a', 80, 'revenue')).toBe(60);
    expect(allocateIntelliSokoSharedCost(batches, 'a', 80, 'equal')).toBe(40);
  });

  it('splits evenly when the selected basis has no values', () => {
    const noSales = batches.map(batch => ({ ...batch, revenue: 0 }));
    expect(allocateIntelliSokoSharedCost(noSales, 'a', 60, 'revenue')).toBe(30);
  });

  it('allocates the entire shared cost across all batches', () => {
    const allocations = batches.map(batch =>
      allocateIntelliSokoSharedCost(batches, batch.id, 80, 'quantity'),
    );
    expect(allocations.reduce((total, allocation) => total + allocation, 0)).toBe(80);
  });

  it('deducts shared cost exactly once from combined profit when item costs are zero', () => {
    const profits = batches.map(batch => {
      const allocatedSharedCost = allocateIntelliSokoSharedCost(batches, batch.id, 80, 'quantity');
      return calculateIntelliSokoBatchProfit({
        revenue: batch.revenue,
        quantityAcquired: batch.quantityAcquired,
        quantitySold: 1,
        unitCost: 0,
        transportCost: 0,
        marketFees: 0,
        allocatedSharedCost,
        hasUnmatchedRevenue: false,
      }).profit;
    });

    expect(profits.reduce((total, profit) => total + (profit || 0), 0)).toBe(400);
  });
});

describe('calculateIntelliSokoSessionClosingCost', () => {
  it('records all acquired item costs, shared costs, and unsold stock write-offs', () => {
    expect(calculateIntelliSokoSessionClosingCost([
      {
        quantityAcquired: 10,
        unitCost: 100,
        transportCost: 200,
        marketFees: 100,
        allocatedSharedCost: 50,
      },
    ], 50)).toBe(1350);
  });

  it('records session shared costs when a session has no batches', () => {
    expect(calculateIntelliSokoSessionClosingCost([], 75)).toBe(75);
  });
});

describe('calculateIntelliSokoBatchProfit', () => {
  it('combines legacy batch-level direct costs into an all-in item cost per unit', () => {
    expect(calculateIntelliSokoItemCostPerUnit({
      quantityAcquired: 10,
      unitCost: 100,
      transportCost: 200,
      marketFees: 100,
    })).toBe(130);
    expect(calculateIntelliSokoItemCostPerUnit({
      quantityAcquired: 0,
      unitCost: 100,
      transportCost: 200,
      marketFees: 100,
    })).toBeNull();
  });

  it('subtracts unit purchase, direct and allocated shared costs', () => {
    const metrics = calculateIntelliSokoBatchProfit({
      revenue: 900,
      quantityAcquired: 10,
      quantitySold: 4,
      unitCost: 100,
      transportCost: 200,
      marketFees: 100,
      allocatedSharedCost: 50,
      hasUnmatchedRevenue: false,
    });

    expect(metrics.itemCostPerUnit).toBe(130);
    expect(metrics.totalCost).toBe(1350);
    expect(metrics.realizedCost).toBe(1300);
    expect(metrics.itemProfit).toBe(-400);
    expect(metrics.portfolioProfit).toBe(-450);
    expect(metrics.profit).toBe(-400);
  });

  it('does not report profit when sales revenue and recognized quantities do not reconcile', () => {
    const metrics = calculateIntelliSokoBatchProfit({
      revenue: 600,
      quantityAcquired: 0,
      quantitySold: 0,
      unitCost: 0,
      transportCost: 0,
      marketFees: 0,
      allocatedSharedCost: 0,
      hasUnmatchedRevenue: true,
    });

    expect(metrics.profit).toBeNull();
    expect(metrics.itemCostPerUnit).toBeNull();
  });

  it('treats zero itemized costs as valid and still deducts allocated shared costs', () => {
    const metrics = calculateIntelliSokoBatchProfit({
      revenue: 500,
      quantityAcquired: 10,
      quantitySold: 2,
      unitCost: 0,
      transportCost: 0,
      marketFees: 0,
      allocatedSharedCost: 75,
      hasUnmatchedRevenue: false,
    });

    expect(metrics.itemCostPerUnit).toBe(0);
    expect(metrics.totalCost).toBe(75);
    expect(metrics.realizedCost).toBe(0);
    expect(metrics.itemProfit).toBe(500);
    expect(metrics.portfolioProfit).toBe(425);
    expect(metrics.profit).toBe(500);
  });

  it('includes shared session cost in profit even before any sale', () => {
    const metrics = calculateIntelliSokoBatchProfit({
      revenue: 0,
      quantityAcquired: 10,
      quantitySold: 0,
      unitCost: 0,
      transportCost: 0,
      marketFees: 0,
      allocatedSharedCost: 75,
      hasUnmatchedRevenue: false,
    });

    expect(metrics.itemProfit).toBe(0);
    expect(metrics.portfolioProfit).toBe(-75);
    expect(metrics.profit).toBe(0);
  });

  it('reports all captured item and shared costs as loss before any sale', () => {
    const metrics = calculateIntelliSokoBatchProfit({
      revenue: 0,
      quantityAcquired: 21,
      quantitySold: 0,
      unitCost: 10500,
      transportCost: 0,
      marketFees: 0,
      allocatedSharedCost: 4500,
      hasUnmatchedRevenue: false,
    });

    expect(metrics.totalCost).toBe(225000);
    expect(metrics.itemProfit).toBe(-220500);
    expect(metrics.portfolioProfit).toBe(-225000);
    expect(metrics.profit).toBe(-220500);
  });

  it('does not report profit when recorded sales exceed acquired stock', () => {
    const metrics = calculateIntelliSokoBatchProfit({
      revenue: 500,
      quantityAcquired: 1,
      quantitySold: 2,
      unitCost: 0,
      transportCost: 0,
      marketFees: 0,
      allocatedSharedCost: 75,
      hasUnmatchedRevenue: false,
    });

    expect(metrics.profit).toBeNull();
  });
});

describe('calculateIntelliSokoScenarioProfit', () => {
  it('projects using the all-in per-item cost, including legacy batch costs', () => {
    const itemCostPerUnit = calculateIntelliSokoItemCostPerUnit({
      quantityAcquired: 10,
      unitCost: 100,
      transportCost: 200,
      marketFees: 100,
    });

    expect(calculateIntelliSokoScenarioProfit({
      realizedProfit: 0,
      unitsSold: 5,
      pricePerUnit: 200,
      unitCost: itemCostPerUnit ?? 0,
      directCostPerUnit: 0,
    })).toBe(1000);
  });

  it('adds forecast contribution to realized profit without charging shared costs twice', () => {
    expect(calculateIntelliSokoScenarioProfit({
      realizedProfit: 75,
      unitsSold: 4,
      pricePerUnit: 100,
      unitCost: 0,
      directCostPerUnit: 0,
    })).toBe(475);
  });

  it('retains the profit from completed sales when no stock remains to forecast', () => {
    const realized = calculateIntelliSokoBatchProfit({
      revenue: 5 * 283 + 7 * 120,
      quantityAcquired: 12,
      quantitySold: 12,
      unitCost: 100,
      transportCost: 0,
      marketFees: 0,
      allocatedSharedCost: 0,
      hasUnmatchedRevenue: false,
    });

    expect(calculateIntelliSokoScenarioProfit({
      realizedProfit: realized.profit,
      unitsSold: 0,
      pricePerUnit: 283,
      unitCost: 100,
      directCostPerUnit: 0,
    })).toBe(1055);
  });

  it('does not report a scenario profit when realized sales do not reconcile', () => {
    expect(calculateIntelliSokoScenarioProfit({
      realizedProfit: null,
      unitsSold: 4,
      pricePerUnit: 100,
      unitCost: 0,
      directCostPerUnit: 0,
    })).toBeNull();
  });
});

describe('calculateIntelliSokoScenarioBreakEvenPrice', () => {
  it('uses zero as the feasible price boundary when prior profit already covers forecast costs', () => {
    expect(calculateIntelliSokoScenarioBreakEvenPrice({
      realizedProfit: 120,
      unitsSold: 2,
      unitCost: 40,
      directCostPerUnit: 15,
    })).toEqual({
      price: 0,
      alreadyProfitableAtZero: true,
      rawPrice: -5,
    });
  });

  it('returns a positive break-even price without the zero-price flag', () => {
    expect(calculateIntelliSokoScenarioBreakEvenPrice({
      realizedProfit: 0,
      unitsSold: 2,
      unitCost: 40,
      directCostPerUnit: 15,
    })).toEqual({
      price: 55,
      alreadyProfitableAtZero: false,
      rawPrice: 55,
    });
  });

  it('reports exact zero as break-even rather than already profitable', () => {
    expect(calculateIntelliSokoScenarioBreakEvenPrice({
      realizedProfit: 110,
      unitsSold: 2,
      unitCost: 40,
      directCostPerUnit: 15,
    })).toEqual({
      price: 0,
      alreadyProfitableAtZero: false,
      rawPrice: 0,
    });
  });

  it('does not report break-even without reconciled profit or forecast units', () => {
    expect(calculateIntelliSokoScenarioBreakEvenPrice({
      realizedProfit: null,
      unitsSold: 2,
      unitCost: 40,
      directCostPerUnit: 15,
    })).toEqual({ price: null, alreadyProfitableAtZero: false, rawPrice: null });
    expect(calculateIntelliSokoScenarioBreakEvenPrice({
      realizedProfit: 10,
      unitsSold: 0,
      unitCost: 40,
      directCostPerUnit: 15,
    })).toEqual({ price: null, alreadyProfitableAtZero: false, rawPrice: null });
  });
});
