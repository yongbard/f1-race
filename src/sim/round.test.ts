import { makeRound, boostOfPub } from './round';
import { TEAMS, DRIVERS } from './grid';

const zero = Array(11).fill(0);

test('같은 시드는 같은 회차', () => {
  expect(makeRound(5, 11, 22, zero)).toEqual(makeRound(5, 11, 22, zero));
});
test('그리드는 0~21 의 순열', () => {
  const { pub } = makeRound(5, 11, 22, zero);
  expect([...pub.grid].sort((a, b) => a - b)).toEqual([...Array(22).keys()]);
  expect(pub.laps).toBe(3);
  expect(pub.round).toBe(5);
});
test('날씨 비율은 맑음 50, 흐림 30, 비 20 (±5%)', () => {
  const n = 2000, c = { sun: 0, cloud: 0, rain: 0 };
  for (let i = 0; i < n; i++) c[makeRound(i, i * 7 + 1, i * 13 + 2, zero).pub.weather]++;
  expect(Math.abs(c.sun / n - 0.5)).toBeLessThan(0.05);
  expect(Math.abs(c.cloud / n - 0.3)).toBeLessThan(0.05);
  expect(Math.abs(c.rain / n - 0.2)).toBeLessThan(0.05);
});
test('숨은 값의 범위', () => {
  for (let i = 0; i < 500; i++) {
    const { pub, secret } = makeRound(i, i + 1, i + 2, zero);
    const [lo, hi] = { sun: [0.05, 0.2], cloud: [0.25, 0.6], rain: [0.3, 0.7] }[pub.weather];
    expect(secret.changeChance).toBeGreaterThanOrEqual(lo); expect(secret.changeChance).toBeLessThanOrEqual(hi);
    expect(secret.condition).toHaveLength(22);
    expect(secret.plan).toHaveLength(11);
    for (const p of secret.plan) {
      if (pub.weather === 'rain') expect(p).toEqual({ start: 'W', pitLap: null });
      else if (p.start === 'H') expect(p.pitLap).toBeNull();
      else if (p.pitLap !== null) { expect(p.start).toBe('S'); expect([1, 2]).toContain(p.pitLap); }
      else expect(p.start).toBe('S');
    }
  }
});
test('강한 팀이 평균적으로 앞에서 출발', () => {
  const avg = (team: number) => {
    let s = 0, k = 0;
    for (let i = 0; i < 300; i++) {
      const g = makeRound(i, i + 1, i + 2, zero).pub.grid;
      g.forEach((car, pos) => { if (DRIVERS[car].team === team) { s += pos; k++; } });
    }
    return s / k;
  };
  const mcl = TEAMS.findIndex(t => t.name === 'McLaren'), cad = TEAMS.findIndex(t => t.name === 'Cadillac');
  expect(avg(mcl)).toBeLessThan(avg(cad));
});
test('그리드 데이터: 11팀 22명, 팀마다 둘', () => {
  expect(TEAMS).toHaveLength(11); expect(DRIVERS).toHaveLength(22);
  for (let t = 0; t < 11; t++) expect(DRIVERS.filter(d => d.team === t)).toHaveLength(2);
});

test('준비한 회차는 받은 후원 효과를 공개 정보로 갖는다', () => {
  const boost = [0.005, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  expect(makeRound(5, 1, 2, boost).pub.boost).toEqual(boost);
});

test('boost 없는 옛 회차는 0', () => {
  const { pub } = makeRound(5, 1, 2, zero);
  const old = { ...pub } as Partial<typeof pub>;
  delete old.boost;
  expect(boostOfPub(old as typeof pub)).toEqual(Array(11).fill(0));
  expect(boostOfPub(makeRound(5, 1, 2, [0.003, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).pub)[0]).toBe(0.003);
});
