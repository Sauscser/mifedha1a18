export type PayCashPurchaseTotals = {
  itemSubtotal: number;
  fee: number;
  benefitPerParty: number;
  companyFee: number;
  amountDue: number;
};

export function parsePayCashItemNumbers(value: string): number[] | null {
  const entries = value.trim().split(/[,\s;]+/).filter(Boolean);
  if (entries.length === 0 || entries.some(entry => !/^\d+$/.test(entry))) return null;

  const numbers = entries.map(Number);
  if (numbers.some(number => !Number.isSafeInteger(number) || number <= 0)) return null;
  return Array.from(new Set(numbers));
}

export function calculatePayCashPurchaseTotals(
  items: Array<{ price: number; quantity: number }>,
  feeRate: number,
  benefitRate: number,
): PayCashPurchaseTotals | null {
  if (
    items.length === 0 ||
    !Number.isFinite(feeRate) ||
    feeRate < 0 ||
    !Number.isFinite(benefitRate) ||
    benefitRate < 0 ||
    benefitRate * 2 > 1
  ) {
    return null;
  }

  if (items.some(({ price, quantity }) =>
    !Number.isFinite(price) ||
    price <= 0 ||
    !Number.isInteger(quantity) ||
    quantity <= 0
  )) {
    return null;
  }

  const itemSubtotal = items.reduce((total, { price, quantity }) => total + price * quantity, 0);
  const fee = itemSubtotal * feeRate;
  const benefitPerParty = Number((fee * benefitRate).toFixed(4));
  const companyFee = fee - benefitPerParty * 2;
  const amountDue = itemSubtotal + fee;

  if (![itemSubtotal, fee, benefitPerParty, companyFee, amountDue].every(Number.isFinite)) {
    return null;
  }

  return { itemSubtotal, fee, benefitPerParty, companyFee, amountDue };
}
