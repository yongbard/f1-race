import { TEAMS } from './grid';

// 격차를 줄여도 강약 순서는 그대로 (줄이기 전 power+grip 순위, 같은 값은 같은 순위)
const BEFORE = [1, 3, 3, 2, 7, 5, 5, 9, 8, 10, 11];
test('팀 강약 순서 유지: power+grip 합의 순서가 줄이기 전과 같다', () => {
  const sum = TEAMS.map((t) => Math.round((t.power + t.grip) * 1e6));
  const rank = sum.map((s) => 1 + sum.filter((x) => x > s).length);
  expect(rank).toEqual(BEFORE);
});
