// vite 5 는 node:sqlite 를 모르므로 Node 내장 모듈을 직접 꺼낸다
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
import { migrate, resetGame, Q_RECENT, Q_PENDING, Q_META } from './schema';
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

const meta = (db: InstanceType<typeof DatabaseSync>) =>
  Object.fromEntries((db.prepare(Q_META).all() as { k: string; v: number }[]).map((r) => [r.k, r.v]));
const count = (db: InstanceType<typeof DatabaseSync>, t: string) => (db.prepare('SELECT count(*) AS n FROM ' + t).get() as { n: number }).n;
const cols = (db: InstanceType<typeof DatabaseSync>, t: string) => (db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name);

// 4단계: 회차 길이가 바뀌어 회차 번호가 달라지므로 게임 기록을 모두 지우고 새로 시작한다 (하드 리셋)
test('v3 표를 v4 로 올리면 게임 기록이 모두 비고 새 모양', () => {
  const db = new DatabaseSync(':memory:');
  for (const q of V1) db.exec(q);
  db.exec('CREATE TABLE meta(k TEXT PRIMARY KEY, v INTEGER NOT NULL)');
  db.exec('CREATE TABLE players(uid TEXT PRIMARY KEY, name TEXT NOT NULL, money INTEGER NOT NULL, created INTEGER NOT NULL, title TEXT, color INTEGER, flag INTEGER)');
  db.exec('CREATE TABLE bets(id INTEGER PRIMARY KEY, uid TEXT NOT NULL, round INTEGER NOT NULL, kind TEXT NOT NULL, car INTEGER NOT NULL, other INTEGER, stake INTEGER NOT NULL, odds REAL NOT NULL, payout INTEGER, at INTEGER NOT NULL)');
  db.exec('CREATE TABLE sponsors(season INTEGER, uid TEXT, team INTEGER, amount INTEGER NOT NULL, weight INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(season, uid, team))');
  db.exec("INSERT INTO meta VALUES ('schema', 3), ('granted_hour', 5), ('closed_season', -1), ('settled_below', 0)");
  db.exec("INSERT INTO players VALUES ('u1', 'abcd1', 4321, 0, 'rank1', 2, 3)");
  db.exec("INSERT INTO bets VALUES (1, 'u1', 601, 'win', 3, NULL, 100, 3, NULL, 0)");
  db.exec("INSERT INTO sponsors VALUES (0, 'u1', 3, 50, 40, 0)");
  db.exec("INSERT INTO rounds(round, status, pub, secret, pub_seed) VALUES (600, 'raced', '{}', '{}', 0)");
  const now = roundStart(600) + 5000;
  migrate(toDb(db), now);
  migrate(toDb(db), now + 3600_000); // 두 번 해도 다시 지우지 않는다
  for (const t of ['rounds', 'players', 'bets', 'sponsors', 'standings', 'fame', 'achievements', 'owned', 'intel', 'hour_pts']) expect(count(db, t)).toBe(0);
  expect(cols(db, 'players')).toEqual(expect.arrayContaining(['banned', 'admin_name']));
  expect(cols(db, 'sponsors')).toEqual(['id', 'hour', 'uid', 'team', 'amount', 'odds', 'payout', 'at']);
  expect(meta(db)).toEqual({ schema: 4, granted_hour: hourAt(now), closed_season: seasonOf(600) - 1, settled_below: 600, paid_hour: hourAt(now) });
});
test('빈 DB 도 바로 v4', () => {
  const db = new DatabaseSync(':memory:');
  migrate(toDb(db), roundStart(600));
  expect(meta(db).schema).toBe(4);
  expect(count(db, 'players')).toBe(0);
  expect(count(db, 'admin_log')).toBe(0);
});
test('resetGame 은 두 번 해도 되고, 관리자 기록과 공지는 남긴다', () => {
  const db = new DatabaseSync(':memory:');
  migrate(toDb(db), roundStart(600));
  db.exec("INSERT INTO players(uid, name, money, created) VALUES ('u1', 'abcd1', 5000, 0)");
  db.exec("INSERT INTO admin_log(at, op, target, amount, reason) VALUES (1, 'give', 'u1', 4000, '시험')");
  db.exec("INSERT INTO notice(id, text) VALUES (1, '점검 중')");
  resetGame(toDb(db), roundStart(700));
  resetGame(toDb(db), roundStart(700));
  expect(count(db, 'players')).toBe(0);
  expect(count(db, 'admin_log')).toBe(1);
  expect(count(db, 'notice')).toBe(1);
  expect(meta(db).settled_below).toBe(700);
});
