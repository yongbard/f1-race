import * as E from './economy';
import { roundStart, EPOCH_MS } from '../sim/schedule';
import { DRIVERS } from '../sim/grid';

const odds = { win: Array(22).fill(3), top3: Array(22).fill(1.5) };
const ctx = (o: Partial<E.BetCtx> = {}): E.BetCtx => ({ now: roundStart(600) + 1000, odds, money: 1000, roundStake: 0, roundCount: 0, ...o });
const bet = (o: Partial<E.BetInput> = {}): E.BetInput => ({ round: 601, kind: 'win', car: 3, other: null, stake: 100, ...o });
const rest = (front: number[]) => [...front, ...Array.from({ length: 22 }, (_, i) => i).filter((i) => !front.includes(i))];

test('시즌은 하루: 회차 0 ~ 359 가 시즌 0, 개막전과 최종전', () => {
  expect(E.seasonOf(359)).toBe(0);
  expect(E.seasonOf(360)).toBe(1);
  expect(E.seasonStartMs(1)).toBe(Date.parse('2026-12-01T00:00:00+09:00'));
  expect(E.seasonStartMs(1) - E.seasonStartMs(0)).toBe(86_400_000);
  expect(E.isOpener(360)).toBe(true);
  expect(E.isOpener(361)).toBe(false);
  // 최종전은 하루의 마지막 경기 23:56 (시즌은 24시간 내내, 사용자 결정)
  expect(E.isFinal(359)).toBe(true);
  expect(E.isFinal(315)).toBe(false);
  expect(roundStart(359)).toBe(Date.parse('2026-11-30T23:56:00+09:00'));
  expect(E.betLimit(359)).toBe(3000);
  expect(E.betLimit(358)).toBe(300);
});

test('매시간 지급 수: 시즌 첫 시간은 뺀다', () => {
  expect(E.hourAt(EPOCH_MS + 5 * 3600_000 + 1)).toBe(5);
  expect(E.hourStartMs(5)).toBe(EPOCH_MS + 5 * 3600_000);
  expect(E.grantCount(5, 8)).toBe(3);
  expect(E.grantCount(22, 26)).toBe(3); // 23, 25, 26 (24시 = 새 시즌 첫 시간)
  expect(E.grantCount(0, 24)).toBe(23);
  expect(E.grantCount(8, 8)).toBe(0);
});

test('베팅 시각 규칙', () => {
  expect(E.checkBet(bet(), ctx())).toBeNull();
  expect(E.checkBet(bet(), ctx({ now: roundStart(601) }))).toBe('closed'); // 출발 순간
  expect(E.checkBet(bet({ round: 600 }), ctx())).toBe('closed'); // 지금 회차
  expect(E.checkBet(bet({ round: 602 }), ctx())).toBe('closed'); // 다다음 회차
  expect(E.checkBet(bet(), ctx({ odds: null }))).toBe('busy');
  expect(E.checkBet(bet({ round: 360 }), ctx({ now: roundStart(359) + 1000 }))).toBe('opener');
});

test('베팅 금액 규칙', () => {
  expect(E.checkBet(bet({ stake: 9 }), ctx())).toBe('small');
  expect(E.checkBet(bet({ stake: 10.5 }), ctx())).toBe('bad');
  expect(E.checkBet(bet({ car: 22 }), ctx())).toBe('bad');
  // 맞대결은 4단계에서 없앴다 (사용자 결정)
  expect(E.checkBet(bet({ kind: 'h2h' as E.BetKind, other: 3 }), ctx())).toBe('bad');
  expect(E.checkBet(bet({ kind: 'h2h' as E.BetKind, other: null }), ctx())).toBe('bad');
  expect(E.checkBet(bet({ kind: 'win', other: 4 }), ctx())).toBe('bad');
  expect(E.checkBet(bet({ stake: 200 }), ctx({ roundStake: 200 }))).toBe('limit'); // 한도 300
  expect(E.checkBet(bet({ stake: 100 }), ctx({ roundStake: 200 }))).toBeNull();
  expect(E.checkBet(bet(), ctx({ roundCount: 20 }))).toBe('count');
  expect(E.checkBet(bet(), ctx({ money: 99 }))).toBe('money');
  expect(E.checkBet(bet({ round: 359, stake: 2000 }), ctx({ now: roundStart(358) + 1000, money: 9000 }))).toBeNull(); // 최종전 한도 3000
  expect(E.checkBet(bet({ round: 358, stake: 2000 }), ctx({ now: roundStart(357) + 1000, money: 9000 }))).toBe('limit');
});

