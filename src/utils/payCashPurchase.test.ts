import {
  calculatePayCashPurchaseTotals,
  parsePayCashItemNumbers,
} from './payCashPurchase';

describe('parsePayCashItemNumbers', () => {
  it('accepts multiple positive item numbers and removes duplicates', () => {
    expect(parsePayCashItemNumbers('1, 2; 2 3')).toEqual([1, 2, 3]);
  });

  it('rejects empty, non-numeric, zero, and unsafe item numbers', () => {
    expect(parsePayCashItemNumbers('')).toBeNull();
    expect(parsePayCashItemNumbers('1, x')).toBeNull();
    expect(parsePayCashItemNumbers('0')).toBeNull();
    expect(parsePayCashItemNumbers('9007199254740992')).toBeNull();
  });
});

describe('calculatePayCashPurchaseTotals', () => {
  it('splits the purchase fee between buyer benefit, seller benefit, and company', () => {
    expect(calculatePayCashPurchaseTotals(
      [{ price: 100, quantity: 2 }],
      0.1,
      0.3,
    )).toEqual({
      itemSubtotal: 200,
      fee: 20,
      benefitPerParty: 6,
      companyFee: 8,
      amountDue: 220,
    });
  });

  it('rejects invalid items and benefit rates that exceed the fee', () => {
    expect(calculatePayCashPurchaseTotals([{ price: 0, quantity: 1 }], 0.1, 0.3)).toBeNull();
    expect(calculatePayCashPurchaseTotals([{ price: 100, quantity: 1 }], 0.1, 0.51)).toBeNull();
  });
});
