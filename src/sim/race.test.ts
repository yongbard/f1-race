import { runRace, RACE_SECONDS, type Timeline } from './race';
import { makeRound } from './round';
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

test('타임라인이 유효하다', () => {
  for (const { tl } of many.slice(0, 300)) {
    expect([...tl.finish].sort((a, b) => a - b)).toEqual([...Array(22).keys()]);
    tl.cross.forEach((c, car) => {
      for (let k = 1; k < c.length; k++) expect(c[k]).toBeGreaterThan(c[k - 1]);
      expect(c[c.length - 1] ?? 0).toBeLessThanOrEqual(RACE_SECONDS);
      if (!isOut(tl, car)) expect(c).toHaveLength(tl.laps * tl.segs);
    });
    const fin = tl.finish.filter(c => !isOut(tl, c));
    expect(tl.finish.slice(0, fin.length)).toEqual(fin);
  }
});

test('선두 완주 시각은 평균 330 ~ 400초', () => {
  const t = many.map(({ tl }) => tl.cross[tl.finish[0]].at(-1)!);
  const m = t.reduce((a, b) => a + b) / t.length;
  expect(m).toBeGreaterThan(330);
  expect(m).toBeLessThan(400);
});

test('이변과 볼거리 (2000판)', () => {
  const wins = new Array(11).fill(0);
  let ret = 0, passes = 0;
  for (const { tl } of many) {
    wins[DRIVERS[tl.finish[0]].team]++;
    ret += tl.retires.length;
    passes += countPasses(tl);
  }
  expect(Math.max(...wins) / 2000).toBeGreaterThan(0.2);
  expect(Math.max(...wins) / 2000).toBeLessThan(0.5);
  expect(Math.min(...wins)).toBeGreaterThan(0); // 모든 팀이 한 번은 이긴다
  expect(ret / 2000).toBeGreaterThan(0.4);
  expect(ret / 2000).toBeLessThan(1.5);
  expect(passes / 2000).toBeGreaterThanOrEqual(8);
});

test('마른 경기에서 완주한 차는 모두 한 번 이상 피트, S↔H 교체', () => {
  for (const { pub, tl } of many.slice(0, 300)) {
    if (pub.weather === 'rain' || tl.wet.some(w => w.wetness > 0)) continue;
    for (const car of tl.finish) {
      if (isOut(tl, car)) continue;
      const p = tl.pits.filter(x => x.car === car);
      expect(p.length).toBeGreaterThanOrEqual(1);
      expect(p.some(x => x.to !== tl.startTyre[car])).toBe(true);
    }
  }
});

test('비가 오면 3바퀴 안에 달리는 차의 80% 이상이 W 로 바꾼다', () => {
  let need = 0, switched = 0, races = 0;
  for (const { tl } of many) {
    if (tl.wet[0].wetness > 0) continue; // 마른 출발에서 비가 온 경기만
    const top = tl.wet.find(w => w.wetness >= 0.6);
    if (!top) continue;
    // 0.6 넘는 시각
    let t0 = 0;
    for (let t = 0; t <= RACE_SECONDS; t += 0.5) if (wetAt(tl, t) >= 0.6) { t0 = t; break; }
    if (t0 === 0 || t0 > RACE_SECONDS - 100) continue;
    races++;
    tl.cross.forEach((c, car) => {
      const lapEnds = c.filter((_, k) => (k + 1) % tl.segs === 0);
      const done = lapEnds.findIndex(x => x > t0);
      if (done < 0 || isOut(tl, car) || tyreAt(tl, car, t0) === 'W') return;
      const limit = lapEnds[Math.min(lapEnds.length - 1, done + 3)];
      if (limit === undefined || limit >= lapEnds[lapEnds.length - 1]) return; // 끝나기 직전은 제외
      need++;
      if (tl.pits.some(p => p.car === car && p.to === 'W' && p.t <= limit)) switched++;
    });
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
