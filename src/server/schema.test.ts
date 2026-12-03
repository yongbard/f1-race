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
  for (const [q, args] of [[Q_RECENT, [1000]], [Q_PENDING, []]] as const) {
    const plan = db.prepare('EXPLAIN QUERY PLAN ' + q).all(...args) as { detail: string }[];
    expect(plan.map(p => p.detail).join(' | ')).not.toMatch(/^SCAN rounds$|SCAN rounds(?! USING)/);
  }
  expect((db.prepare(Q_PENDING).all() as { round: number }[]).map(r => r.round)).toEqual([500]);
  expect((db.prepare(Q_RECENT).all(1000) as { round: number }[]).map(r => r.round)).toHaveLength(8);
});

test('v1 표를 v2 로 올리면 지난 경기는 정산됨, 지급·마감 기준은 지금', () => {
  const db = new DatabaseSync(':memory:');
  for (const s of V1) db.exec(s);
  db.exec("INSERT INTO rounds(round, status, pub, secret, pub_seed) VALUES (600, 'raced', '{}', '{}', 0), (601, 'ready', '{}', '{}', 0)");
  const now = roundStart(600) + 5000;
  migrate(toDb(db), now);
  migrate(toDb(db), now + 3600_000 * 5); // 두 번 해도 같다
  expect(db.prepare(Q_PENDING).all().map((r) => ({ ...r }))).toEqual([{ round: 601, status: 'ready' }]);
  const meta = Object.fromEntries((db.prepare(Q_META).all() as { k: string; v: number }[]).map((r) => [r.k, r.v]));
  expect(meta).toEqual({ schema: 2, granted_hour: hourAt(now), closed_season: seasonOf(600) - 1 });
});
test('빈 DB 도 바로 v2', () => {
  const db = new DatabaseSync(':memory:');
  migrate(toDb(db), roundStart(600));
  expect((db.prepare("SELECT v FROM meta WHERE k = 'schema'").get() as { v: number }).v).toBe(2);
  expect({ ...db.prepare('SELECT count(*) AS n FROM players').get() }).toEqual({ n: 0 });
});
