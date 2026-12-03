// 시드 난수. sim 의 모든 무작위는 여기서 나온다 (Math.random 금지).

export interface Rng {
  next(): number; // [0, 1)
  int(lo: number, hi: number): number; // 양끝 포함
  normal(): number; // 평균 0, 표준편차 1
  pick<T>(a: readonly T[]): T;
  fork(tag: number): Rng;
}

function mix(x: number): number {
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

export function makeRng(seed: number): Rng {
  let s = mix(seed >>> 0) || 0x9e3779b9;
  const next = () => {
    // mulberry32
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    normal: () => {
      const u = 1 - next(), v = next();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    pick: (a) => a[Math.floor(next() * a.length)],
    fork: (tag) => makeRng(mix(s ^ mix(tag + 0x632be5ab))),
  };
}

export function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}
