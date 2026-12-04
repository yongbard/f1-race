// 배당: 공개 정보(코스, 출발 날씨, 예선, 후원 효과)는 그대로 두고, 숨은 값은 매번 분포에서 새로 뽑아
// 경기를 여러 번 미리 돌린다. 실제 경기와는 다른 난수를 쓴다.
import { makeRng } from './rng';
import { sampleSecret, type RoundPublic } from './round';
import { runRace } from './race';

export const EDGE = 0.1; // 집 몫
export const ODDS_MIN = 1.01;
export const ODDS_MAX = 100;
export const ODDS_RUNS = 300;
export const ODDS_CHUNK = 8; // 한 알람에서 돌리는 횟수 (3바퀴, 측정 p99 4.0ms. 300판 = 알람 38번 약 19초)

const N = 22;

export interface OddsAcc {
  runs: number;
  win: number[];
  top3: number[];
  ahead: number[]; // 22×22, i 가 j 앞
  both: number[]; // 22×22, 둘 다 리타이어
}

export interface Odds {
  win: number[];
  top3: number[];
  h2h: number[]; // 22×22, i 가 j 를 이기는 배당, 대각선 0
}

export const newAcc = (): OddsAcc => ({
  runs: 0,
  win: new Array(N).fill(0),
  top3: new Array(N).fill(0),
  ahead: new Array(N * N).fill(0),
  both: new Array(N * N).fill(0),
});

export function oddsChunk(pub: RoundPublic, boost: number[], acc: OddsAcc, n: number, baseSeed: number): OddsAcc {
  const base = makeRng(baseSeed);
  const rank = new Int32Array(N);
  const out = new Uint8Array(N);
  for (let k = 0; k < n; k++) {
    const rng = base.fork(acc.runs);
    const secret = sampleSecret(pub.weather, rng);
    const tl = runRace(pub, secret, Math.floor(rng.next() * 4294967296), boost);
    out.fill(0);
    for (const r of tl.retires) out[r.car] = 1;
    tl.finish.forEach((car, i) => (rank[car] = i));
    acc.win[tl.finish[0]]++;
    for (let i = 0; i < 3; i++) acc.top3[tl.finish[i]]++;
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        if (i === j) continue;
        if (out[i] && out[j]) acc.both[i * N + j]++;
        else if (rank[i] < rank[j]) acc.ahead[i * N + j]++;
      }
    acc.runs++;
  }
  return acc;
}

export function probs(acc: OddsAcc): { win: number[]; top3: number[] } {
  const p = (x: number) => (x + 0.5) / (acc.runs + 1);
  return { win: acc.win.map(p), top3: acc.top3.map(p) };
}

const price = (p: number) => Math.min(ODDS_MAX, Math.max(ODDS_MIN, Math.round((1 / p) * (1 - EDGE) * 100) / 100));

export function finalizeOdds(acc: OddsAcc): Odds {
  const pr = probs(acc);
  const h2h = new Array(N * N).fill(0);
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++)
      if (i !== j) h2h[i * N + j] = price((acc.ahead[i * N + j] + 0.5) / (acc.runs - acc.both[i * N + j] + 1));
  return { win: pr.win.map(price), top3: pr.top3.map(price), h2h };
}
