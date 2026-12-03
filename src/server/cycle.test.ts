import { nextAction, type Status, type World } from './cycle';
import { roundStart } from '../sim/schedule';
import { SETTLE_MS } from '../shared/economy';

const T = roundStart(600);
const S = (o: Record<number, Status>) => new Map(Object.entries(o).map(([k, v]) => [Number(k), v]));
const W = (status: Map<number, Status>, o: Partial<World> = {}): World =>
  ({ status, grantedHour: 1e9, closedSeason: 1e9, ...o }); // 기본은 지급·마감할 것 없음

test('처음 켜지면 지금 회차를 준비', () => {
  expect(nextAction(T + 5000, W(S({}))).action).toEqual({ kind: 'prep', round: 600 });
});
test('준비된 지금 회차는 경기', () => {
  expect(nextAction(T + 5000, W(S({ 600: 'prepped' }))).action).toEqual({ kind: 'race', round: 600 });
});
test('경기 뒤 다음 회차 준비, 배당, 그리고 쉼', () => {
  expect(nextAction(T + 6000, W(S({ 600: 'raced' }))).action).toEqual({ kind: 'prep', round: 601 });
  expect(nextAction(T + 7000, W(S({ 600: 'raced', 601: 'prepped' }))).action).toEqual({ kind: 'odds', round: 601 });
  expect(nextAction(T + 9000, W(S({ 600: 'raced', 601: 'ready' })))).toEqual({ action: null, wakeAt: T + SETTLE_MS }); // 정산 시각에 깬다
  expect(nextAction(T + SETTLE_MS + 1000, W(S({ 600: 'settled', 601: 'ready' })))).toEqual({ action: null, wakeAt: roundStart(601) });
});
test('출발 전에는 경기하지 않는다', () => {
  expect(nextAction(roundStart(601) - 1, W(S({ 600: 'settled', 601: 'ready' }))).action).toBeNull();
  expect(nextAction(roundStart(601), W(S({ 600: 'settled', 601: 'ready' }))).action).toEqual({ kind: 'race', round: 601 });
});
test('늦게 깨어나면 준비된 회차만 따라잡는다', () => {
  const late = roundStart(603) + 1000;
  expect(nextAction(late, W(S({ 600: 'raced', 601: 'ready' }))).action).toEqual({ kind: 'race', round: 601 });
  expect(nextAction(late, W(S({ 600: 'raced', 601: 'raced' }))).action).toEqual({ kind: 'prep', round: 603 });
});
test('할 일이 있으면 wakeAt 은 지금', () => {
  expect(nextAction(T + 5000, W(S({}))).wakeAt).toBe(T + 5000);
});

test('경기 7분 15초 뒤 정산', () => {
  const w = W(S({ 600: 'raced', 601: 'ready' }));
  expect(nextAction(T + SETTLE_MS - 1, w)).toEqual({ action: null, wakeAt: T + SETTLE_MS });
  expect(nextAction(T + SETTLE_MS, w).action).toEqual({ kind: 'settle', round: 600 });
});
test('정시마다 지급', () => {
  const now = T + 9000; // T 는 회차 600 = 정확히 100시간째
  expect(nextAction(now, W(S({ 600: 'settled', 601: 'ready' }), { grantedHour: 99 })).action).toEqual({ kind: 'grant', hour: 100 });
});
test('쉴 때는 다음 회차 출발과 다음 정시 중 이른 때 깨어난다', () => {
  const w = W(S({ 605: 'settled', 606: 'ready' }), { grantedHour: 100 });
  expect(nextAction(roundStart(605) + 9000, w)).toEqual({ action: null, wakeAt: roundStart(606) }); // 606 출발이 101시 정시와 같다
  const w2 = W(S({ 601: 'settled', 602: 'ready' }), { grantedHour: 100 });
  expect(nextAction(roundStart(601) + 9000, w2).wakeAt).toBe(roundStart(602));
});
test('시즌을 넘겨 늦게 깨어나면 지급·마감·지급 순서', () => {
  const now = roundStart(1008 + 18) + 5000; // 시즌 1, 171시간째
  const st = S({ 1026: 'settled', 1027: 'ready' });
  expect(nextAction(now, W(st, { grantedHour: 164, closedSeason: -1 })).action).toEqual({ kind: 'grant', hour: 167 });
  expect(nextAction(now, W(st, { grantedHour: 167, closedSeason: -1 })).action).toEqual({ kind: 'close', season: 0 });
  expect(nextAction(now, W(st, { grantedHour: 167, closedSeason: 0 })).action).toEqual({ kind: 'grant', hour: 171 });
  expect(nextAction(now, W(st, { grantedHour: 171, closedSeason: 0 })).action).toBeNull();
});
test('마감보다 지난 시즌 마지막 회차 정산이 먼저', () => {
  const now = roundStart(1008) + 60_000;
  const w = W(S({ 1007: 'raced', 1008: 'raced' }), { grantedHour: 168, closedSeason: -1 });
  expect(nextAction(now, w).action).toEqual({ kind: 'settle', round: 1007 });
});
