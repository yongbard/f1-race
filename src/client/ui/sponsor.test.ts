import { sponsorHtml, sponsorWin } from './sponsor';
import { roundStart } from '../../sim/schedule';
import { TEAMS } from '../../sim/grid';
import type { SponsorInfo } from '../../shared/protocol';

const H = 24 * 3 + 14; // 3일 뒤 14시
const info = (o: Partial<SponsorInfo> = {}): SponsorInfo => ({
  open: true,
  hour: H,
  deadline: roundStart(H * 15 - 1), // 13:56
  teams: TEAMS.map((_, team) => ({ team, total: team === 3 ? 800 : 0, boost: team === 3 ? 0.0001 : 0, odds: team === 0 ? 3.32 : 10 + team, top: [] })),
  mine: [{ hour: H, team: 3, amount: 300, odds: 13, payout: null }, { hour: H - 2, team: 0, amount: 100, odds: 3.32, payout: 332 }],
  last: { hour: H - 2, winners: [2], wins: [0, 0, 3, 0, 1, 0, 0, 0, 0, 0, 0] },
  ...o,
});

test('맞히면 받을 돈은 서버와 같은 계산', () => {
  expect(sponsorWin(100, 3.32)).toBe(332);
  expect(sponsorWin(33, 4.71)).toBe(155);
});

test('받는 시간과 마감 시각, 배수가 보인다', () => {
  const html = sponsorHtml(info(), true);
  expect(html).toContain('14:00 ~ 15:00');
  expect(html).toContain('13:56 마감');
  expect(html).toContain('×3.32');
});

test('팀 줄은 배수 낮은(강한) 팀부터', () => {
  const html = sponsorHtml(info(), true);
  expect(html.indexOf(`data-team="0"`)).toBeLessThan(html.indexOf(`data-team="10"`));
});

test('지난 시간 결과와 오늘 내 후원', () => {
  const html = sponsorHtml(info(), true);
  expect(html).toContain('지난 시간(12시) 1위: 레드불 3승');
  expect(html).toContain('내 300');
  expect(html).toContain('12시 맥라렌 100 ×3.32 · 332 받음');
  expect(html).toContain('진행 중');
});

test('마감 뒤에는 고를 수 없고 다음 시간을 알려 준다', () => {
  const html = sponsorHtml(info({ open: false, deadline: null, hour: H - 1 }), false);
  expect(html).toContain('지금 13시 경기가 진행 중');
  expect(html).not.toContain(' pick');
});

test('위 3명 이름은 이스케이프', () => {
  const i = info();
  i.teams[3].top = [{ name: '<img>', look: { title: null, color: null, flag: null }, amount: 500 }];
  expect(sponsorHtml(i, false)).not.toContain('<img>');
});

test('가능성 낮은 팀(배수 0)은 고를 수 없고 맨 아래에 "가능성 낮음"', () => {
  const html = sponsorHtml(info({ teams: TEAMS.map((_, team) => ({ team, total: 0, boost: 0, odds: team === 7 ? 0 : 10 + team, top: [] })) }), true);
  expect(html).toMatch(/<div class="sp low" data-team="7">.*가능성 낮음/);
  expect(html.lastIndexOf('data-team="7"')).toBeGreaterThan(html.lastIndexOf('data-team="10"'));
});
