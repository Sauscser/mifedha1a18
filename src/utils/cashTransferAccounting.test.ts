import {
  calculateCashTransferFeeSplit,
  createCashTransferBenefitAllocations,
} from './cashTransferAccounting';

describe('createCashTransferBenefitAllocations', () => {
  it('records reciprocal allocations with each beneficiary account type', () => {
    expect(createCashTransferBenefitAllocations(
      {
        role: 'sender',
        accountKey: 'Biz-1',
        name: 'Business sender',
        accountType: 'Business',
        eligible: true,
      },
      {
        role: 'receiver',
        accountKey: 'person@example.com',
        name: 'Individual receiver',
        accountType: 'Individual',
        eligible: true,
      },
      3,
    )).toEqual([
      {
        benefactorAc: 'person@example.com',
        benefactorPhone: 'Individual receiver',
        beneficiaryAc: 'Biz-1',
        beneficiaryPhone: 'Business sender',
        beneficiaryType: 'Biz',
        beneficiaryRole: 'sender',
      },
      {
        benefactorAc: 'Biz-1',
        benefactorPhone: 'Business sender',
        beneficiaryAc: 'person@example.com',
        beneficiaryPhone: 'Individual receiver',
        beneficiaryType: 'Pal',
        beneficiaryRole: 'receiver',
      },
    ]);
  });

  it('does not allocate benefits to ineligible public businesses', () => {
    const allocations = createCashTransferBenefitAllocations(
      {
        role: 'sender',
        accountKey: 'Public-Biz',
        name: 'Public sender',
        accountType: 'Business',
        eligible: false,
      },
      {
        role: 'receiver',
        accountKey: 'Private-Biz',
        name: 'Private receiver',
        accountType: 'Business',
        eligible: true,
      },
      3,
    );

    expect(allocations).toEqual([
      {
        benefactorAc: 'Public-Biz',
        benefactorPhone: 'Public sender',
        beneficiaryAc: 'Private-Biz',
        beneficiaryPhone: 'Private receiver',
        beneficiaryType: 'Biz',
        beneficiaryRole: 'receiver',
      },
    ]);
  });

  it('does not create allocation records for zero-valued benefits', () => {
    expect(createCashTransferBenefitAllocations(
      {
        role: 'sender',
        accountKey: 'Biz-1',
        name: 'Business sender',
        accountType: 'Business',
        eligible: true,
      },
      {
        role: 'receiver',
        accountKey: 'person@example.com',
        name: 'Individual receiver',
        accountType: 'Individual',
        eligible: true,
      },
      0,
    )).toEqual([]);
  });
});

describe('calculateCashTransferFeeSplit', () => {
  it('splits the fee between two eligible beneficiaries and the company', () => {
    expect(calculateCashTransferFeeSplit(100, 0.3, 2)).toEqual({
      benefitPerParty: 30,
      benefitAmount: 60,
      companyFee: 40,
    });
  });

  it('leaves the remaining fee with the company when only one party qualifies', () => {
    expect(calculateCashTransferFeeSplit(100, 0.3, 1)).toEqual({
      benefitPerParty: 30,
      benefitAmount: 30,
      companyFee: 70,
    });
  });

  it('does not allocate more than a small fee when rounding each share', () => {
    expect(calculateCashTransferFeeSplit(1, 0.5, 2)).toEqual({
      benefitPerParty: 0,
      benefitAmount: 0,
      companyFee: 1,
    });
  });

  it('rejects invalid rates and allocations exceeding the fee', () => {
    expect(calculateCashTransferFeeSplit(100, 0.51, 2)).toBeNull();
    expect(calculateCashTransferFeeSplit(100, -0.1, 1)).toBeNull();
  });
});
