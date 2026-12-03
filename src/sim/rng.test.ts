import { makeRng } from './rng';

test('같은 시드는 같은 수열', () => {
  const a = makeRng(42), b = makeRng(42);
  for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
});
test('범위', () => {
  const r = makeRng(1);
  for (let i = 0; i < 10000; i++) {
    const x = r.next(); expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1);
    const k = r.int(5, 10); expect(k).toBeGreaterThanOrEqual(5); expect(k).toBeLessThanOrEqual(10);
  }
});
test('normal 은 평균 0, 표준편차 1 근처', () => {
  const r = makeRng(7); const xs = Array.from({ length: 20000 }, () => r.normal());
  const m = xs.reduce((s, x) => s + x, 0) / xs.length;
  const sd = Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length);
  expect(Math.abs(m)).toBeLessThan(0.03); expect(Math.abs(sd - 1)).toBeLessThan(0.03);
});
test('fork 는 부모를 건드리지 않고, 태그가 다르면 다른 수열', () => {
  const a = makeRng(9), b = makeRng(9);
  a.fork(1).next(); expect(a.next()).toBe(b.next());
  expect(makeRng(9).fork(1).next()).not.toBe(makeRng(9).fork(2).next());
});
