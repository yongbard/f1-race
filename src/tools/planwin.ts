// 마른 날 타이어 계획별 우승 비율 (계획마다 팀 수로 나눠 1 = 공평). 정보(타이어 계획) 값이 크면 계획 하나가 너무 세다는 뜻.
// npm run planwin -- [경기 수=3000]
import { makeRound } from '../sim/round';
import { runRace } from '../sim/race';
import { DRIVERS } from '../sim/grid';

const N = Number(process.argv[2] ?? 3000);
const zero = Array(11).fill(0);
const name = (p: { start: string; pitLap: number | null }) => (p.pitLap === null ? `${p.start} 끝까지` : `S → ${p.pitLap}바퀴 끝 피트`);
const wins: Record<string, number> = {}, teams: Record<string, number> = {};
let dry = 0;
for (let i = 0; i < N; i++) {
  const { pub, secret } = makeRound(i, i * 3 + 1, i * 5 + 2, zero);
  if (pub.weather === 'rain') continue;
  const tl = runRace(pub, secret, i * 7 + 3, zero);
  if (tl.wet.some((w) => w.wetness > 0)) continue;
  dry++;
  for (const p of secret.plan) teams[name(p)] = (teams[name(p)] ?? 0) + 1;
  const w = name(secret.plan[DRIVERS[tl.finish[0]].team]);
  wins[w] = (wins[w] ?? 0) + 1;
}
console.log(`마른 경기 ${dry}`);
for (const k of Object.keys(teams).sort()) console.log(`${k.padEnd(14)} 우승 ${(((wins[k] ?? 0) / dry) * 100).toFixed(1)}%  팀 비율 ${((teams[k] / dry / 11) * 100).toFixed(1)}%  → ${(((wins[k] ?? 0) / dry) / (teams[k] / dry / 11)).toFixed(2)}`);
