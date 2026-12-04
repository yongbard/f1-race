// 배당: 공개 정보(코스, 출발 날씨, 예선, 후원 효과)는 그대로 두고, 숨은 값은 매번 분포에서 새로 뽑아
// 경기를 여러 번 미리 돌린다. 실제 경기와는 다른 난수를 쓴다.
import { makeRng } from './rng';
import { sampleSecret, type RoundPublic } from './round';
import { runRace } from './race';

export const EDGE = 0.1; // 집 몫
export const ODDS_MIN = 1.01;
export const ODDS_MAX = 30; // 사용자 결정 5단계 (100배는 너무 크다). 알맞은 배당이 이보다 크면 0 = 가능성 낮음, 걸 수 없다
export const ODDS_RUNS = 300;
export const ODDS_CHUNK = 4; // 한 알람에서 돌리는 횟수. 16 은 로컬 p99 3.6ms 였지만 배포 서버에서 9 ~ 34ms (10ms 한도 넘음, 2026-12-04 tail) → 4 (300판 = 알람 75번 약 38초)

const N = 22;

export interface OddsAcc {
  runs: number;
  win: number[];
  top3: number[];
}

export interface Odds {
  win: number[];
  top3: number[];
}

export const newAcc = (): OddsAcc => ({
  runs: 0,
  win: new Array(N).fill(0),
  top3: new Array(N).fill(0),
});

export function oddsChunk(pub: RoundPublic, boost: number[], acc: OddsAcc, n: number, baseSeed: number): OddsAcc {
  const base = makeRng(baseSeed);
  for (let k = 0; k < n; k++) {
    const rng = base.fork(acc.runs);
    const secret = sampleSecret(pub.weather, rng);
    const tl = runRace(pub, secret, Math.floor(rng.next() * 4294967296), boost);
    acc.win[tl.finish[0]]++;
    for (let i = 0; i < 3; i++) acc.top3[tl.finish[i]]++;
    acc.runs++;
  }
  return acc;
}

export function probs(acc: OddsAcc): { win: number[]; top3: number[] } {
  const p = (x: number) => (x + 0.5) / (acc.runs + 1);
  return { win: acc.win.map(p), top3: acc.top3.map(p) };
}

function price(p: number): number {
  const fair = Math.round((1 / p) * (1 - EDGE) * 100) / 100;
  return fair > ODDS_MAX ? 0 : Math.max(ODDS_MIN, fair);
}

export function finalizeOdds(acc: OddsAcc): Odds {
  const pr = probs(acc);
  return { win: pr.win.map(price), top3: pr.top3.map(price) };
}
