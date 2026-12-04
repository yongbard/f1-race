import { newAcc, oddsChunk, probs, finalizeOdds, EDGE, ODDS_MIN, ODDS_MAX } from './odds';
import { makeRound } from './round';
import { runRace } from './race';

const zero = Array(11).fill(0);
const { pub } = makeRound(1, 2, 3, zero);

test('나눠 돌려도 한 번에 돌린 것과 같다', () => {
  let a = newAcc();
  for (let i = 0; i < 4; i++) a = oddsChunk(pub, zero, a, 50, 99);
  expect(a).toEqual(oddsChunk(pub, zero, newAcc(), 200, 99));
});

test('우승 확률 합은 1 근처, 3위 안은 3 근처', () => {
  const p = probs(oddsChunk(pub, zero, newAcc(), 400, 5));
  expect(Math.abs(p.win.reduce((a, b) => a + b) - 1)).toBeLessThan(0.06);
  expect(Math.abs(p.top3.reduce((a, b) => a + b) - 3)).toBeLessThan(0.1);
});

test('배당은 우승과 3위 안만 (맞대결 없음)', () => {
  const o = finalizeOdds(oddsChunk(pub, zero, newAcc(), 50, 5));
  expect(Object.keys(o).sort()).toEqual(['top3', 'win']);
  expect(Object.keys(newAcc()).sort()).toEqual(['runs', 'top3', 'win']);
});

test('배당은 범위 안(최대 30배, 사용자 결정 5단계), 소수 둘째 자리', () => {
  expect(ODDS_MAX).toBe(30);
  const o = finalizeOdds(oddsChunk(pub, zero, newAcc(), 400, 5));
  for (const x of [...o.win, ...o.top3]) {
    if (x !== 0) { expect(x).toBeGreaterThanOrEqual(ODDS_MIN); expect(x).toBeLessThanOrEqual(ODDS_MAX); } // 0 = 가능성 낮음
    expect(Math.round(x * 100) / 100).toBe(x);
  }
});

test('배당은 실제 결과와 맞는다 (300회차 × 200번)', () => {
  let pred = 0, wins = 0, k = 0;
  for (let i = 0; i < 300; i++) {
    const { pub, secret } = makeRound(i, i * 11 + 1, i * 17 + 2, zero);
    const p = probs(oddsChunk(pub, zero, newAcc(), 200, i + 1000)).win;
    const winner = runRace(pub, secret, i * 23 + 5, zero).finish[0];
    p.forEach((x, car) => { if (x >= 0.2 && x <= 0.4) { pred += x; k++; if (car === winner) wins++; } });
  }
  expect(k).toBeGreaterThan(60);
  expect(Math.abs(wins / k - pred / k)).toBeLessThan(0.1);
});

test('알맞은 배당이 30배를 넘는 선수는 0 (가능성 낮음, 걸 수 없음)', () => {
  const acc = newAcc();
  acc.runs = 300;
  acc.win[0] = 290; acc.win[1] = 10; // 1번: (10.5/301) → 25.8배, 나머지: 0.5/301 → 542배
  acc.top3 = acc.top3.map((_, i) => (i < 3 ? 300 : 0));
  const o = finalizeOdds(acc);
  expect(o.win[0]).toBeGreaterThanOrEqual(ODDS_MIN);
  expect(o.win[1]).toBeCloseTo(25.8, 1);
  expect(o.win[2]).toBe(0);
  expect(o.top3[5]).toBe(0);
});
