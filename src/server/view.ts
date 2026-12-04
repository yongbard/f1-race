// sync 하나에 줄 답. 경과 시각 뒤의 내용과 숨은 값은 절대 넣지 않는다.
import { roundAt, roundStart } from '../sim/schedule';
import { RACE_SECONDS, type Timeline } from '../sim/race';
import { sliceTimeline } from '../sim/slice';
import type { RoundPublic } from '../sim/round';
import type { Odds } from '../sim/odds';
import type { Me, RoundView, StateMsg, SyncMsg } from '../shared/protocol';
import { seasonShift } from '../shared/economy';
import type { Status } from './cycle';

export interface RoundRow {
  round: number;
  status: Status;
  pub: RoundPublic;
  odds: Odds | null;
  timeline: Timeline | null;
}

function view(round: number, row: RoundRow | null, known: number[]): RoundView {
  const v: RoundView = { round, startAt: roundStart(round), race: null };
  if (row && !(known.includes(round) && row.odds)) {
    v.pub = row.pub;
    v.odds = row.odds;
  }
  return v;
}

export function buildState(now: number, rows: (n: number) => RoundRow | null, msg: SyncMsg, me: Me | null = null, notice: string | null = null): StateMsg {
  const cur = roundAt(now);
  const curRow = rows(cur);
  const elapsed = Math.floor((now - roundStart(cur)) / 100) / 10;
  const upTo = Math.min(elapsed, RACE_SECONDS);
  const from = Math.max(-1, Math.min(msg.have, upTo));
  const c = view(cur, curRow, msg.known);
  if (curRow?.timeline) c.race = sliceTimeline(curRow.timeline, from, upTo);
  const nextRow = rows(cur + 1);
  return { t: 'state', now, cur: c, next: nextRow ? view(cur + 1, nextRow, msg.known) : null, me, notice, shift: seasonShift() };
}
