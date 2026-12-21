export type IntelliSokoRecordedSale = {
  amountKes: number;
  quantity?: number | null;
};

export const aggregateIntelliSokoRecordedSales = (records: IntelliSokoRecordedSale[]) => {
  let revenue = 0;
  let quantitySold = 0;
  let hasUnmatchedRevenue = false;

  for (const record of records) {
    const amount = Number(record.amountKes);
    const quantity = Number(record.quantity);
    revenue += Number.isFinite(amount) ? amount : 0;
    if (Number.isFinite(quantity) && quantity > 0) {
      quantitySold += quantity;
    } else if (amount > 0) {
      hasUnmatchedRevenue = true;
    }
  }

  return { revenue, quantitySold, hasUnmatchedRevenue };
};
