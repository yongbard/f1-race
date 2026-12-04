import { usersHtml, logHtml, statusHtml, resetReady } from './admin';

test('사용자 목록: 이름은 이스케이프, 정지 표시, 버튼에 uid', () => {
  const html = usersHtml([
    { uid: 'u1', name: '<b>나쁜</b>', money: 1200, banned: true, created: 0 },
    { uid: 'u2', name: 'abcd2', money: 900, banned: false, created: 0 },
  ]);
  expect(html).not.toContain('<b>나쁜</b>');
  expect(html).toContain('정지됨');
  expect(html).toContain('data-uid="u1"');
  expect(html).toContain('1,200');
  expect(html).toContain('정지 풀기');
  expect(html).toContain('정지');
  expect(usersHtml([])).toContain('없어요');
});

test('관리자 기록: 시각·동작·대상·금액·사유', () => {
  const html = logHtml([{ at: Date.parse('2026-12-04T15:30:00+09:00'), op: 'give', target: 'u1', amount: 500, reason: '<이벤트>' }]);
  expect(html).toContain('15:30');
  expect(html).toContain('돈 주기');
  expect(html).toContain('+500');
  expect(html).toContain('&#60;이벤트&#62;');
});

test('서버 상태', () => {
  const html = statusHtml({ sockets: 3, round: 396, roundStatus: 'raced', nextStatus: 'prepped', oddsRuns: 120, lastAlarm: Date.parse('2026-12-04T15:30:05+09:00') });
  expect(html).toContain('접속 3');
  expect(html).toContain('오늘 37번째 경기');
  expect(html).toContain('배당 120 / 300');
});

test('리셋은 확인 문구를 그대로 쳤을 때만', () => {
  expect(resetReady('리셋')).toBe(true);
  expect(resetReady(' 리셋 ')).toBe(false);
  expect(resetReady('reset')).toBe(false);
});
