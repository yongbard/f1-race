// 팀 격차 측정: 3바퀴 경기를 N시간(1시간 = 15경기) 돌려 팀별 경기 우승 %, 1시간 팀 1위 % 를 찍는다.
// npm run spread -- [시간 수=400] [후원 팀=-1] [후원 효과=0]
import { makeRound } from '../sim/round';
import { runRace } from '../sim/race';
import { roundPoints } from '../shared/economy';
import { hourWinners } from '../shared/spend';
import { DRIVERS, TEAMS } from '../sim/grid';

const HOURS = Number(process.argv[2] ?? 400);
const team = Number(process.argv[3] ?? -1);
const boost = Array(11).fill(0);
if (team >= 0) boost[team] = Number(process.argv[4] ?? 0);

/** 팀별 경기 우승 비율과 1시간 1위 비율 (동점이면 같이 1위) */
export function measure(hours: number, boost: number[]): { race: number[]; hour: number[]; driver: number[] } {
  const race = Array(11).fill(0), hour = Array(11).fill(0), driver = Array(22).fill(0);
  for (let h = 0; h < hours; h++) {
    const pts = Array(11).fill(0), wins = Array(11).fill(0);
    for (let i = 0; i < 15; i++) {
      const n = h * 15 + i;
      const { pub, secret } = makeRound(n, n * 3 + 1, n * 5 + 2, boost);
      const p = roundPoints(runRace(pub, secret, n * 7 + 3, boost));
      p.team.forEach((x, t) => (pts[t] += x));
      if (p.winner !== null) { race[DRIVERS[p.winner].team]++; wins[DRIVERS[p.winner].team]++; driver[p.winner]++; }
    }
    for (const t of hourWinners(pts, wins)) hour[t]++;
  }
  return { race: race.map((x) => x / hours / 15), hour: hour.map((x) => x / hours), driver: driver.map((x) => x / hours / 15) };
}

if (process.argv[1]?.endsWith('spread.ts')) {
  const m = measure(HOURS, boost);
  console.log(`${HOURS}시간 (${HOURS * 15}경기)${team >= 0 ? `, ${TEAMS[team].name} 후원 효과 ${boost[team]}` : ''}`);
  console.log('팀              경기 우승 %   1시간 1위 %');
  TEAMS.forEach((t, i) => console.log(`${t.name.padEnd(16)}${(m.race[i] * 100).toFixed(1).padStart(10)}${(m.hour[i] * 100).toFixed(1).padStart(13)}`));
  const lo = m.driver.indexOf(Math.min(...m.driver)), hi = m.driver.indexOf(Math.max(...m.driver));
  console.log(`선수 우승 % 최소 ${DRIVERS[lo].code} ${(m.driver[lo] * 100).toFixed(2)}, 최대 ${DRIVERS[hi].code} ${(m.driver[hi] * 100).toFixed(2)}`);
}
