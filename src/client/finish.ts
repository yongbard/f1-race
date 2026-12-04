// 결승 슬로모션: 1위가 결승선을 지나기 2초 전부터 1초 뒤까지 화면 시각을 0.3배로 늦추고, 그 뒤 2배로 실제 시각을 따라잡는다.
// 화면 시각은 언제나 실제(받은 데이터) 시각보다 늦거나 같아서 받은 데이터 끝을 넘지 않는다.
import type { TimelineSlice } from '../sim/slice';

export const SLOW = 0.3, SLOW_BEFORE = 2, SLOW_AFTER = 1, CATCH = 2;

/** 1위가 마지막 경계(결승선)를 지난 시각. 받은 조각에 아직 없거나 아무도 못 들어왔으면 null */
export function leaderFinish(race: TimelineSlice): number | null {
  const total = race.laps * race.segs;
  let best: number | null = null;
  race.cross.forEach((c, car) => {
    if (race.start[car] + c.length < total || !c.length) return;
    const t = c[c.length - 1];
    if (best === null || t < best) best = t;
  });
  return best;
}

const slowEnd = (tFin: number) => tFin - SLOW_BEFORE + (SLOW_BEFORE + SLOW_AFTER) / SLOW; // 느린 구간이 끝나는 실제 시각

/** 실제 경기 시각(초) → 화면에 그릴 경기 시각 */
export function displayTime(real: number, tFin: number | null): number {
  if (tFin === null) return real;
  const a = tFin - SLOW_BEFORE, r1 = slowEnd(tFin);
  if (real <= a) return real;
  if (real < r1) return a + SLOW * (real - a);
  const lag = r1 - (tFin + SLOW_AFTER);
  if (real < r1 + lag / (CATCH - 1)) return tFin + SLOW_AFTER + CATCH * (real - r1);
  return real;
}

/** 지금 느리게 보여 주는 중인가 */
export const slowing = (real: number, tFin: number | null) => tFin !== null && real > tFin - SLOW_BEFORE && real < slowEnd(tFin);
