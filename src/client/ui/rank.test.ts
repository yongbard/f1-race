import { rankHtml } from './rank';
import { meHtml } from './me';
import { TAB_LABELS } from './tabs';
import type { SeasonInfo } from '../../shared/protocol';

const look = { color: null, flag: null, title: null };
const season: SeasonInfo = {
  season: 4,
  players: [{ name: '가나', look, money: 2400, trophies: [1, 0, 0] }, { name: '다라', look, money: 900, trophies: [0, 0, 0] }],
  drivers: [{ id: 4, pts: 50, wins: 2 }, { id: 0, pts: 30, wins: 1 }],
  teams: [{ id: 2, pts: 60, wins: 2 }],
};
const now = Date.parse('2026-12-04T20:00:00+09:00');

test('탭은 경기 / 베팅 / 정보 / 후원 / 랭킹 / 내 정보', () => {
  expect(TAB_LABELS.map(([, l]) => l)).toEqual(['경기', '베팅', '정보', '후원', '랭킹', '내 정보']);
  expect(TAB_LABELS.map(([id]) => id)).toEqual(['board', 'bet', 'intel', 'sponsor', 'rank', 'me']);
});

test('랭킹 탭: 오늘 돈 순위, 선수 순위(누를 수 있음), 팀 순위, 명예의 전당', () => {
  const html = rankHtml({ season, fame: [], myName: '다라', now });
  for (const h of ['오늘 돈 순위', '오늘 선수 순위', '오늘 팀 순위', '명예의 전당']) expect(html).toContain(h);
  expect(html).toContain('2,400');
  expect(html).toMatch(/class="row mine"[^>]*>.*다라/);
  expect(html).toMatch(/data-car="4"[^>]*>.*페르스타펜/);
  expect(html).toContain('레드불');
});

test('랭킹 탭: 불러오기 전', () => {
  expect(rankHtml({ season: null, fame: null, myName: null, now })).toContain('불러오는 중');
});

test('내 정보 탭에는 랭킹이 없고 칭호·꾸미기·내 기록은 있다', () => {
  const me = { name: '가나', money: 1200, bets: [], titles: [], look, owned: [] } as never;
  const html = meHtml({ me, history: [], now, canLogin: true, onLogin() {}, onLogout() {}, onShop() {}, onWear() {} });
  for (const h of ['오늘 돈 순위', '오늘 선수 순위', '오늘 팀 순위', '명예의 전당']) expect(html).not.toContain('<h3>' + h);
  for (const h of ['칭호', '꾸미기', '내 기록']) expect(html).toContain(h);
  expect(html).toContain('오늘 남은 시간');
});
