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

// 장부: 베팅 1000개(50명 × 20개) 중 한 알람 몫(SETTLE_CHUNK) 정산, 후원 600줄 1시간 정산, 200명 하루 마감. node:sqlite 메모리 DB.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
const { migrate } = await import('../server/schema');
const { toDb } = await import('../server/testdb');
const L = await import('../server/ledger');
const { roundStart } = await import('../sim/schedule');
const settle: number[] = [], close: number[] = [], pay: number[] = [];
for (let i = 0; i < 100 + 20; i++) {
  const raw = new DatabaseSync(':memory:');
  const db = toDb(raw);
  migrate(db, roundStart(600));
  const r = makeRound(i, i + 1, i + 2, zero);
  const tl = runRace(r.pub, r.secret, i, zero);
  raw.prepare("INSERT INTO rounds(round, status, pub, secret, pub_seed, timeline) VALUES (601, 'raced', '{}', '{}', 0, ?)").run(JSON.stringify(tl));
  const ins = raw.prepare("INSERT INTO bets(uid, round, kind, car, other, stake, odds, at) VALUES (?, 601, 'win', ?, NULL, 10, 3.5, 0)");
  for (let u = 0; u < 200; u++) L.ensurePlayer(db, 'u' + u, 'name' + u, u);
  for (let k = 0; k < 1000; k++) ins.run('u' + (k % 50), k % 22);
  // 회차 600 = 시즌 1, 40시 정각 → 41시 후원
  raw.exec("INSERT INTO standings SELECT 1, 'd', value, value * 3, 1 FROM json_each('[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21]')");
  raw.exec("INSERT INTO standings SELECT 1, 't', value, value * 5, 1 FROM json_each('[0,1,2,3,4,5,6,7,8,9,10]')");
  raw.exec("INSERT INTO hour_pts SELECT 41, value, value * 5, value % 3 FROM json_each('[0,1,2,3,4,5,6,7,8,9,10]')");
  for (let u = 0; u < 200; u++) for (const t of [u % 11, (u + 3) % 11, (u + 7) % 11]) L.sponsor(db, 'u' + u, t, 100, roundStart(600) + 1000); // 후원 600줄
  const text = raw.prepare('SELECT timeline FROM rounds WHERE round = 601').get() as { timeline: string };
  const [ts] = time(() => L.settleRound(db, 601, JSON.parse(text.timeline)));
  const [tp] = time(() => L.payHour(db, 41));
  const [tc] = time(() => L.closeSeason(db, 1));
  if (i >= 20) { settle.push(ts); close.push(tc); pay.push(tp); }
}
console.log(`settle ${L.SETTLE_CHUNK} of 1000  ${stat(settle)}`);
console.log(`payHour sponsors 600  ${stat(pay)}`);
console.log(`closeSeason 200 + sponsors 600  ${stat(close)}`);

// 하드 리셋(표 v4, 관리자 리셋): 7일치 회차 2520개(실제 3바퀴 타임라인)와 베팅이 있을 때 DROP 하고 새로 만들기
const { resetGame } = await import('../server/schema');
const reset: number[] = [];
const tls = Array.from({ length: 20 }, (_, i) => { const r = makeRound(i, i + 1, i + 2, zero); return JSON.stringify(runRace(r.pub, r.secret, i, zero)); });
for (let i = 0; i < 25; i++) {
  const raw = new DatabaseSync(':memory:');
  const db = toDb(raw);
  migrate(db, roundStart(600));
  const ins = raw.prepare("INSERT INTO rounds(round, status, pub, secret, pub_seed, timeline) VALUES (?, 'settled', '{}', ?, 0, ?)");
  for (let r = 0; r < 2520; r++) ins.run(r, 'x'.repeat(600), tls[r % 20]);
  const bet = raw.prepare("INSERT INTO bets(uid, round, kind, car, other, stake, odds, payout, at) VALUES ('u', ?, 'win', 1, NULL, 10, 3, 0, 0)");
  for (let k = 0; k < 5000; k++) bet.run(k % 2520);
  const [tr] = time(() => resetGame(db, roundStart(3000)));
  if (i >= 5) reset.push(tr);
}
console.log(`resetGame rounds 2520 + bets 5000 ${stat(reset)}`);
