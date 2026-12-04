import { sheetPreview, sponsorHtml } from './sponsor';
import { seasonStartMs } from '../../shared/economy';
import { TEAMS } from '../../sim/grid';
import type { SponsorInfo } from '../../shared/protocol';

test('후원 창의 돌려받는 돈 미리 보기는 서버 규칙과 같다', () => {
  expect(sheetPreview(1000, seasonStartMs(0), 1.5)).toBe(1500);
  expect(sheetPreview(1000, (seasonStartMs(0) + seasonStartMs(1)) / 2, 1.2)).toBe(600);
});

const info = (): SponsorInfo => ({
  season: 0,
  teams: TEAMS.map((_, team) => ({ team, total: team === 3 ? 800 : 0, boost: team === 3 ? 0.0004 : 0, rank: team === 3 ? 1 : team < 3 ? team + 2 : team + 1, mult: 1, top: [] })),
  mine: [{ team: 3, amount: 300, weight: 280 }],
});

test('팀 줄은 지금 순위 순', () => {
  const html = sponsorHtml(info(), true);
  expect(html.indexOf(TEAMS[3].name)).toBeLessThan(html.indexOf(TEAMS[0].name));
  expect(html.indexOf(TEAMS[0].name)).toBeLessThan(html.indexOf(TEAMS[10].name));
});

test('효과와 내 후원이 보인다', () => {
  const html = sponsorHtml(info(), true);
  expect(html).toContain('+0.04%');
  expect(html).toContain('내 300');
});

test('위 3명 이름은 이스케이프', () => {
  const i = info();
  i.teams[3].top = [{ name: '<img>', look: { title: null, color: null, flag: null }, amount: 500 }];
  expect(sponsorHtml(i, false)).not.toContain('<img>');
});
