import { roundAt, roundStart, phaseAt } from './schedule';

test('회차 0 은 2026-11-30 00:00 KST', () => {
  expect(roundStart(0)).toBe(Date.parse('2026-11-30T00:00:00+09:00'));
});
test('2026-12-03 21:15 KST 는 559회차', () => {
  expect(roundAt(Date.parse('2026-12-03T21:15:00+09:00'))).toBe(559);
});
test('7분 전은 경기, 7분부터 시상', () => {
  expect(phaseAt(Date.parse('2026-12-03T21:16:59+09:00')).phase).toBe('race');
  expect(phaseAt(Date.parse('2026-12-03T21:17:00+09:00'))).toEqual({ round: 559, phase: 'podium', elapsed: 420_000 });
});