test('배당 고르기', () => {
  const o = { win: Array(22).fill(3), top3: Array(22).fill(1.5) };
  expect(E.betOdds(o, 'win', 0, null)).toBe(3);
  expect(E.betOdds(o, 'top3', 0, null)).toBe(1.5);
  expect(E.betOdds(o, 'h2h' as E.BetKind, 2, 5)).toBeNull();
  expect(E.betOdds(o, 'win', 2, 5)).toBeNull(); // 상대 선수는 없다
  expect(E.betOdds(o, 'win', -1, null)).toBeNull();
});

test('배당금', () => {
  const r = { finish: rest([4, 7, 2, 9]), retires: [{ car: 21 }, { car: 20 }] };
  const b = (kind: E.BetKind, car: number, other: number | null = null) => E.payout({ kind, car, other, stake: 100, odds: 2.55 }, r);
  expect(b('win', 4)).toBe(255);
  expect(b('win', 7)).toBe(0);
  expect(b('top3', 2)).toBe(255);
  expect(b('top3', 9)).toBe(0);
  expect(E.payout({ kind: 'win', car: 4, other: null, stake: 37, odds: 2.55 }, r)).toBe(94);
});

test('리타이어는 우승·3위 안이 아니고 점수도 없다', () => {
  const r = { finish: rest([4, 7, 2]), retires: [{ car: 7 }] };
  expect(E.payout({ kind: 'top3', car: 7, other: null, stake: 100, odds: 2 }, r)).toBe(0);
  const p = E.roundPoints(r);
  expect(p.driver[4]).toBe(25);
  expect(p.driver[7]).toBe(0);
  expect(p.driver[2]).toBe(18);
  expect(p.winner).toBe(4);
  expect(p.driver.reduce((a, b) => a + b)).toBe(101);
  expect(p.team.reduce((a, b) => a + b)).toBe(101); // 25+18+...+1
  expect(p.team[DRIVERS[4].team]).toBeGreaterThanOrEqual(25);
});

test('모두 리타이어면 우승자 없음', () => {
  const r = { finish: rest([]), retires: Array.from({ length: 22 }, (_, car) => ({ car })) };
  expect(E.roundPoints(r).winner).toBeNull();
  expect(E.payout({ kind: 'win', car: 0, other: null, stake: 100, odds: 2 }, r)).toBe(0);
});

// 관리자가 시즌을 초기화하면 그 시각의 정시부터 24시간이 한 시즌 (사용자 결정)
describe('시즌 시작 시각 옮기기', () => {
  afterEach(() => E.setSeasonShift(0));
  test('15시에 시작: 15시 첫 경기가 개막전, 다음 날 14:56 경기가 최종전', () => {
    E.setSeasonShift(15 * 15);
    expect(E.seasonShift()).toBe(225);
    expect(E.seasonOf(225)).toBe(0);
    expect(E.seasonOf(224)).toBe(-1);
    expect(E.seasonOf(225 + 359)).toBe(0);
    expect(E.seasonOf(225 + 360)).toBe(1);
    expect(E.isOpener(225)).toBe(true);
    expect(E.isOpener(0)).toBe(false);
    expect(E.isFinal(224)).toBe(true);
    expect(E.betLimit(224)).toBe(3000);
    expect(E.seasonStartMs(0)).toBe(roundStart(225));
    expect(E.seasonStartMs(1)).toBe(Date.parse('2026-12-01T15:00:00+09:00'));
    expect(E.grantCount(14, 16)).toBe(1); // 15시 = 새 시즌 첫 시간은 초기화가 대신
    expect(E.grantCount(23, 24)).toBe(1); // 자정은 이제 그냥 한 시간
  });
  test('정시 단위로만 옮긴다', () => {
    E.setSeasonShift(100);
    expect(E.seasonShift()).toBe(90);
    E.setSeasonShift(-15);
    expect(E.seasonShift()).toBe(345);
  });
});

test('가능성 낮음(배당 0) 선수에는 걸 수 없다', () => {
  const o = { win: odds.win.map((x, i) => (i === 3 ? 0 : x)), top3: odds.top3 };
  expect(E.checkBet(bet({ car: 3, kind: 'win' }), ctx({ odds: o }))).toBe('longshot');
  expect(E.checkBet(bet({ car: 3, kind: 'top3' }), ctx({ odds: o }))).toBeNull();
});
