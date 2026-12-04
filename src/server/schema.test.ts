// vite 5 는 node:sqlite 를 모르므로 Node 내장 모듈을 직접 꺼낸다
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
import { migrate, Q_RECENT, Q_PENDING, Q_META } from './schema';
import { toDb } from './testdb';
import { roundStart } from '../sim/schedule';
import { hourAt, seasonOf } from '../shared/economy';

// 1단계 표 (배포된 서버에 이미 있는 모양)
const V1 = [
  `CREATE TABLE IF NOT EXISTS rounds(
    round INTEGER PRIMARY KEY, status TEXT NOT NULL, pub TEXT NOT NULL, secret TEXT NOT NULL,
    pub_seed INTEGER NOT NULL, odds_acc TEXT, odds TEXT, race_seed INTEGER, timeline TEXT)`,
  "CREATE INDEX IF NOT EXISTS pending ON rounds(round, status) WHERE status != 'raced'",
];

// 무료 플랜은 하루 읽는 줄 수에 한도가 있다(500만). 알람마다 표 전체를 읽으면 넘는다.
test('회차 상태 쿼리는 표 전체를 읽지 않는다', () => {
  const db = new DatabaseSync(':memory:');
  migrate(toDb(db), roundStart(1000));
  const ins = db.prepare("INSERT INTO rounds(round, status, pub, secret, pub_seed) VALUES (?, ?, '{}', '{}', 0)");
  for (let r = 0; r < 1008; r++) ins.run(r, r === 500 ? 'ready' : 'settled');
  for (const [q, args] of [[Q_RECENT, [1000]], [Q_PENDING, [0]]] as const) {
    const plan = db.prepare('EXPLAIN QUERY PLAN ' + q).all(...args) as { detail: string }[];
    expect(plan.map(p => p.detail).join(' | ')).not.toMatch(/^SCAN rounds$|SCAN rounds(?! USING)/);
  }
  expect((db.prepare(Q_PENDING).all(0) as { round: number }[]).map(r => r.round)).toEqual([500]);
  expect((db.prepare(Q_RECENT).all(1000) as { round: number }[]).map(r => r.round)).toHaveLength(8);
});

test('v1 표를 v2 로 올리면 지급·마감·정산 경계는 지금', () => {
  const db = new DatabaseSync(':memory:');
  for (const s of V1) db.exec(s);
  db.exec("INSERT INTO rounds(round, status, pub, secret, pub_seed) VALUES (600, 'raced', '{}', '{}', 0), (601, 'ready', '{}', '{}', 0)");
  const now = roundStart(600) + 5000;
  migrate(toDb(db), now);
  migrate(toDb(db), now + 3600_000 * 5); // 두 번 해도 같다
  expect(db.prepare(Q_PENDING).all(600).map((r) => ({ ...r }))).toEqual([{ round: 600, status: 'raced' }, { round: 601, status: 'ready' }]);
  const meta = Object.fromEntries((db.prepare(Q_META).all() as { k: string; v: number }[]).map((r) => [r.k, r.v]));
  expect(meta).toEqual({ schema: 3, granted_hour: hourAt(now), closed_season: seasonOf(600) - 1, settled_below: 600 });
});
test('빈 DB 도 바로 v3', () => {
  const db = new DatabaseSync(':memory:');
  migrate(toDb(db), roundStart(600));
  expect((db.prepare("SELECT v FROM meta WHERE k = 'schema'").get() as { v: number }).v).toBe(3);
  expect({ ...db.prepare('SELECT count(*) AS n FROM players').get() }).toEqual({ n: 0 });
});

// 배포된 서버에는 지난 경기 약 1000개(각 타임라인 약 20KB)가 'raced' 로 있다. 이 줄을 다시 쓰면 CPU 한도를 넘으므로 건드리지 않고,
// meta 의 settled_below 아래는 정산된 것으로 본다 (7일 정리가 조금씩 지운다).
test('v2 로 올릴 때 지난 회차 줄은 건드리지 않고 정산 대기에서 뺀다', () => {
  const db = new DatabaseSync(':memory:');
  for (const s of V1) db.exec(s);
  const big = 'x'.repeat(20_000);
  const ins = db.prepare("INSERT INTO rounds(round, status, pub, secret, pub_seed, timeline) VALUES (?, 'raced', '{}', ?, 0, ?)");
  for (let r = 0; r <= 600; r++) ins.run(r, big, big);
  migrate(toDb(db), roundStart(600) + 5000);
  expect({ ...db.prepare('SELECT status, length(timeline) AS tl FROM rounds WHERE round = 599').get() }).toEqual({ status: 'raced', tl: 20_000 });
  const below = (db.prepare("SELECT v FROM meta WHERE k = 'settled_below'").get() as { v: number }).v;
  expect(below).toBe(600);
  expect(db.prepare(Q_PENDING).all(below).map((r) => ({ ...r }))).toEqual([{ round: 600, status: 'raced' }]); // 지금 회차는 제때 정산
});

test('v2 표를 v3 로 올려도 사람과 돈은 그대로', () => {
  const db = new DatabaseSync(':memory:');
  for (const q of V1) db.exec(q);
  db.exec('CREATE TABLE meta(k TEXT PRIMARY KEY, v INTEGER NOT NULL)');
  db.exec('CREATE TABLE players(uid TEXT PRIMARY KEY, name TEXT NOT NULL, money INTEGER NOT NULL, created INTEGER NOT NULL)');
  db.exec("INSERT INTO meta VALUES ('schema', 2), ('granted_hour', 5), ('closed_season', -1), ('settled_below', 0)");
  db.exec("INSERT INTO players VALUES ('u1', 'abcd1', 4321, 0)");
  migrate(toDb(db), roundStart(600));
  migrate(toDb(db), roundStart(600));
  expect({ ...db.prepare('SELECT money, title, color, flag FROM players').get() }).toEqual({ money: 4321, title: null, color: null, flag: null });
  const v = (k: string) => (db.prepare('SELECT v FROM meta WHERE k = ?').get(k) as { v: number }).v;
  expect(v('schema')).toBe(3);
  expect(v('granted_hour')).toBe(5);
  for (const t of ['sponsors', 'achievements', 'owned', 'intel']) expect({ ...db.prepare('SELECT count(*) AS n FROM ' + t).get() }).toEqual({ n: 0 });
});
