export const calculateIntelliSokoScenarioFee = (trialFee: number) => {
  if (!Number.isFinite(trialFee) || trialFee < 0) {
    throw new Error('IntelliSoko trial fee must be a non-negative number.');
  }
  return trialFee;
};
