// 받은 타임라인에서 t 초의 차 상태를 계산한다. t 가 받은 끝(upTo)을 넘으면 upTo 로 본다.
import { GRID_GAP, RACE_SECONDS } from '../sim/race';
import type { RoundPublic, Tyre } from '../sim/round';
import type { TimelineSlice } from '../sim/slice';

export interface CarState {
  car: number;
  pos: number; // 1부터
  dist: number; // 바퀴 단위
  gap: number | null; // 선두와 초, 선두는 0
  tyre: Tyre;
  retired: boolean;
  finished: boolean;
  inPit: boolean;
  pitLeft: number | null; // 피트에 멈춰 있는 남은 초 (잃은 시간이 있는 기록만)
}

const PIT_SHOW = 4; // 잃은 시간이 없는 옛 기록: 피트에 들어간 뒤 이만큼 "피트" 로 보인다
const STOP_MAX = 0.7; // 멈춘 시간은 그 구간 시간의 이 비율까지 (세이프티카 중 피트는 구간이 짧다)

export function carStates(pub: RoundPublic, race: TimelineSlice, t: number): CarState[] {
  const tt = Math.max(0, Math.min(t, race.upTo));
  const segs = race.segs, total = race.laps * segs;
  const slot = new Map(pub.grid.map((car, i) => [car, i]));
  const outAt = new Map(race.retires.map((r) => [r.car, r.t]));

  const rows = race.cross.map((c, car) => {
    let i = 0;
    while (i < c.length && c[i] <= tt) i++;
    const k = race.start[car] + i; // 지난 경계 수
    const retired = (outAt.get(car) ?? Infinity) <= tt;
    let dist = k / segs;
    const next = c[i];
    let tyre = race.startTyre[car];
    let inPit = false;
    let pitLeft: number | null = null;
    let stopEnd = -Infinity; // 이 구간이 피트로 시작했으면 멈춤이 끝나는 시각
    for (const p of race.pits)
      if (p.car === car && p.t <= tt) {
        tyre = p.to;
        if (p.loss === undefined) inPit = tt < p.t + PIT_SHOW;
        else if (k > 0 && p.t === c[i - 1] && next !== undefined) stopEnd = p.t + Math.min(p.loss, STOP_MAX * (next - p.t));
      }
    if (!retired && k < total && next !== undefined) {
      const t0 = k === 0 ? 0 : Math.max(c[i - 1], stopEnd);
      const d0 = k === 0 ? -(slot.get(car) ?? 0) * GRID_GAP : dist;
      if (tt < stopEnd) {
        inPit = true;
        pitLeft = stopEnd - tt;
      } else dist = d0 + ((1 / segs + (k === 0 ? -d0 : 0)) * (tt - t0)) / (next - t0);
    } else if (k === 0) dist = -(slot.get(car) ?? 0) * GRID_GAP;
    return { car, k, last: i > 0 ? c[i - 1] : 0, dist, retired, finished: k >= total, tyre, inPit, pitLeft, out: outAt.get(car) ?? 0 };
  });

  let order: typeof rows;
  if (race.finish && tt >= RACE_SECONDS) order = race.finish.map((car) => rows[car]);
  else {
    const running = rows.filter((r) => !r.retired).sort((a, b) => b.dist - a.dist || a.last - b.last);
    const out = rows.filter((r) => r.retired).sort((a, b) => b.k - a.k || b.out - a.out);
    order = running.concat(out);
  }

  const lead = order[0];
  const leadAt = (k: number) => race.cross[lead.car][k - 1 - race.start[lead.car]];
  return order.map((r, i) => {
    let gap: number | null = null;
    if (!r.retired) {
      if (r === lead) gap = 0;
      else if (r.k > 0 && leadAt(r.k) !== undefined) gap = Math.round((r.last - leadAt(r.k)) * 10) / 10;
    }
    return { car: r.car, pos: i + 1, dist: r.dist, gap, tyre: r.tyre, retired: r.retired, finished: r.finished, inPit: r.inPit, pitLeft: r.pitLeft };
  });
}

export function wetAt(race: TimelineSlice, t: number): number {
  const w = race.wet;
  const tt = Math.min(t, race.upTo);
  if (!w.length) return 0;
  if (tt <= w[0].t) return w[0].wetness;
  for (let i = 1; i < w.length; i++)
    if (tt <= w[i].t) return w[i - 1].wetness + ((w[i].wetness - w[i - 1].wetness) * (tt - w[i - 1].t)) / (w[i].t - w[i - 1].t || 1);
  return w[w.length - 1].wetness;
}
