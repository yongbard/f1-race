import { betText, seasonLeft, titlesHtml } from './me';

const b = (kind: 'win' | 'top3', car: number, other: number | null = null) =>
  ({ id: 1, round: 600, kind, car, other, stake: 10, odds: 1.8, payout: null });

test('베팅 글', () => {
  expect(betText(b('win', 2))).toBe('르클레르가 1위로 들어온다');
  expect(betText(b('top3', 4))).toBe('페르스타펜이 3위 안에 든다');
});

test('시즌(오늘) 남은 시간', () => {
  expect(seasonLeft(Date.parse('2026-12-03T20:48:00+09:00'))).toBe('오늘 남은 시간 3시간 12분');
  expect(seasonLeft(Date.parse('2026-12-07T00:00:00+09:00'))).toBe('오늘 남은 시간 24시간 0분');
});

test('얻은 칭호를 목록으로 그리고 단 것을 표시한다', () => {
  const html = titlesHtml(['patron', 'rank1'], 'rank1');
  expect(html).toContain('오늘의 큰손');
  expect(html).toContain('시즌 챔피언');
  expect(html).toMatch(/class="chip on"[^>]*data-title="rank1"/);
  expect(html).not.toMatch(/class="chip on"[^>]*data-title="patron"/);
  expect(titlesHtml([], null)).toContain('하루가 끝날 때');
});
