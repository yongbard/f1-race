// 타임라인을 시각으로 자르고(서버) 이어 붙인다(화면). 자른 조각에는 upTo 뒤의 내용이 없다.
import { RACE_SECONDS, type Timeline } from './race';

export interface TimelineSlice extends Omit<Timeline, 'cross' | 'finish'> {
  from: number; // 이 조각은 시각 (from, upTo] 의 내용
  upTo: number;
  start: number[]; // 차마다 이 조각 첫 통과의 경계 번호 (0부터)
  cross: number[][];
  finish: number[] | null; // upTo ≥ RACE_SECONDS 일 때만
}

const inRange = (t: number, from: number, upTo: number) => t > from && t <= upTo;

export function sliceTimeline(tl: Timeline, from: number, upTo: number): TimelineSlice {
  const start: number[] = [];
  const cross = tl.cross.map((c) => {
    let i = 0;
    while (i < c.length && c[i] <= from) i++;
    start.push(i);
    let j = i;
    while (j < c.length && c[j] <= upTo) j++;
    return c.slice(i, j);
  });
  return {
    round: tl.round,
    laps: tl.laps,
    segs: tl.segs,
    startTyre: tl.startTyre,
    from,
    upTo,
    start,
    cross,
    pits: tl.pits.filter((p) => inRange(p.t, from, upTo)),
    retires: tl.retires.filter((r) => inRange(r.t, from, upTo)),
    // 이 구간에 걸친 세이프티카, 끝은 upTo 로 자른다 (언제 끝날지 미리 알려 주지 않는다)
    sc: tl.sc.filter((s) => s.from <= upTo && s.to > from).map((s) => ({ from: s.from, to: Math.min(s.to, upTo) })),
    wet: tl.wet.filter((w) => (from < 0 ? w.t <= upTo : inRange(w.t, from, upTo))),
    finish: upTo >= RACE_SECONDS ? tl.finish : null,
  };
}

export function mergeSlice(acc: TimelineSlice | null, s: TimelineSlice): TimelineSlice | null {
  if (!acc) return s.from === -1 ? s : null;
  if (acc.round !== s.round || acc.upTo !== s.from) return null;
  for (let c = 0; c < acc.cross.length; c++) if (s.start[c] !== acc.start[c] + acc.cross[c].length) return null;
  const sc = acc.sc.map((x) => s.sc.find((y) => y.from === x.from) ?? x);
  for (const y of s.sc) if (!acc.sc.some((x) => x.from === y.from)) sc.push(y);
  return {
    ...acc,
    upTo: s.upTo,
    cross: acc.cross.map((c, i) => c.concat(s.cross[i])),
    pits: acc.pits.concat(s.pits),
    retires: acc.retires.concat(s.retires),
    sc,
    wet: acc.wet.concat(s.wet),
    finish: s.finish ?? acc.finish,
  };
}
