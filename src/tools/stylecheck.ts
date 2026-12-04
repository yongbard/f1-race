// 스타일 측정: N경기를 돌려 팀별 우승 %, 스타일별 선수 평균 우승 %, 조건(코스 직선 많음/적음, 비)별 우승 팀 1 ~ 3위를 찍는다.
// npm run stylecheck -- [경기 수=2000]
import { makeRound } from '../sim/round';
import { runRace } from '../sim/race';
import { DRIVERS, TEAMS, STYLE_KO, type DriverStyle, type TeamStyle } from '../sim/grid';

const N = Number(process.argv[2] ?? 2000);
const zero = Array(11).fill(0);
const team = Array(11).fill(0), drv = Array(22).fill(0);
const cond: Record<string, number[]> = { '직선 많음': Array(11).fill(0), '코너 많음': Array(11).fill(0), '비': Array(11).fill(0) };
for (let i = 0; i < N; i++) {
  const { pub, secret } = makeRound(i, i * 3 + 1, i * 5 + 2, zero);
  const tl = runRace(pub, secret, i * 7 + 3, zero);
  const w = tl.finish[0], t = DRIVERS[w].team;
  team[t]++; drv[w]++;
  const st = pub.track.straight.reduce((a, b) => a + b, 0) / pub.track.straight.length;
  if (tl.wet.some((x) => x.wetness > 0.3)) cond['비'][t]++;
  else if (st > 0.55) cond['직선 많음'][t]++;
  else if (st < 0.45) cond['코너 많음'][t]++;
}
const pct = (x: number, n: number) => ((x / n) * 100).toFixed(1);
console.log(`${N}경기 팀 우승 %`);
TEAMS.forEach((t, i) => console.log(`  ${t.ko.padEnd(8)} ${STYLE_KO[t.style].name.padEnd(6)} ${pct(team[i], N).padStart(5)}`));
const styles = [...new Set(DRIVERS.map((d) => d.style))] as DriverStyle[];
console.log('선수 스타일 평균 우승 %');
for (const s of styles) {
  const ids = DRIVERS.map((d, i) => i).filter((i) => DRIVERS[i].style === s);
  console.log(`  ${STYLE_KO[s].name.padEnd(8)} ${pct(ids.reduce((a, i) => a + drv[i], 0) / ids.length, N)}`);
}
const ts = [...new Set(TEAMS.map((t) => t.style))] as TeamStyle[];
for (const [k, arr] of Object.entries(cond)) {
  const n = arr.reduce((a, b) => a + b, 0);
  const top = arr.map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([x, i]) => `${TEAMS[i].ko} ${pct(x, n)}`).join(', ');
  const bySt = ts.map((s) => `${STYLE_KO[s].name} ${pct(TEAMS.reduce((a, t, i) => a + (t.style === s ? arr[i] : 0), 0), n)}`).join(', ');
  console.log(`${k} (${n}경기): ${top} | ${bySt}`);
}
console.log('선수 우승 % 최소', pct(Math.min(...drv), N), '최대', pct(Math.max(...drv), N));
