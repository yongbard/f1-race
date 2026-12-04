// 후원 효과 상한 고르기: 한 팀에 효과 b 를 줬을 때 1시간 1위 % 가 효과 없을 때보다 몇 배인지.
// npm run boostcheck -- [시간 수=2000] [팀들=0,7,10] [효과들=0.001,0.0005,0.0003]
import { measure } from './spread';

const hours = Number(process.argv[2] ?? 2000);
const teams = (process.argv[3] ?? '0,7,10').split(',').map(Number);
const bs = (process.argv[4] ?? '0.001,0.0005,0.0003').split(',').map(Number);
const base = measure(hours, Array(11).fill(0)).hour;
console.log(`${hours}시간, 효과 0: ${base.map((x) => (x * 100).toFixed(1)).join(' ')}`);
for (const t of teams)
  for (const b of bs) {
    const boost = Array(11).fill(0);
    boost[t] = b;
    const p = measure(hours, boost).hour[t];
    console.log(`팀 ${t} 효과 ${b}: ${(base[t] * 100).toFixed(2)}% → ${(p * 100).toFixed(2)}% (×${(p / base[t]).toFixed(2)})`);
  }
