import { boardHtml } from './board';
import type { CarState } from '../playback';

const st = (car: number, pos: number, o: Partial<CarState> = {}): CarState =>
  ({ car, pos, dist: 1, gap: pos === 1 ? 0 : pos * 0.6, tyre: 'S', inPit: false, retired: false, finished: false, ...o }) as CarState;

test('순위표는 한글: 1위, 선수 성, 팀, 타이어 글자, 초', () => {
  const html = boardHtml([st(0, 1), st(2, 2, { tyre: 'H', inPit: true }), st(21, 3, { retired: true })], null, new Set([2]));
  for (const s of ['1위', '노리스', '맥라렌', '소프트', '르클레르', '페라리', '하드', '정비 중', '+1.2초', '리타이어']) expect(html).toContain(s);
  for (const s of ['NOR', 'McLaren', 'PIT', 'P1', '📷']) expect(html).not.toContain(s);
  expect(html).toMatch(/class="row mine"[^>]*data-car="2"/);
});
