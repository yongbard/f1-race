// 코스 생성: 중심 둘레 제어점 → Catmull-Rom 닫힌 곡선 → 길이 균등 64점.
import type { Rng } from './rng';

export const SEGS = 8;
const N_POINTS = 64;

export interface Track {
  points: [number, number][]; // 64개, 0~1 정사각형 안, 닫힌 곡선, 길이 균등
  straight: number[]; // SEGS 개, 구간별 직선 정도 0~1
  straightRatio: number; // straight 평균
}

type P = [number, number];

function catmull(p0: P, p1: P, p2: P, p3: P, t: number): P {
  const t2 = t * t, t3 = t2 * t;
  const f = (i: 0 | 1) =>
    0.5 * (2 * p1[i] + (-p0[i] + p2[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3);
  return [f(0), f(1)];
}

function segCross(a: P, b: P, c: P, d: P): boolean {
  const o = (p: P, q: P, r: P) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

function selfIntersects(pts: P[]): boolean {
  const n = pts.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segCross(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return true;
    }
  return false;
}

function resample(dense: P[], n: number): P[] {
  const len = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1], b = dense[i % dense.length];
    len.push(len[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = len[len.length - 1];
  const out: P[] = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const d = (k / n) * total;
    while (len[j + 1] < d) j++;
    const a = dense[j], b = dense[(j + 1) % dense.length];
    const f = (d - len[j]) / (len[j + 1] - len[j] || 1);
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return out;
}

function fit(pts: P[]): P[] {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const s = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0) || 1;
  const ox = (1 - (Math.max(...xs) - x0) / s) / 2, oy = (1 - (Math.max(...ys) - y0) / s) / 2;
  return pts.map(([x, y]) => [0.05 + 0.9 * ((x - x0) / s + ox), 0.05 + 0.9 * ((y - y0) / s + oy)]);
}

// 점마다 꺾인 각도 → 구간별 직선 정도
function straightness(pts: P[]): number[] {
  const n = pts.length;
  const turn = pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const h1 = Math.atan2(p[1] - a[1], p[0] - a[0]), h2 = Math.atan2(b[1] - p[1], b[0] - p[0]);
    let d = Math.abs(h2 - h1);
    if (d > Math.PI) d = 2 * Math.PI - d;
    return d;
  });
  const per = n / SEGS;
  return Array.from({ length: SEGS }, (_, k) => {
    let m = 0;
    for (let i = 0; i < per; i++) m += turn[k * per + i];
    m /= per;
    return Math.max(0, Math.min(1, 1 - m / TURN_REF));
  });
}

const TURN_REF = 0.32;

function attempt(rng: Rng): Track | null {
  const n = rng.int(8, 11);
  const ctrl: P[] = [];
  for (let k = 0; k < n; k++) {
    const ang = ((k + (rng.next() - 0.5) * 0.6) / n) * Math.PI * 2;
    const r = 0.2 + rng.next() * 0.3;
    ctrl.push([0.5 + Math.cos(ang) * r, 0.5 + Math.sin(ang) * r]);
  }
  const dense: P[] = [];
  for (let i = 0; i < n; i++)
    for (let s = 0; s < 24; s++) dense.push(catmull(ctrl[(i - 1 + n) % n], ctrl[i], ctrl[(i + 1) % n], ctrl[(i + 2) % n], s / 24));
  if (selfIntersects(dense)) return null;
  const points = fit(resample(dense, N_POINTS));
  if (selfIntersects(points)) return null;
  const straight = straightness(points);
  const straightRatio = straight.reduce((a, b) => a + b, 0) / SEGS;
  if (straightRatio < 0.2 || straightRatio > 0.8) return null;
  return { points, straight, straightRatio };
}

export function makeTrack(rng: Rng): Track {
  for (let k = 0; ; k++) {
    const t = attempt(rng.fork(k));
    if (t) return t;
  }
}
