import { buildState, type RoundRow } from './view';
import { setSeasonShift } from '../shared/economy';
import { roundStart } from '../sim/schedule';
import { makeRound } from '../sim/round';
import { runRace } from '../sim/race';
import { newAcc, oddsChunk, finalizeOdds } from '../sim/odds';
import type { Status } from './cycle';

const zero = Array(11).fill(0);
const r600 = makeRound(600, 1, 2, zero), r601 = makeRound(601, 3, 4, zero);
const tl600 = runRace(r600.pub, r600.secret, 5, zero);
const odds601 = finalizeOdds(oddsChunk(r601.pub, zero, newAcc(), 8, 6));
const rowsWith = (s601: Status) => (n: number): RoundRow | null =>
  n === 600 ? { round: 600, status: 'raced', pub: r600.pub, odds: finalizeOdds(oddsChunk(r600.pub, zero, newAcc(), 8, 7)), timeline: tl600 }
  : n === 601 ? { round: 601, status: s601, pub: r601.pub, odds: s601 === 'ready' ? odds601 : null, timeline: null }
  : null;
const rows = rowsWith('ready');

test('have 를 미래로 보내도 지금까지만', () => {
  const now = roundStart(600) + 100_000;
  const m = buildState(now, rows, { t: 'sync', have: 999, known: [] });
  for (const c of m.cur.race!.cross) for (const x of c) expect(x).toBeLessThanOrEqual(100);
  expect(m.cur.race!.upTo).toBe(100);
});
test('처음 받으면 지금까지 전부, 다음엔 이어서', () => {
  const now = roundStart(600) + 100_000;
  const a = buildState(now, rows, { t: 'sync', have: -1, known: [] });
  expect(a.cur.race!.from).toBe(-1);
  const b = buildState(now + 5000, rows, { t: 'sync', have: a.cur.race!.upTo, known: [] });
  expect(b.cur.race!.from).toBe(100);
  expect(b.cur.race!.upTo).toBe(105);
});
test('known 에 있으면 pub·odds 를 빼고, 숨은 값은 어디에도 없다', () => {
  const m = buildState(roundStart(600) + 1000, rows, { t: 'sync', have: -1, known: [600] });
  expect(m.cur.pub).toBeUndefined();
  expect(m.next!.pub).toBeDefined();
  expect(JSON.stringify(m)).not.toMatch(/condition|changeChance|pitLap|Seed/);
});
test('시상 시간에는 최종 순위까지', () => {
  const m = buildState(roundStart(600) + 150_000, rows, { t: 'sync', have: -1, known: [] });
  expect(m.cur.race!.finish).toEqual(tl600.finish);
});
test('준비 중인 다음 회차는 odds null', () => {
  const m = buildState(roundStart(600) + 1000, rowsWith('prepped'), { t: 'sync', have: -1, known: [601] });
  expect(m.next!.odds).toBeNull();
  expect(m.next!.pub).toBeDefined(); // 배당이 아직이면 known 이어도 다시 보낸다
});
test('아직 준비 안 된 회차는 race 없이', () => {
  const m = buildState(roundStart(602) + 1000, rows, { t: 'sync', have: -1, known: [] });
  expect(m.cur.round).toBe(602);
  expect(m.cur.race).toBeNull();
  expect(m.next).toBeNull();
});

test('로그인 안 한 소켓의 state 에는 me 가 null, 한 소켓에는 me', () => {
  const now = roundStart(600) + 100_000;
  expect(buildState(now, rows, { t: 'sync', have: -1, known: [] }, null).me).toBeNull();
  const me = { name: 'abcd1', money: 900, bets: [], look: { title: null, color: null, flag: null }, owned: [], titles: [], intel: [] };
  expect(buildState(now, rows, { t: 'sync', have: -1, known: [] }, me).me).toEqual(me);
});

test('상태에 시즌 시작 시각(정시 단위 회차 수)을 실어 보낸다', () => {
  setSeasonShift(225);
  try {
    expect(buildState(roundStart(600) + 1000, rows, { t: 'sync', have: -1, known: [] }).shift).toBe(225);
  } finally {
    setSeasonShift(0);
  }
});
