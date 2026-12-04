import { runRace, pitLoss, RACE_SECONDS, type Timeline } from './race';
import { makeRound, paceOf, LAPS, type Tyre } from './round';
import { SEGS } from './track';
import { TEAMS, DRIVERS } from './grid';

const zero = Array(11).fill(0);
const race = (i: number, tuning = {}) => {
  const { pub, secret } = makeRound(i, i * 3 + 1, i * 5 + 2, zero);
  return { pub, tl: runRace(pub, secret, i * 7 + 3, zero, tuning) };
};
const many = Array.from({ length: 2000 }, (_, i) => race(i));

const isOut = (tl: Timeline, car: number) => tl.retires.some(r => r.car === car);

// 구간 경계마다, 바로 앞 경계보다 순위가 오른 차의 수를 모두 더한다
function countPasses(tl: Timeline): number {
  let n = 0;
  const B = tl.laps * tl.segs;
  let prev: number[] | null = null;
  for (let b = 0; b < B; b++) {
    const order = tl.cross.map((c, car) => [car, c[b]] as const).filter(x => x[1] !== undefined).sort((x, y) => x[1] - y[1]).map(x => x[0]);
    if (prev) {
      const rank = new Map(prev.map((car, i) => [car, i]));
      order.forEach((car, i) => { const r = rank.get(car); if (r !== undefined && i < r) n++; });
    }
    prev = order;
  }
  return n;
}

function wetAt(tl: Timeline, t: number): number {
  const w = tl.wet;
  if (t <= w[0].t) return w[0].wetness;
  for (let i = 1; i < w.length; i++)
    if (t <= w[i].t) return w[i - 1].wetness + ((w[i].wetness - w[i - 1].wetness) * (t - w[i - 1].t)) / (w[i].t - w[i - 1].t || 1);
  return w[w.length - 1].wetness;
}

function tyreAt(tl: Timeline, car: number, t: number) {
  let ty = tl.startTyre[car];
  for (const p of tl.pits) if (p.car === car && p.t <= t) ty = p.to;
  return ty;
}

test('같은 입력은 같은 타임라인', () => {
  expect(race(3).tl).toEqual(race(3).tl);
});

// 4단계: 추월 많이(30 ~ 48%). 5단계: 출발 칸을 0.001 로 좁혀 출발 자리보다 능력이 결과를 정하게 (사용자 사진: 맨 앞 45%, 뒤쪽 수백 배) → 약 18%
test('맨 앞 출발이 너무 자주 이기지 않는다 (12 ~ 28%)', () => {
  const pole = many.filter(({ pub, tl }) => tl.finish[0] === pub.grid[0]).length / many.length;
  expect(pole).toBeGreaterThan(0.12);
  expect(pole).toBeLessThan(0.28);
});

test('타임라인이 유효하다', () => {
  for (const { tl } of many.slice(0, 300)) {
    expect([...tl.finish].sort((a, b) => a - b)).toEqual([...Array(22).keys()]);
    tl.cross.forEach((c, car) => {
      for (let k = 1; k < c.length; k++) expect(c[k]).toBeGreaterThan(c[k - 1]);
      expect(c[c.length - 1] ?? 0).toBeLessThanOrEqual(RACE_SECONDS);
      // 리타이어가 아니면 완주했거나 120초에 멈췄다 (뒤쪽 차가 가끔 마지막 바퀴를 못 끝낸다)
      if (!isOut(tl, car) && c.length < tl.laps * tl.segs) expect(c.at(-1)! + 8).toBeGreaterThan(RACE_SECONDS);
    });
    const fin = tl.finish.filter(c => !isOut(tl, c));
    expect(tl.finish.slice(0, fin.length)).toEqual(fin);
  }
});

