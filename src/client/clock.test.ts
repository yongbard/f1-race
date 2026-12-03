import { updateOffset } from './clock';

test('기기 시계가 5분 빨라도 서버 시각으로', () => {
  const dev = 1_000_000 + 300_000; // 기기 = 서버 + 5분
  const off = updateOffset(null, 1_000_050, dev, dev + 100);
  expect(Math.abs(dev + 50 + off - 1_000_050)).toBeLessThan(1);
});
test('이후 값은 부드럽게 섞인다', () => {
  expect(updateOffset(100, 0, 0, 0)).toBe(80);
});
