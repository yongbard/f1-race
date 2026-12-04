// 출발 자리와 능력이 결과를 얼마나 정하는지 본다: 출발 자리별 우승 %, 능력 상위 8명(강한 선수)이 이긴 비율,
// 그리고 경기마다 미리 돌린 배당에서 30배 안(우승 확률 3% 이상)에 드는 선수 수.
// npm run gridwin -- [경기 수=3000] [배당 볼 경기 수=40]
import { makeRound, paceOf } from '../sim/round';
import { runRace } from '../sim/race';
import { DRIVERS } from '../sim/grid';
import { newAcc, oddsChunk, probs, ODDS_RUNS } from '../sim/odds';

const N = Number(process.argv[2] ?? 3000), M = Number(process.argv[3] ?? 40);
const zero = Array(11).fill(0);
/** 능력 상위 8명: 마른 날 반반 구간, 새 소프트의 구간 시간이 빠른 순 */
export const strong = (() => {
  const t = DRIVERS.map((_, c) => paceOf(c, { straight: 0.5, wetness: 0, tyre: 'S', tyreAge: 0, condition: 0, boost: zero }));
  return new Set(DRIVERS.map((_, i) => i).sort((a, b) => t[a] - t[b]).slice(0, 8));
})();
const win = Array(22).fill(0);
let strongWins = 0;
for (let i = 0; i < N; i++) {
  const { pub, secret } = makeRound(i, i * 3 + 1, i * 5 + 2, zero);
  const tl = runRace(pub, secret, i * 7 + 3, zero);
  win[pub.grid.indexOf(tl.finish[0])]++;
  if (strong.has(tl.finish[0])) strongWins++;
}
let bettable = 0;
for (let i = 0; i < M; i++) {
  const { pub } = makeRound(100000 + i, i * 3 + 1, i * 5 + 2, zero);
  const p = probs(oddsChunk(pub, zero, newAcc(), ODDS_RUNS, i)).win;
  bettable += p.filter((x) => x >= 0.03).length;
}
console.log(`${N}경기. 강한 선수 8명(${[...strong].map((c) => DRIVERS[c].code).join(' ')}) 우승 ${(strongWins / N * 100).toFixed(1)}%`);
console.log(`출발 자리 우승 %: ${win.slice(0, 10).map((w, s) => `${s + 1}:${(w / N * 100).toFixed(1)}`).join(' ')}`);
console.log(`경기마다 30배 안 선수 평균 ${(bettable / M).toFixed(1)}명 (${M}경기 × ${ODDS_RUNS}판)`);
