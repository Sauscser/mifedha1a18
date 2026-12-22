export type IntelliSokoClosedProjectionMode = 'AT_CLOSE' | 'PLANNED_DEADLINE';

export type IntelliSokoSessionTimeWindow = {
  asOfAt: number;
  deadlineAt: number;
  recordsEndAt: number;
};

export const resolveIntelliSokoSessionTimeWindow = (input: {
  closedAt: number | null;
  plannedDeadlineAt: number;
  nowAt: number;
  mode: IntelliSokoClosedProjectionMode;
}): IntelliSokoSessionTimeWindow => {
  const isClosed = input.closedAt !== null && Number.isFinite(input.closedAt);
  const closeTime = isClosed ? input.closedAt as number : input.nowAt;

  return {
    asOfAt: closeTime,
    deadlineAt: isClosed && input.mode === 'AT_CLOSE' ? closeTime : input.plannedDeadlineAt,
    recordsEndAt: isClosed ? closeTime : input.nowAt,
  };
};
