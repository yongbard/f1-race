// 스타일 하나의 효과: 그 스타일을 끈 것과 켠 것을 같은 시드로 N경기씩 돌려, 그 스타일 선수(팀 스타일이면 그 팀 선수)의 우승 수를 비교한다.
// npm run stylefx -- [경기 수=1500] [스타일]   (스타일을 빼면 모든 스타일을 한 줄씩)
import { makeRound } from '../sim/round';
import { runRace } from '../sim/race';
import { DRIVERS, TEAMS, STYLE_FX, STYLE_KO, type DriverStyle, type TeamStyle } from '../sim/grid';

type Style = DriverStyle | TeamStyle;
const OFF: Record<Style, Partial<typeof STYLE_FX>> = {
  attack: { pass: 0, attackCare: 1 }, defend: { defend: 0 }, tyre: { tyreCare: 1 }, wet: { wetBonus: 0 }, start: { start: 1 }, steady: { steady: 1 },
  straight: { line: 0 }, corner: { cornerLine: 0 }, pit: { pit: 0 }, weather: { weatherPit: 0 },
};
const N = Number(process.argv[2] ?? 1500);
const zero = Array(11).fill(0);
function wins(): number[] {
  const w = Array(22).fill(0);
  for (let i = 0; i < N; i++) {
    const { pub, secret } = makeRound(i, i * 3 + 1, i * 5 + 2, zero);
    w[runRace(pub, secret, i * 7 + 3, zero).finish[0]]++;
  }
  return w;
}
const mine = (s: Style) => DRIVERS.map((d, i) => i).filter((i) => DRIVERS[i].style === s || TEAMS[DRIVERS[i].team].style === s);
const keep = { ...STYLE_FX };
const on = wins();
const list = (process.argv[3] ? [process.argv[3]] : Object.keys(OFF)) as Style[];
for (const s of list) {
  Object.assign(STYLE_FX, keep, OFF[s]);
  const off = wins();
  Object.assign(STYLE_FX, keep);
  const ids = mine(s);
  const a = ids.reduce((x, i) => x + on[i], 0), b = ids.reduce((x, i) => x + off[i], 0);
  console.log(`${STYLE_KO[s].name.padEnd(8)} 선수 ${ids.length}명 우승 켬 ${a} / 끔 ${b} → ${(((a - b) / Math.max(1, b)) * 100).toFixed(0)}%`);
}