test('3바퀴 경기: 선두 평균 도착 100 ~ 115초, 선두가 120초 안에 들어온 판 95% 이상', () => {
  const t = many.map(({ tl }) => tl.cross[tl.finish[0]].at(-1)!);
  const m = t.reduce((a, b) => a + b) / t.length;
  expect(m).toBeGreaterThan(100);
  expect(m).toBeLessThan(115);
  const done = many.filter(({ tl }) => tl.cross[tl.finish[0]].length === tl.laps * tl.segs).length;
  expect(done / many.length).toBeGreaterThanOrEqual(0.95);
});

test('이변과 볼거리 (2000판)', () => {
  const wins = new Array(11).fill(0);
  let ret = 0, passes = 0;
  for (const { tl } of many) {
    wins[DRIVERS[tl.finish[0]].team]++;
    ret += tl.retires.length;
    passes += countPasses(tl);
  }
  // 격차 목표 (5단계 사용자 결정): 능력 상위 8명이 70 ~ 80% 이긴다 (2000판 잡음을 보고 68 ~ 82%)
  const t = DRIVERS.map((_, c) => paceOf(c, { straight: 0.5, wetness: 0, tyre: 'S', tyreAge: 0, condition: 0, boost: zero }));
  const strong = new Set(DRIVERS.map((_, i) => i).sort((a, b) => t[a] - t[b]).slice(0, 8));
  const sw = many.filter(({ tl }) => strong.has(tl.finish[0])).length / 2000;
  expect(sw).toBeGreaterThanOrEqual(0.68);
  expect(sw).toBeLessThanOrEqual(0.82);
  expect(Math.min(...wins)).toBeGreaterThan(0); // 모든 팀이 가끔은 이긴다
  expect(ret / 2000).toBeGreaterThan(0.15);
  expect(ret / 2000).toBeLessThan(0.8);
  expect(passes / 2000).toBeGreaterThanOrEqual(3);
});

// 평균 드라이버(타이어 0.8)의 마른 날 3바퀴 시간: 바퀴마다 타이어 나이
const GAS = DRIVERS.findIndex((d) => d.code === 'GAS');
function stint(plan: { tyre: Tyre; age: number }[]): number {
  let s = 0;
  for (const p of plan)
    for (let k = 0; k < SEGS; k++) s += paceOf(GAS, { straight: 0.5, wetness: 0, tyre: p.tyre, tyreAge: p.age, condition: 0, boost: zero });
  return s;
}
test('마른 날 세 계획(소프트 끝까지, 하드 끝까지, 소프트-피트-소프트)의 3바퀴 시간 차가 서로 1초 안', () => {
  expect(LAPS).toBe(3);
  const sNone = stint([{ tyre: 'S', age: 0 }, { tyre: 'S', age: 1 }, { tyre: 'S', age: 2 }]);
  const hNone = stint([{ tyre: 'H', age: 0 }, { tyre: 'H', age: 1 }, { tyre: 'H', age: 2 }]);
  const sPit = stint([{ tyre: 'S', age: 0 }, { tyre: 'S', age: 0 }, { tyre: 'S', age: 1 }]) + pitLoss(TEAMS[DRIVERS[GAS].team].crew, 0.5);
  const all = [sNone, hNone, sPit];
  expect(Math.max(...all) - Math.min(...all)).toBeLessThan(1);
});
test('소프트는 빨리 닳는다: 새것은 하드보다 빠르고, 2바퀴 탄 것은 하드보다 느리다', () => {
  const seg = (tyre: Tyre, age: number) => paceOf(GAS, { straight: 0.5, wetness: 0, tyre, tyreAge: age, condition: 0, boost: zero });
  expect(seg('S', 0)).toBeLessThan(seg('H', 0));
  expect(seg('S', 2)).toBeGreaterThan(seg('H', 2));
});
test('마른 날 피트는 계획대로만: 계획 없는 차는 안 들어가고, 계획한 차는 새 소프트로', () => {
  let planned = 0, cars = 0;
  for (const { pub, tl } of many.slice(0, 300)) {
    if (pub.weather === 'rain' || tl.wet.some(w => w.wetness > 0)) continue;
    const { secret } = makeRound(pub.round, pub.round * 3 + 1, pub.round * 5 + 2, zero);
    for (let car = 0; car < 22; car++) {
      const plan = secret.plan[DRIVERS[car].team];
      const p = tl.pits.filter(x => x.car === car);
      cars++;
      if (plan.pitLap === null) expect(p).toHaveLength(0);
      else { planned++; expect(p.every(x => x.to === 'S')).toBe(true); expect(p.length).toBeLessThanOrEqual(1); }
    }
  }
  expect(planned / cars).toBeGreaterThan(0.2);
  expect(planned / cars).toBeLessThan(0.5);
});

