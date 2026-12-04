import { limitText, KIND_TEXT, BET_MSG } from './betsheet';

test('베팅 창은 더 걸 수 있는 돈과 내 돈을 늘 보인다', () => {
  expect(limitText(300, 1240)).toBe('이 경기에 더 걸 수 있는 돈 300 · 내 돈 1,240');
});
test('종류 글과 정지 안내', () => {
  expect(KIND_TEXT).toEqual({ win: '1위로 들어온다', top3: '3위 안에 든다' });
  expect(BET_MSG.banned).toBeTruthy();
});
