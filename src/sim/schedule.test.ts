import { roundAt, roundStart, phaseAt } from './schedule';

test('회차 0 은 2026-11-30 00:00 KST', () => {
  expect(roundStart(0)).toBe(Date.parse('2026-11-30T00:00:00+09:00'));
});
test('회차는 4분: 2026-12-03 21:15 KST 는 1398회차', () => {
  expect(roundStart(1) - roundStart(0)).toBe(240_000);
  expect(roundAt(Date.parse('2026-12-03T21:15:00+09:00'))).toBe(1398);
});
test('2분 전은 경기, 2분부터 시상', () => {
  const s = roundStart(1398);
  expect(phaseAt(s + 119_999).phase).toBe('race');
  expect(phaseAt(s + 120_000)).toEqual({ round: 1398, phase: 'podium', elapsed: 120_000 });
});
