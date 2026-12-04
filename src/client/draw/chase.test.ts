import { aheadPlace, OWN_SCALE } from './chase';

test('1인칭: 0.5초 앞 차는 내 차 너비의 절반 이상, 2초 앞도 보이고, 3초 넘으면 안 그린다', () => {
  expect(aheadPlace(0.5)!.scale).toBeGreaterThanOrEqual(0.5 * OWN_SCALE);
  expect(aheadPlace(2)!.scale).toBeGreaterThanOrEqual(0.15 * OWN_SCALE);
  expect(aheadPlace(3.1)).toBeNull();
  expect(aheadPlace(-0.1)).toBeNull();
});

test('가까울수록 크고 아래(내 차 쪽)에 그린다', () => {
  const xs = [0.2, 0.5, 1, 2].map((g) => aheadPlace(g)!);
  for (let i = 1; i < xs.length; i++) {
    expect(xs[i].scale).toBeLessThan(xs[i - 1].scale);
    expect(xs[i].depth).toBeLessThan(xs[i - 1].depth);
  }
  expect(xs[0].depth).toBeLessThan(1);
});
