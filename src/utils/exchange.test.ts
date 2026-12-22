jest.mock('aws-amplify/api', () => {
  const graphql = jest.fn();
  return {
    generateClient: jest.fn(() => ({ graphql })),
    __mockGraphql: graphql,
  };
});

import {
  convertCHFToUserCurrency,
  convertUserCurrencyToCHF,
  formatAmountSync,
} from './exchange';

const mockGraphql = require('aws-amplify/api').__mockGraphql as jest.Mock;

describe('CHF-based currency conversion', () => {
  beforeEach(() => {
    mockGraphql.mockReset();
  });

  it('converts user input to CHF using the selling rate', async () => {
    mockGraphql.mockImplementation(async ({ variables }: { variables?: { cur?: string } }) => ({
      data: {
        getExRates: variables?.cur === 'KES'
          ? { sellingPrice: '125', buyingPrice: '120', symbol: 'Ksh' }
          : null,
      },
    }));

    await expect(convertUserCurrencyToCHF(250, 'Kenya')).resolves.toBe(2);
  });

  it('converts CHF for display using the buying rate and finds currency-keyed rates', async () => {
    mockGraphql.mockImplementation(async ({ variables }: { variables?: { cur?: string } }) => ({
      data: {
        getExRates: variables?.cur === 'KES'
          ? { sellingPrice: '125', buyingPrice: '120', symbol: 'Ksh' }
          : null,
      },
    }));

    await expect(convertCHFToUserCurrency(2, 'Kenya')).resolves.toBe(240);
    expect(formatAmountSync(2, 'Kenya', {
      KES: { buyingPrice: '120', symbol: 'Ksh' },
    })).toBe('Ksh 240.00');
  });

  it('does not silently treat an unavailable rate as a one-to-one conversion', async () => {
    mockGraphql.mockResolvedValue({
      data: { getExRates: null, listExRates: { items: [] } },
    });

    await expect(convertUserCurrencyToCHF(250, 'Kenya')).rejects.toThrow(
      'Missing valid user-currency-to-CHF rate',
    );
    expect(formatAmountSync(250, 'Kenya', null)).toBe('CHF 250.00');
  });

  it('keeps CHF input and display values unchanged', async () => {
    await expect(convertUserCurrencyToCHF(0.4, 'CH')).resolves.toBe(0.4);
    await expect(convertCHFToUserCurrency(0.4, 'CHF')).resolves.toBe(0.4);
    expect(formatAmountSync(0.4, 'Switzerland', null)).toBe('CHF 0.40');
    expect(mockGraphql).not.toHaveBeenCalled();
  });
});
