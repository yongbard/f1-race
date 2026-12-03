import { betText, seasonLeft } from './me';
import { DRIVERS } from '../../sim/grid';

const b = (kind: 'win' | 'top3' | 'h2h', car: number, other: number | null = null) =>
  ({ id: 1, round: 600, kind, car, other, stake: 10, odds: 1.8, payout: null });

test('베팅 글', () => {
  expect(betText(b('h2h', 0, 1))).toBe(`${DRIVERS[0].code} > ${DRIVERS[1].code} 맞대결`);
  expect(betText(b('win', 2))).toBe(`${DRIVERS[2].code} 우승`);
  expect(betText(b('top3', 3))).toBe(`${DRIVERS[3].code} 3위 안`);
});

test('시즌 남은 시간', () => {
  expect(seasonLeft(Date.parse('2026-12-03T20:00:00+09:00'))).toBe('시즌 1 · 3일 4시간 남음');
  expect(seasonLeft(Date.parse('2026-12-06T18:48:00+09:00'))).toBe('시즌 1 · 5시간 12분 남음');
  expect(seasonLeft(Date.parse('2026-12-07T00:00:00+09:00'))).toBe('시즌 2 · 7일 0시간 남음');
});