test('비가 오면 젖은 뒤 첫 바퀴 끝에서 달리는 차의 80% 이상이 W 로 바꾼다', () => {
  let need = 0, switched = 0, races = 0;
  for (const { tl } of many) {
    if (tl.wet[0].wetness > 0) continue; // 마른 출발에서 비가 온 경기만
    let t0 = -1;
    for (let t = 0; t <= RACE_SECONDS; t += 0.5) if (wetAt(tl, t) >= 0.6) { t0 = t; break; }
    if (t0 < 0) continue;
    let counted = false;
    tl.cross.forEach((c, car) => {
      const lapEnds = c.filter((_, k) => (k + 1) % tl.segs === 0);
      const done = lapEnds.findIndex(x => x > t0);
      if (done < 0 || done >= tl.laps - 1 || isOut(tl, car) || tyreAt(tl, car, t0) === 'W') return; // 마지막 바퀴 끝은 제외
      need++;
      counted = true;
      if (tl.pits.some(p => p.car === car && p.to === 'W' && p.t <= lapEnds[done])) switched++;
    });
    if (counted) races++;
  }
  expect(races).toBeGreaterThan(20);
  expect(switched / need).toBeGreaterThanOrEqual(0.8);
});

test('피트 크루가 좋으면 피트에서 덜 잃는다', () => {
  const byCrew = [...TEAMS.keys()].sort((a, b) => TEAMS[b].crew - TEAMS[a].crew);
  const top = new Set(byCrew.slice(0, 3)), bottom = new Set(byCrew.slice(-3));
  const loss = (set: Set<number>) => {
    let s = 0, k = 0;
    for (const { tl } of many.slice(0, 600)) {
      if (tl.sc.length) continue;
      for (const p of tl.pits) {
        if (!set.has(DRIVERS[p.car].team)) continue;
        const c = tl.cross[p.car];
        const b = c.indexOf(p.t);
        if (b < 1 || b + 1 >= c.length) continue;
        s += (c[b + 1] - c[b]) - (c[b] - c[b - 1]);
        k++;
      }
    }
    return s / k;
  };
  expect(loss(top)).toBeLessThan(loss(bottom));
});

test('후원 효과가 최대인 팀은 더 자주 이긴다', () => {
  const b = zero.slice(); b[10] = 0.03;
  let w0 = 0, w1 = 0;
  for (let i = 0; i < 500; i++) {
    const { pub, secret } = makeRound(i, i + 1, i + 2, zero);
    if (DRIVERS[runRace(pub, secret, i, zero).finish[0]].team === 10) w0++;
    if (DRIVERS[runRace(pub, secret, i, b).finish[0]].team === 10) w1++;
  }
  expect(w1).toBeGreaterThan(w0);
});

test('사고 확률 1 이어도 유효한 타임라인', () => {
  for (let i = 0; i < 50; i++) {
    const { tl } = race(i, { incident: 1, scChance: 1 });
    expect([...tl.finish].sort((a, b) => a - b)).toEqual([...Array(22).keys()]);
    for (const s of tl.sc) expect(s.to).toBeLessThanOrEqual(RACE_SECONDS);
  }
});
