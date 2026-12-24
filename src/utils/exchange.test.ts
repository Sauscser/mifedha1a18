jest.mock('aws-amplify/api', () => {
  const graphql = jest.fn();
  return {
    generateClient: jest.fn(() => ({ graphql })),
    __mockGraphql: graphql,
  };
});

import {
  buildCHFBasedRatesFromLive,
  convertCHFToUserCurrency,
  convertUserCurrencyToCHF,
  formatAmountSync,
  getExchangeRateFromMap,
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

  it('resolves rate maps by country code and currency ISO key', () => {
    const rates = {
      KES: { sellingPrice: '125', buyingPrice: '120', symbol: 'Ksh' },
    };

    expect(getExchangeRateFromMap('KE', rates)).toEqual({
      sellingPrice: 125,
      buyingPrice: 120,
      symbol: 'Ksh',
    });
    expect(getExchangeRateFromMap('Kenya', rates)).toEqual({
      sellingPrice: 125,
      buyingPrice: 120,
      symbol: 'Ksh',
    });
  });

  it('builds live exchange rates using the database rate key', () => {
    expect(buildCHFBasedRatesFromLive(
      { KES: 120, USD: 1.1 },
      {
        KES: { symbol: 'Ksh' },
        USD: { symbol: '$' },
        CHF: { symbol: 'CHF' },
      },
    )).toEqual({
      KES: { buyingPrice: 120, sellingPrice: 120, symbol: 'Ksh' },
      USD: { buyingPrice: 1.1, sellingPrice: 1.1, symbol: '$' },
      CHF: { buyingPrice: 1, sellingPrice: 1, symbol: 'CHF' },
    });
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
