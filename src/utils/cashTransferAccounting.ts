export type CashTransferFeeSplit = {
  benefitPerParty: number;
  benefitAmount: number;
  companyFee: number;
};

export type CashTransferBenefitParty = {
  role: 'sender' | 'receiver';
  accountKey: string;
  name: string;
  accountType: 'Business' | 'Individual';
  eligible: boolean;
};

export type CashTransferBenefitAllocation = {
  benefactorAc: string;
  benefactorPhone: string;
  beneficiaryAc: string;
  beneficiaryPhone: string;
  beneficiaryType: 'Biz' | 'Pal';
  beneficiaryRole: CashTransferBenefitParty['role'];
};

export function createCashTransferBenefitAllocations(
  sender: CashTransferBenefitParty,
  receiver: CashTransferBenefitParty,
  benefitPerParty: number,
): CashTransferBenefitAllocation[] {
  if (!Number.isFinite(benefitPerParty) || benefitPerParty <= 0) return [];

  return [
    { benefactor: receiver, beneficiary: sender },
    { benefactor: sender, beneficiary: receiver },
  ]
    .filter(({ beneficiary }) => beneficiary.eligible)
    .map(({ benefactor, beneficiary }) => ({
      benefactorAc: benefactor.accountKey,
      benefactorPhone: benefactor.name,
      beneficiaryAc: beneficiary.accountKey,
      beneficiaryPhone: beneficiary.name,
      beneficiaryType: beneficiary.accountType === 'Business' ? 'Biz' : 'Pal',
      beneficiaryRole: beneficiary.role,
    }));
}

export function calculateCashTransferFeeSplit(
  fee: number,
  benefitRate: number,
  eligibleParties: number,
): CashTransferFeeSplit | null {
  if (
    !Number.isFinite(fee) ||
    fee < 0 ||
    !Number.isFinite(benefitRate) ||
    benefitRate < 0 ||
    !Number.isInteger(eligibleParties) ||
    eligibleParties < 0 ||
    benefitRate * eligibleParties > 1
  ) {
    return null;
  }

  const maximumPerParty = eligibleParties > 0 ? Math.floor(fee / eligibleParties) : 0;
  const benefitPerParty = Math.min(Math.round(fee * benefitRate), maximumPerParty);
  const benefitAmount = benefitPerParty * eligibleParties;

  return {
    benefitPerParty,
    benefitAmount,
    companyFee: fee - benefitAmount,
  };
}
