import { cardHtml, statPct } from './card';
import { boardHtml } from './board';

const VER = 4; // 페르스타펜 · 레드불 · 공격형 · 빠른 피트

test('선수 카드: 이름·팀, 선수·팀 스타일과 뜻, 능력치 7개, 따라가기 버튼', () => {
  const html = cardHtml(VER, false, null, null);
  for (const s of ['페르스타펜', '레드불', '공격형', '추월을 잘하지만 타이어가 빨리 닳아요', '빠른 피트', '피트에서 시간을 덜 잃어요']) expect(html).toContain(s);
  for (const s of ['속도', '빗길', '타이어 관리', '안정', '직선', '코너', '피트 크루']) expect(html).toContain(`<span class="stat-name">${s}</span>`);
  expect(html.match(/class="stat-bar"/g)).toHaveLength(7);
  expect(html).toContain('data-act="follow"');
  expect(html).toContain('이 차 따라가기');
  expect(html).not.toContain('오늘 ');
});

test('따라가는 중이면 중계로 돌아가기, 오늘 성적이 있으면 보인다', () => {
  const html = cardHtml(VER, true, { id: VER, pts: 43, wins: 2 }, 3);
  expect(html).toContain('data-act="unfollow"');
  expect(html).toContain('중계로 돌아가기');
  expect(html).toContain('오늘 3위 · 43점 · 2승');
});

test('능력치 막대: 0.6 이하 0%, 1.0 은 100%', () => {
  expect(statPct(0.5)).toBe(0);
  expect(statPct(0.8)).toBe(50);
  expect(statPct(1)).toBe(100);
});

test('순위표 안내: 누르면 정보', () => {
  expect(boardHtml([], null, new Set())).toContain('선수를 누르면 정보를 볼 수 있어요');
});
