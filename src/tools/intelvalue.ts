// 정보마다 얼마나 이득인지 잰다 (4단계 설계 5.5: 가격은 평균 이익의 1.5배 이상, 정보만 사서는 이득이 안 나게).
// 회차마다: 공개 배당을 만들고, 산 숨은 값만 실제 값으로 고정해 다시 돌린 우승 확률로
// "우승 배당 30 이하 중 우승 확률 × 우승 배당 > 1.1 인 가장 좋은 차에 한도만큼" 을 건 뒤 실제 경기로 정산한다.
// 정보 없이 같은 전략은 배당에 집 몫이 있어 거의 걸지 않으므로 이익 0 근처가 기준이다.
// 실행: npm run intelvalue -- [회차 수=150]
import { makeRng } from '../sim/rng';
import { makeRound, sampleSecret, type RoundPublic, type RoundSecret } from '../sim/round';
import { runRace } from '../sim/race';
import { newAcc, oddsChunk, finalizeOdds, probs, ODDS_RUNS } from '../sim/odds';
import { payout, ROUND_LIMIT } from '../shared/economy';
import type { IntelWhat } from '../shared/spend';

const ROUNDS = Number(process.argv[2] ?? 150);
const INFORMED_RUNS = 400;
const ODDS_CAP = 30; // 배당이 더 큰 차는 고르지 않는다 (미리 돌리기 횟수가 적어 큰 배당 쪽 확률 잡음이 크다)
const EDGE_MIN = 1.1;
const zero = Array(11).fill(0);
const kinds: (IntelWhat | 'none')[] = ['none', 'weather', 'tyres', 'form'];

function fix(kind: IntelWhat, sampled: RoundSecret, real: RoundSecret): RoundSecret {
  if (kind === 'weather') return { ...sampled, changeChance: real.changeChance };
  if (kind === 'tyres') return { ...sampled, plan: real.plan };
  return { ...sampled, condition: real.condition };
}

function informedWin(pub: RoundPublic, real: RoundSecret, kind: IntelWhat, seed: number): number[] {
  const base = makeRng(seed);
  const win = new Array(22).fill(0);
  for (let k = 0; k < INFORMED_RUNS; k++) {
    const rng = base.fork(k);
    const s = fix(kind, sampleSecret(pub.weather, rng), real);
    win[runRace(pub, s, Math.floor(rng.next() * 4294967296), zero).finish[0]]++;
  }
  return win.map((x) => (x + 0.5) / (INFORMED_RUNS + 1));
}

const profit: Record<string, number[]> = Object.fromEntries(kinds.map((k) => [k, []]));
const bets: Record<string, number> = Object.fromEntries(kinds.map((k) => [k, 0]));
const t0 = performance.now();
for (let i = 0; i < ROUNDS; i++) {
  const { pub, secret } = makeRound(i, i * 3 + 101, i * 5 + 202, zero);
  const acc = oddsChunk(pub, zero, newAcc(), ODDS_RUNS, i * 7 + 303);
  const odds = finalizeOdds(acc);
  const tl = runRace(pub, secret, i * 11 + 404, zero);
  for (const kind of kinds) {
    const p = kind === 'none' ? probs(acc).win : informedWin(pub, secret, kind, i * 13 + 505);
    let car = 0;
    for (let c = 1; c < 22; c++) if (odds.win[c] <= ODDS_CAP && (odds.win[car] > ODDS_CAP || p[c] * odds.win[c] > p[car] * odds.win[car])) car = c;
    if (p[car] * odds.win[car] <= EDGE_MIN) { profit[kind].push(0); continue; }
    bets[kind]++;
    profit[kind].push(payout({ kind: 'win', car, other: null, stake: ROUND_LIMIT, odds: odds.win[car] }, tl) - ROUND_LIMIT);
  }
}
console.log(`${ROUNDS} 회차, ${((performance.now() - t0) / 1000).toFixed(0)}초`);
for (const kind of kinds) {
  const xs = profit[kind];
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (xs.length - 1));
  console.log(`${kind.padEnd(8)} 회차당 평균 이익 ${mean.toFixed(1).padStart(7)}  표준오차 ${(sd / Math.sqrt(xs.length)).toFixed(1).padStart(6)}  건 회차 ${bets[kind]}`);
}
