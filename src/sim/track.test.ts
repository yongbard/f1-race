import { makeTrack, SEGS } from './track';
import { makeRng } from './rng';

type P = [number, number];
function cross(a: P, b: P, c: P, d: P): boolean {
  const o = (p: P, q: P, r: P) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
function selfIntersects(pts: P[]): boolean {
  const n = pts.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // 이웃한 마지막·첫 선분
      if (cross(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return true;
    }
  return false;
}

const tracks = Array.from({ length: 500 }, (_, i) => makeTrack(makeRng(i + 1)));

test('64개 점이 정사각형 안', () => {
  for (const t of tracks) {
    expect(t.points).toHaveLength(64);
    for (const [x, y] of t.points) {
      expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1);
      expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(1);
    }
  }
});
test('스스로 꼬이지 않는다', () => {
  for (const t of tracks) expect(selfIntersects(t.points)).toBe(false);
});
test('구간별 직선 정도와 코스 성격의 폭', () => {
  for (const t of tracks) {
    expect(t.straight).toHaveLength(SEGS);
    expect(t.straightRatio).toBeGreaterThanOrEqual(0.2); expect(t.straightRatio).toBeLessThanOrEqual(0.8);
  }
  const rs = tracks.map(t => t.straightRatio); const m = rs.reduce((a, b) => a + b) / rs.length;
  expect(Math.sqrt(rs.reduce((s, r) => s + (r - m) ** 2, 0) / rs.length)).toBeGreaterThan(0.08);
});
test('시드가 다르면 모양이 다르다', () => {
  expect(tracks[0].points).not.toEqual(tracks[1].points);
});
