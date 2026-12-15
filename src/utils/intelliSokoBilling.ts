export const calculateIntelliSokoScenarioFee = (sessionFee: number) => {
  if (!Number.isFinite(sessionFee) || sessionFee < 0) {
    throw new Error('IntelliSoko session fee must be a non-negative number.');
  }
  return sessionFee / 4;
};
