import { settledNow } from './settle';

const b = (id: number, round: number, stake: number, payout: number | null) =>
  ({ id, round, kind: 'win' as const, car: 0, other: null, stake, odds: 2, payout });

test('새로 정산된 회차 하나를 묶는다', () => {
  expect(settledNow([b(1, 600, 100, null), b(2, 600, 50, null)], [b(1, 600, 100, 200), b(2, 600, 50, 0)]))
    .toEqual({ round: 600, staked: 150, paid: 200 });
});

test('바뀐 것이 없으면 null', () => {
  expect(settledNow([b(1, 600, 100, 200)], [b(1, 600, 100, 200)])).toBeNull();
  expect(settledNow([], [b(1, 601, 100, null)])).toBeNull();
  expect(settledNow([], [b(1, 600, 100, 200)])).toBeNull(); // 처음 받은 것은 알리지 않는다
});

test('여러 회차가 한꺼번에 정산되면 가장 이른 회차', () => {
  expect(settledNow([b(1, 600, 10, null), b(2, 601, 20, null)], [b(1, 600, 10, 0), b(2, 601, 20, 40)]))
    .toEqual({ round: 600, staked: 10, paid: 0 });
});
