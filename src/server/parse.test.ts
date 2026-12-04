import { parse } from './parse';

const j = (o: unknown) => JSON.stringify(o);
const bet = { round: 601, kind: 'win', car: 3, other: null, stake: 100 };

test('sync 는 그대로, known 은 정수 4개까지', () => {
  expect(parse(j({ t: 'sync', have: 3, known: [1, 'x', 2, 3, 4, 5] }))).toEqual({ t: 'sync', have: 3, known: [1, 2, 3, 4] });
  expect(parse(j({ t: 'sync', have: 'x', known: [] }))).toBeNull();
});

test('bet 메시지 검사', () => {
  expect(parse(j({ t: 'bet', id: 1, bet }))).toEqual({ t: 'bet', id: 1, bet });
  expect(parse(j({ t: 'bet', id: 1, bet: { ...bet, kind: 'jackpot' } }))).toBeNull();
  expect(parse(j({ t: 'bet', id: 1, bet: { ...bet, kind: 'h2h', other: 2 } }))).toBeNull(); // 맞대결은 없앴다
  expect(parse(j({ t: 'bet', id: 1, bet: { ...bet, car: '3' } }))).toBeNull();
  expect(parse(j({ t: 'bet', id: 1, bet: { ...bet, other: 2.5 } }))).toBeNull();
  expect(parse(j({ t: 'bet', id: 1.5, bet }))).toBeNull();
  expect(parse(j({ t: 'bet', id: 1, bet: { ...bet, extra: 'x' } }))).toEqual({ t: 'bet', id: 1, bet }); // 모르는 칸은 버린다
});

test('info, auth 검사', () => {
  expect(parse(j({ t: 'info', id: 2, what: 'fame' }))).toEqual({ t: 'info', id: 2, what: 'fame' });
  expect(parse(j({ t: 'info', id: 1, what: 'secret' }))).toBeNull();
  expect(parse(j({ t: 'auth', id: 3, token: 'abc' }))).toEqual({ t: 'auth', id: 3, token: 'abc' });
  expect(parse(j({ t: 'auth', id: 3, token: 5 }))).toBeNull();
});

test('너무 길거나 JSON 이 아니면 null', () => {
  expect(parse('x'.repeat(5000))).toBeNull();
  expect(parse('{')).toBeNull();
  expect(parse(new ArrayBuffer(4))).toBeNull();
});

test('새 메시지 모양', () => {
  expect(parse(j({ t: 'sponsor', id: 1, team: 3, amount: 100 }))).toEqual({ t: 'sponsor', id: 1, team: 3, amount: 100 });
  expect(parse(j({ t: 'sponsor', id: 1, team: '3', amount: 100 }))).toBeNull();
  expect(parse(j({ t: 'intel', id: 1, round: 5, what: 'form' }))).toEqual({ t: 'intel', id: 1, round: 5, what: 'form' });
  expect(parse(j({ t: 'intel', id: 1, round: 5, what: 'odds' }))).toBeNull();
  expect(parse(j({ t: 'shop', id: 1, item: 'color:2' }))).toEqual({ t: 'shop', id: 1, item: 'color:2' });
  expect(parse(j({ t: 'shop', id: 1, item: 7 }))).toBeNull();
  expect(parse(j({ t: 'wear', id: 1, look: { title: null, color: 2, flag: null, x: 1 } })))
    .toEqual({ t: 'wear', id: 1, look: { title: null, color: 2, flag: null } });
  expect(parse(j({ t: 'wear', id: 1, look: { title: 5, color: null, flag: null } }))).toBeNull();
  expect(parse(j({ t: 'wear', id: 1, look: { title: null, color: 1.5, flag: null } }))).toBeNull();
  expect(parse(j({ t: 'wear', id: 1 }))).toBeNull();
  expect(parse(j({ t: 'info', id: 1, what: 'sponsor' }))).toEqual({ t: 'info', id: 1, what: 'sponsor' });
});

test('cancel: 베팅 번호는 정수', () => {
  expect(parse(j({ t: 'cancel', id: 1, bet: 42 }))).toEqual({ t: 'cancel', id: 1, bet: 42 });
  expect(parse(j({ t: 'cancel', id: 1, bet: '42' }))).toBeNull();
  expect(parse(j({ t: 'cancel', id: 1, bet: 4.2 }))).toBeNull();
  expect(parse(j({ t: 'cancel', id: 1 }))).toBeNull();
});

test('admin: op 마다 모양 검사, 모르는 op 나 틀린 모양은 null', () => {
  const ad = (op: unknown) => parse(j({ t: 'admin', id: 1, op }));
  expect(ad({ op: 'give', uid: 'u1', amount: 100, reason: '이벤트' })).toEqual({ t: 'admin', id: 1, op: { op: 'give', uid: 'u1', amount: 100, reason: '이벤트' } });
  expect(ad({ op: 'give', uid: null, amount: -5, reason: '' })).toEqual({ t: 'admin', id: 1, op: { op: 'give', uid: null, amount: -5, reason: '' } });
  expect(ad({ op: 'give', uid: 'u1', amount: '100', reason: '' })).toBeNull();
  expect(ad({ op: 'give', uid: 'u1', amount: 1, reason: 'x'.repeat(101) })).toBeNull();
  expect(ad({ op: 'users', q: 'ab' })).toEqual({ t: 'admin', id: 1, op: { op: 'users', q: 'ab' } });
  expect(ad({ op: 'ban', uid: 'u1', on: 'yes', reason: '' })).toBeNull();
  expect(ad({ op: 'ban', uid: 'u1', on: true, reason: '도배' })).toEqual({ t: 'admin', id: 1, op: { op: 'ban', uid: 'u1', on: true, reason: '도배' } });
  expect(ad({ op: 'rename', uid: 'u1', name: '새이름' })).toEqual({ t: 'admin', id: 1, op: { op: 'rename', uid: 'u1', name: '새이름' } });
  expect(ad({ op: 'void', round: 601 })).toEqual({ t: 'admin', id: 1, op: { op: 'void', round: 601 } });
  expect(ad({ op: 'void', round: 6.5 })).toBeNull();
  expect(ad({ op: 'notice', text: null })).toEqual({ t: 'admin', id: 1, op: { op: 'notice', text: null } });
  expect(ad({ op: 'notice', text: 3 })).toBeNull();
  expect(ad({ op: 'status', x: 1 })).toEqual({ t: 'admin', id: 1, op: { op: 'status' } });
  expect(ad({ op: 'log' })).toEqual({ t: 'admin', id: 1, op: { op: 'log' } });
  expect(ad({ op: 'reset', confirm: '리셋' })).toEqual({ t: 'admin', id: 1, op: { op: 'reset', confirm: '리셋' } });
  expect(ad({ op: 'drop' })).toBeNull();
  expect(ad(null)).toBeNull();
});
