// 한 시즌(1008경기) 팀 챔피언십 순위가 얼마나 정해진 대로 나오는지, 후원 효과가 순위를 얼마나 바꾸는지 잰다.
import { makeRound } from '../sim/round';
import { runRace } from '../sim/race';
import { roundPoints } from '../shared/economy';
import { TEAMS } from '../sim/grid';

const SEASONS = Number(process.argv[2] ?? 4);
const boostTeam = Number(process.argv[3] ?? -1);
const boostVal = Number(process.argv[4] ?? 0);
const boost = Array(11).fill(0);
if (boostTeam >= 0) boost[boostTeam] = boostVal;
const ranks: number[][] = TEAMS.map(() => []);
for (let s = 0; s < SEASONS; s++) {
  const pts = Array(11).fill(0);
  for (let i = 0; i < 1008; i++) {
    const n = s * 1008 + i;
    const { pub, secret } = makeRound(n, n * 3 + 1, n * 5 + 2, boost);
    const tl = runRace(pub, secret, n * 7 + 3, boost);
    roundPoints(tl).team.forEach((p, t) => (pts[t] += p));
  }
  const order = pts.map((_, t) => t).sort((a, b) => pts[b] - pts[a]);
  order.forEach((t, r) => ranks[t].push(r + 1));
  console.log(`season ${s}`, order.map((t) => `${TEAMS[t].name}:${pts[t]}`).join(' '));
}
TEAMS.forEach((t, i) => console.log(t.name.padEnd(14), ranks[i].join(',')));
