export type IntelliSokoSharedCostMethod = 'quantity' | 'revenue' | 'equal';

export const INTELLISOKO_MIN_SCENARIO_PRICE = 0.01;

export type IntelliSokoCostAllocationBatch = {
  id: string;
  quantityAcquired: number;
  revenue: number;
};

export const calculateIntelliSokoSessionClosingCost = (
  batches: Array<{
    quantityAcquired: number;
    unitCost: number;
    transportCost: number;
    marketFees: number;
    allocatedSharedCost: number;
  }>,
  sharedCost: number,
) => batches.length
  ? batches.reduce((total, batch) => (
    total
      + batch.quantityAcquired * batch.unitCost
      + batch.transportCost
      + batch.marketFees
      + batch.allocatedSharedCost
  ), 0)
  : sharedCost;

export const calculateIntelliSokoItemCostPerUnit = (input: {
  quantityAcquired: number;
  unitCost: number;
  transportCost: number;
  marketFees: number;
}) => {
  if (!Number.isFinite(input.quantityAcquired) || input.quantityAcquired <= 0) return null;
  return input.unitCost + (input.transportCost + input.marketFees) / input.quantityAcquired;
};

export const allocateIntelliSokoSharedCost = (
  batches: IntelliSokoCostAllocationBatch[],
  batchId: string,
  sharedCost: number,
  method: IntelliSokoSharedCostMethod,
) => {
  if (!batches.length || sharedCost <= 0) return 0;
  if (method === 'equal') return sharedCost / batches.length;

  const basisForBatch = (batch: IntelliSokoCostAllocationBatch) => method === 'quantity'
    ? Math.max(0, batch.quantityAcquired)
    : Math.max(0, batch.revenue);
  const totalBasis = batches.reduce((sum, batch) => sum + basisForBatch(batch), 0);
  if (totalBasis <= 0) return sharedCost / batches.length;

  const selectedBatch = batches.find(batch => batch.id === batchId);
  if (!selectedBatch) return 0;
  return sharedCost * basisForBatch(selectedBatch) / totalBasis;
};

export const calculateIntelliSokoBatchProfit = (input: {
  revenue: number;
  quantityAcquired: number;
  quantitySold: number;
  unitCost: number;
  transportCost: number;
  marketFees: number;
  allocatedSharedCost: number;
  hasUnmatchedRevenue: boolean;
}) => {
  const directCostPerUnit = input.quantityAcquired > 0
    ? (input.transportCost + input.marketFees) / input.quantityAcquired
    : 0;
  const itemCostPerUnit = calculateIntelliSokoItemCostPerUnit(input);
  const itemCost = input.quantityAcquired * input.unitCost
    + input.transportCost
    + input.marketFees;
  const profitInputsReconciled = !input.hasUnmatchedRevenue
    && Number.isFinite(input.quantitySold)
    && Number.isFinite(input.quantityAcquired)
    && input.quantitySold >= 0
    && input.quantitySold <= input.quantityAcquired;
  // Every item cost captured for the batch belongs to the session item
  // profit calculation, whether or not the unit has sold yet.
  const realizedCost = itemCost;
  const realizedItemProfit = profitInputsReconciled
    ? input.revenue - realizedCost
    : null;
  const realizedPortfolioProfit = realizedItemProfit === null
    ? null
    : realizedItemProfit - input.allocatedSharedCost;
  const fullSessionCost = itemCost + input.allocatedSharedCost;

  return {
    itemCostPerUnit,
    totalCost: fullSessionCost,
    realizedCost,
    itemProfit: realizedItemProfit,
    portfolioProfit: realizedPortfolioProfit,
    profit: realizedItemProfit,
  };
};

export const calculateIntelliSokoScenarioProfit = (input: {
  realizedProfit: number | null;
  unitsSold: number;
  pricePerUnit: number;
  unitCost: number;
  directCostPerUnit: number;
}) => {
  if (input.realizedProfit === null || !Number.isFinite(input.realizedProfit)) return null;
  return input.realizedProfit + input.unitsSold * input.pricePerUnit;
};

export const calculateIntelliSokoScenarioBreakEvenPrice = (input: {
  realizedProfit: number | null;
  unitsSold: number;
  unitCost: number;
  directCostPerUnit: number;
}) => {
  if (
    input.realizedProfit === null
    || !Number.isFinite(input.realizedProfit)
    || !Number.isFinite(input.unitsSold)
    || input.unitsSold <= 0
    || !Number.isFinite(input.unitCost)
    || !Number.isFinite(input.directCostPerUnit)
  ) {
    return { price: null, alreadyProfitableAtZero: false, rawPrice: null };
  }

  const rawPrice = input.unitCost
    + input.directCostPerUnit
    - input.realizedProfit / input.unitsSold;
  if (!Number.isFinite(rawPrice)) return { price: null, alreadyProfitableAtZero: false, rawPrice: null };

  return {
    price: Math.max(0, rawPrice),
    alreadyProfitableAtZero: rawPrice < 0,
    rawPrice,
  };
};
