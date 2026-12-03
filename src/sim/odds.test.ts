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

test('맞대결 두 배당의 역수 합은 1/(1-EDGE) 근처', () => {
  const o = finalizeOdds(oddsChunk(pub, zero, newAcc(), 400, 5));
  const s = 1 / o.h2h[0 * 22 + 1] + 1 / o.h2h[1 * 22 + 0];
  expect(Math.abs(s - 1 / (1 - EDGE))).toBeLessThan(0.05);
  expect(o.h2h[0]).toBe(0); // 대각선
});

test('배당은 범위 안, 소수 둘째 자리', () => {
  const o = finalizeOdds(oddsChunk(pub, zero, newAcc(), 400, 5));
  for (const x of [...o.win, ...o.top3]) {
    expect(x).toBeGreaterThanOrEqual(ODDS_MIN); expect(x).toBeLessThanOrEqual(ODDS_MAX);
    expect(Math.round(x * 100) / 100).toBe(x);
  }
});

test('배당은 실제 결과와 맞는다 (150회차 × 200번)', () => {
  let pred = 0, wins = 0, k = 0;
  for (let i = 0; i < 150; i++) {
    const { pub, secret } = makeRound(i, i * 11 + 1, i * 17 + 2, zero);
    const p = probs(oddsChunk(pub, zero, newAcc(), 200, i + 1000)).win;
    const winner = runRace(pub, secret, i * 23 + 5, zero).finish[0];
    p.forEach((x, car) => { if (x >= 0.2 && x <= 0.4) { pred += x; k++; if (car === winner) wins++; } });
  }
  expect(k).toBeGreaterThan(30);
  expect(Math.abs(wins / k - pred / k)).toBeLessThan(0.1);
});
