import { nextAction, type Status, type World } from './cycle';
import { roundStart } from '../sim/schedule';
import { SETTLE_MS, setSeasonShift } from '../shared/economy';

const T = roundStart(600);
const S = (o: Record<number, Status>) => new Map(Object.entries(o).map(([k, v]) => [Number(k), v]));
const W = (status: Map<number, Status>, o: Partial<World> = {}): World =>
  ({ status, grantedHour: 1e9, closedSeason: 1e9, paidHour: 1e9, ...o }); // 기본은 지급·마감·후원 정산할 것 없음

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
  const now = T + 9000; // T 는 회차 600 = 정확히 40시간째 (1시간 15회차)
  expect(nextAction(now, W(S({ 600: 'settled', 601: 'ready' }), { grantedHour: 39 })).action).toEqual({ kind: 'grant', hour: 40 });
});
test('쉴 때는 다음 회차 출발과 다음 정시 중 이른 때 깨어난다', () => {
  const w = W(S({ 614: 'settled', 615: 'ready' }), { grantedHour: 40 });
  expect(nextAction(roundStart(614) + 9000, w)).toEqual({ action: null, wakeAt: roundStart(615) }); // 615 출발이 41시 정시와 같다
  const w2 = W(S({ 601: 'settled', 602: 'ready' }), { grantedHour: 40 });
  expect(nextAction(roundStart(601) + 9000, w2).wakeAt).toBe(roundStart(602));
});
test('시즌을 넘겨 늦게 깨어나면 지급·마감·지급 순서', () => {
  const now = roundStart(360 + 45) + 5000; // 시즌 1, 27시간째
  const st = S({ 405: 'settled', 406: 'ready' });
  expect(nextAction(now, W(st, { grantedHour: 20, closedSeason: -1 })).action).toEqual({ kind: 'grant', hour: 23 });
  expect(nextAction(now, W(st, { grantedHour: 23, closedSeason: -1 })).action).toEqual({ kind: 'close', season: 0 });
  expect(nextAction(now, W(st, { grantedHour: 23, closedSeason: 0 })).action).toEqual({ kind: 'grant', hour: 27 });
  expect(nextAction(now, W(st, { grantedHour: 27, closedSeason: 0 })).action).toBeNull();
});
test('마감보다 지난 시즌 마지막 회차 정산이 먼저', () => {
  const now = roundStart(360) + 60_000;
  const w = W(S({ 359: 'raced', 360: 'raced' }), { grantedHour: 24, closedSeason: -1 });
  expect(nextAction(now, w).action).toEqual({ kind: 'settle', round: 359 });
});

// 4단계: 1시간 후원 정산. 시간 h 의 마지막 회차 = (h + 1) * 15 - 1
test('1시간 정산은 그 시간 마지막 회차가 정산된 뒤, 밀리면 한 시간씩 차례로', () => {
  const now = roundStart(600) + 9000; // 40시, 39시의 마지막 회차는 599
  expect(nextAction(now, W(S({ 599: 'raced', 600: 'settled', 601: 'ready' }), { paidHour: 38 })).action).toEqual({ kind: 'settle', round: 599 });
  expect(nextAction(now - 9000 + 1000, W(S({ 599: 'raced', 600: 'raced', 601: 'ready' }), { paidHour: 38 })).action?.kind).not.toBe('payhour');
  expect(nextAction(now, W(S({ 600: 'settled', 601: 'ready' }), { paidHour: 38 })).action).toEqual({ kind: 'payhour', hour: 39 });
  expect(nextAction(now, W(S({ 600: 'settled', 601: 'ready' }), { paidHour: 35 })).action).toEqual({ kind: 'payhour', hour: 36 });
  expect(nextAction(now, W(S({ 600: 'settled', 601: 'ready' }), { paidHour: 39 })).action).toBeNull();
});
test('자정에는 하루 마감이 1시간 정산보다 먼저 (정산 돈이 초기화 뒤에 들어가게)', () => {
  const now = roundStart(360) + 9000; // 시즌 1 시작, 23시의 마지막 회차는 359
  const w = W(S({ 360: 'settled', 361: 'ready' }), { grantedHour: 24, closedSeason: -1, paidHour: 22 });
  expect(nextAction(now, w).action).toEqual({ kind: 'close', season: 0 });
  expect(nextAction(now, { ...w, closedSeason: 0 }).action).toEqual({ kind: 'payhour', hour: 23 });
});

test('시즌이 15시에 시작하면 마감·지급 경계도 15시', () => {
  setSeasonShift(15 * 15);
  try {
    const now = roundStart(225 + 360 + 45) + 5000; // 시즌 1 의 3시간째 (다음 날 18시)
    const st = S({ 630: 'settled', 631: 'ready' });
    expect(nextAction(now, W(st, { grantedHour: 30, closedSeason: -1 })).action).toEqual({ kind: 'grant', hour: 38 }); // 시즌 0 마지막 시간 = 다음 날 14시
    expect(nextAction(now, W(st, { grantedHour: 38, closedSeason: -1 })).action).toEqual({ kind: 'close', season: 0 });
  } finally {
    setSeasonShift(0);
  }
});
