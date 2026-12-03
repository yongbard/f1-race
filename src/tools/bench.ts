// 한 알람에서 하는 일의 CPU 시간을 잰다 (Cloudflare 무료 한도 10ms, 목표 p99 4ms 이하).
import { makeRound } from '../sim/round';
import { runRace } from '../sim/race';
import { newAcc, oddsChunk } from '../sim/odds';

const zero = Array(11).fill(0);
const ROUNDS = 200, WARM = 50;

function stat(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  return `p50 ${s[Math.floor(s.length * 0.5)].toFixed(2)}ms  p99 ${s[Math.floor(s.length * 0.99)].toFixed(2)}ms`;
}

function time<T>(f: () => T): [number, T] {
  const t0 = performance.now();
  const r = f();
  return [performance.now() - t0, r];
}

const prep: number[] = [], race: number[] = [];
const chunks: Record<number, number[]> = { 2: [], 4: [], 8: [], 16: [] };
for (let i = 0; i < ROUNDS + WARM; i++) {
  const [tp, r] = time(() => makeRound(i, i * 3 + 1, i * 5 + 2, zero));
  const [tr] = time(() => JSON.stringify(runRace(r.pub, r.secret, i * 7 + 3, zero)));
  const tc: Record<number, number> = {};
  for (const n of [2, 4, 8, 16]) tc[n] = time(() => oddsChunk(r.pub, zero, newAcc(), n, i))[0];
  if (i < WARM) continue;
  prep.push(tp); race.push(tr);
  for (const n of [2, 4, 8, 16]) chunks[n].push(tc[n]);
}
console.log(`makeRound          ${stat(prep)}`);
console.log(`runRace+stringify  ${stat(race)}`);
for (const n of [2, 4, 8, 16]) console.log(`oddsChunk(${String(n).padStart(2)})      ${stat(chunks[n])}`);
