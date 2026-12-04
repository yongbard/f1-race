// 회차 번호와 시각. 회차 0 = 2026-11-30 00:00 KST, 4분마다 한 회차 (경기 2분 + 시상·쉬기 2분).

export const EPOCH_MS = Date.UTC(2026, 10, 29, 15);
export const ROUND_MS = 240_000;
export const RACE_MS = 120_000;

export const roundAt = (ms: number): number => Math.floor((ms - EPOCH_MS) / ROUND_MS);
export const roundStart = (n: number): number => EPOCH_MS + n * ROUND_MS;

export function phaseAt(ms: number): { round: number; phase: 'race' | 'podium'; elapsed: number } {
  const round = roundAt(ms);
  const elapsed = ms - roundStart(round);
  return { round, phase: elapsed < RACE_MS ? 'race' : 'podium', elapsed };
}
