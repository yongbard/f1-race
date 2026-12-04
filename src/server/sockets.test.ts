import { pickEvict, betGate, secretForIntel } from './sockets';

test('넘지 않으면 아무도 안 닫는다', () => expect(pickEvict([{ guest: true, at: 1 }], 1)).toBeNull());
test('가장 오래된 비회원을 닫는다', () =>
  expect(pickEvict([{ guest: false, at: 1 }, { guest: true, at: 3 }, { guest: true, at: 2 }, { guest: true, at: 4 }], 3)).toBe(2));
test('비회원이 없으면 새로 온 것을 닫는다', () =>
  expect(pickEvict([{ guest: false, at: 1 }, { guest: false, at: 2 }, { guest: false, at: 3 }], 2)).toBe(2));

test('로그인 안 한 소켓의 베팅은 거절', () => {
  expect(betGate({ uid: null, name: null, exp: 0, at: 0 }, 5)).toBe('login');
  expect(betGate({ uid: 'u', name: 'a', exp: 4, at: 0 }, 5)).toBe('auth');
  expect(betGate({ uid: 'u', name: 'a', exp: 6, at: 0 }, 5)).toBeNull();
});

import { oddsForBet as lookupOdds } from './sockets';
import { roundStart } from '../sim/schedule';

test('다음 회차가 아닌 베팅은 회차를 읽지도 않는다', () => {
  const asked: number[] = [];
  const odds = { win: [], top3: [], h2h: [] };
  const row = (n: number) => (asked.push(n), { status: 'ready' as const, odds });
  const now = roundStart(600) + 1000;
  expect(lookupOdds(595, now, row)).toBeNull();
  expect(lookupOdds(600, now, row)).toBeNull();
  expect(asked).toEqual([]);
  expect(lookupOdds(601, now, row)).toBe(odds);
  expect(lookupOdds(601, now, () => ({ status: 'prepped' as const, odds: null }))).toBeNull();
  expect(asked).toEqual([601]);
});

test('다른 회차의 숨은 값은 읽지도 않는다', () => {
  const secret = { condition: [], changeChance: 0.1, plan: [] };
  const asked: number[] = [];
  const read = (n: number) => (asked.push(n), secret);
  const now = roundStart(600) + 1000;
  expect(secretForIntel(600, now, read)).toBeNull();
  expect(secretForIntel(602, now, read)).toBeNull();
  expect(asked).toEqual([]);
  expect(secretForIntel(601, now, read)).toBe(secret);
  expect(asked).toEqual([601]);
});
