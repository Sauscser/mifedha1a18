import { resolveIntelliSokoSessionTimeWindow } from './intelliSokoSessionTime';

describe('resolveIntelliSokoSessionTimeWindow', () => {
  const closedAt = Date.parse('2025-02-01T10:00:00.000Z');
  const plannedDeadlineAt = Date.parse('2025-02-05T10:00:00.000Z');
  const nowAt = Date.parse('2025-02-10T10:00:00.000Z');

  it('uses the close time as the feedback cutoff for a closed session', () => {
    expect(resolveIntelliSokoSessionTimeWindow({
      closedAt,
      plannedDeadlineAt,
      nowAt,
      mode: 'AT_CLOSE',
    })).toEqual({
      asOfAt: closedAt,
      deadlineAt: closedAt,
      recordsEndAt: closedAt,
    });
  });

  it('keeps the planned deadline as a separate what-if horizon without including later records', () => {
    expect(resolveIntelliSokoSessionTimeWindow({
      closedAt,
      plannedDeadlineAt,
      nowAt,
      mode: 'PLANNED_DEADLINE',
    })).toEqual({
      asOfAt: closedAt,
      deadlineAt: plannedDeadlineAt,
      recordsEndAt: closedAt,
    });
  });

  it('keeps actual live-session records through now after the planned deadline', () => {
    expect(resolveIntelliSokoSessionTimeWindow({
      closedAt: null,
      plannedDeadlineAt,
      nowAt,
      mode: 'PLANNED_DEADLINE',
    })).toEqual({
      asOfAt: nowAt,
      deadlineAt: plannedDeadlineAt,
      recordsEndAt: nowAt,
    });
  });

  it('keeps the planned deadline separate from the live-session actuals cutoff', () => {
    const futureDeadlineAt = Date.parse('2025-02-15T10:00:00.000Z');
    expect(resolveIntelliSokoSessionTimeWindow({
      closedAt: null,
      plannedDeadlineAt: futureDeadlineAt,
      nowAt,
      mode: 'PLANNED_DEADLINE',
    })).toEqual({
      asOfAt: nowAt,
      deadlineAt: futureDeadlineAt,
      recordsEndAt: nowAt,
    });
  });
});
