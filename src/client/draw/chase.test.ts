import { aheadPlace, behindPlace, laneX, OWN_SCALE } from './chase';
import { PIT_LANE } from './lanes';

test('1인칭: 0.5초 앞 차는 내 차 너비의 절반 이상, 2초 앞도 보이고, 6초 넘으면 안 그린다', () => {
  expect(aheadPlace(0.5)!.scale).toBeGreaterThanOrEqual(0.5 * OWN_SCALE);
  expect(aheadPlace(2)!.scale).toBeGreaterThanOrEqual(0.15 * OWN_SCALE);
  expect(aheadPlace(5)).not.toBeNull();
  expect(aheadPlace(6.1)).toBeNull();
  expect(aheadPlace(-0.1)).toBeNull();
});

test('가까울수록 크고 아래(내 차 쪽)에 그린다', () => {
  const xs = [0.2, 0.5, 1, 2, 4].map((g) => aheadPlace(g)!);
  for (let i = 1; i < xs.length; i++) {
    expect(xs[i].scale).toBeLessThan(xs[i - 1].scale);
    expect(xs[i].depth).toBeLessThan(xs[i - 1].depth);
  }
  expect(xs[0].depth).toBeLessThan(1);
});

test('먼 차는 지평선에서 서서히 나타난다: 3초 안은 또렷, 3 ~ 6초는 점점 흐리게', () => {
  expect(aheadPlace(2)!.alpha).toBe(1);
  expect(aheadPlace(4)!.alpha).toBeLessThan(1);
  expect(aheadPlace(5)!.alpha).toBeLessThan(aheadPlace(4)!.alpha);
  expect(aheadPlace(5.99)!.alpha).toBeGreaterThan(0);
});

test('막 지나친·나를 지나가는 차: 0.4초 뒤까지 내 차보다 크게 화면 아래에, 그 뒤는 안 그린다', () => {
  const a = behindPlace(0.1)!, b = behindPlace(0.35)!;
  expect(a.scale).toBeGreaterThan(OWN_SCALE);
  expect(b.depth).toBeGreaterThan(a.depth);
  expect(a.depth).toBeGreaterThanOrEqual(1);
  expect(behindPlace(0.41)).toBeNull();
  expect(behindPlace(-0.01)).toBeNull();
});

test('줄은 좌우 자리: 같은 줄은 가운데, 다른 줄은 서로 다른 자리, 피트 줄은 안 그린다', () => {
  expect(laneX(1, 1, 100)).toBe(0);
  const xs = [0, 1, 2, 3].map((l) => laneX(l, 1.5, 100)!);
  expect(new Set(xs).size).toBe(4);
  expect(xs[0]).toBeLessThan(xs[3]);
  expect(laneX(PIT_LANE, 1, 100)).toBeNull();
});
