export const getIntelliSokoBusinessSessionCacheKey = (businessAccount: string) =>
  `intelliSoko:session:${businessAccount}`;

export const getIntelliSokoSessionCacheKey = (
  businessAccount: string,
  sessionId?: string | null,
) => sessionId
  ? `${getIntelliSokoBusinessSessionCacheKey(businessAccount)}:${sessionId}`
  : getIntelliSokoBusinessSessionCacheKey(businessAccount);
