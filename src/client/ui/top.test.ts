import { nextBarHtml, GUIDE_HTML, noticeHtml } from './top';

const text = (h: string) => h.replace(/<[^>]+>/g, '');

test('다음 경기 줄: 남은 시간과 지금 할 수 있는 일, 걸 수 있으면 베팅하기 버튼', () => {
  const open = nextBarHtml(84_000, 'open');
  expect(text(open)).toContain('다음 경기 1:24 뒤 출발');
  expect(open).toContain('지금 걸 수 있어요');
  expect(open).toContain('data-act="go-bet"');
  expect(nextBarHtml(84_000, 'login')).toContain('로그인하면 걸 수 있어요');
  expect(nextBarHtml(84_000, 'opener')).toContain('하루 첫 경기는 베팅이 없어요');
  expect(nextBarHtml(84_000, 'opener')).not.toContain('go-bet');
  expect(nextBarHtml(0, 'wait')).toContain('다음 경기 준비 중');
});

test('처음 안내는 세 줄과 닫기', () => {
  expect(GUIDE_HTML.match(/<li>/g)).toHaveLength(3);
  expect(GUIDE_HTML).toContain('data-act="guide-close"');
});

test('공지는 이스케이프, 없으면 빈 글', () => {
  expect(noticeHtml('<b>점검</b>')).toContain('&#60;b&#62;');
  expect(noticeHtml(null)).toBe('');
});
