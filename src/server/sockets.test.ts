import { pickEvict, betGate } from './sockets';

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
