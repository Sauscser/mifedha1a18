import {
  getIntelliSokoBusinessSessionCacheKey,
  getIntelliSokoSessionCacheKey,
} from './intelliSokoSessionStorage';

describe('intelliSoko session cache keys', () => {
  it('keeps each cloud session separate for one business', () => {
    expect(getIntelliSokoSessionCacheKey('business-1', 'session-acd'))
      .toBe('intelliSoko:session:business-1:session-acd');
    expect(getIntelliSokoSessionCacheKey('business-1', 'session-bef'))
      .toBe('intelliSoko:session:business-1:session-bef');
  });

  it('preserves the business-only key for legacy drafts', () => {
    expect(getIntelliSokoBusinessSessionCacheKey('business-1'))
      .toBe('intelliSoko:session:business-1');
    expect(getIntelliSokoSessionCacheKey('business-1'))
      .toBe('intelliSoko:session:business-1');
  });
});
