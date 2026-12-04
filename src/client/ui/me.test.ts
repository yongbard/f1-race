import { betText, seasonLeft, titlesHtml } from './me';
import { DRIVERS, TEAMS } from '../../sim/grid';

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

test('얻은 칭호를 목록으로 그리고 단 것을 표시한다', () => {
  const html = titlesHtml(['main:3', 'rank1'], 'rank1');
  expect(html).toContain(`${TEAMS[3].name} 메인 스폰서`);
  expect(html).toContain('시즌 챔피언');
  expect(html).toMatch(/class="chip on"[^>]*data-title="rank1"/);
  expect(html).not.toMatch(/class="chip on"[^>]*data-title="main:3"/);
  expect(titlesHtml([], null)).toContain('시즌이 끝나면');
});
