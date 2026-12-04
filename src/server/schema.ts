// 패독 SQLite 표와 쿼리. 무료 플랜의 하루 읽기 한도 때문에 알람마다 쓰는 쿼리는 표 전체를 읽지 않는다.
// 표 버전은 meta 의 schema. 1단계(v1)는 meta 없이 rounds 만 있었다.
import { roundAt } from '../sim/schedule';
import { hourAt, seasonOf } from '../shared/economy';

/** Cloudflare SqlStorage 와 node:sqlite(시험) 가 같이 맞추는 모양 */
export interface Db {
  exec<T = Record<string, unknown>>(query: string, ...args: unknown[]): { toArray(): T[] };
}

const V1 = [
  `CREATE TABLE IF NOT EXISTS rounds(
    round INTEGER PRIMARY KEY, status TEXT NOT NULL, pub TEXT NOT NULL, secret TEXT NOT NULL,
    pub_seed INTEGER NOT NULL, odds_acc TEXT, odds TEXT, race_seed INTEGER, timeline TEXT)`,
];

const V2 = [
  'CREATE TABLE IF NOT EXISTS players(uid TEXT PRIMARY KEY, name TEXT NOT NULL, money INTEGER NOT NULL, created INTEGER NOT NULL)',
  `CREATE TABLE IF NOT EXISTS bets(id INTEGER PRIMARY KEY, uid TEXT NOT NULL, round INTEGER NOT NULL, kind TEXT NOT NULL,
    car INTEGER NOT NULL, other INTEGER, stake INTEGER NOT NULL, odds REAL NOT NULL, payout INTEGER, at INTEGER NOT NULL)`,
  'CREATE INDEX IF NOT EXISTS bets_round ON bets(round)',
  'CREATE INDEX IF NOT EXISTS bets_uid ON bets(uid, round)',
  `CREATE TABLE IF NOT EXISTS standings(season INTEGER, kind TEXT, id INTEGER, pts INTEGER NOT NULL, wins INTEGER NOT NULL,
    PRIMARY KEY(season, kind, id))`,
  `CREATE TABLE IF NOT EXISTS fame(season INTEGER, kind TEXT, rank INTEGER, who TEXT NOT NULL, value INTEGER NOT NULL,
    PRIMARY KEY(season, kind, rank))`,
  'DROP INDEX IF EXISTS pending',
  // 정산하지 않은 회차만 담는 부분 색인 (보통 0 ~ 3줄)
  "CREATE INDEX IF NOT EXISTS unsettled ON rounds(round, status) WHERE status != 'settled'",
];

// 3단계: 팀 후원(시즌별), 업적, 산 꾸미기 물건, 산 정보, 이름 꾸미기
const V3 = [
  `CREATE TABLE IF NOT EXISTS sponsors(season INTEGER, uid TEXT, team INTEGER, amount INTEGER NOT NULL, weight INTEGER NOT NULL,
    at INTEGER NOT NULL, PRIMARY KEY(season, uid, team))`,
  'CREATE TABLE IF NOT EXISTS achievements(uid TEXT, key TEXT, season INTEGER, PRIMARY KEY(uid, key, season))',
  'CREATE TABLE IF NOT EXISTS owned(uid TEXT, item TEXT, PRIMARY KEY(uid, item))',
  'CREATE TABLE IF NOT EXISTS intel(uid TEXT, round INTEGER, what TEXT, PRIMARY KEY(uid, round, what))',
  'ALTER TABLE players ADD COLUMN title TEXT',
  'ALTER TABLE players ADD COLUMN color INTEGER',
  'ALTER TABLE players ADD COLUMN flag INTEGER',
];

export function migrate(db: Db, now: number): void {
  db.exec('CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v INTEGER NOT NULL)');
  const row = db.exec<{ v: number }>("SELECT v FROM meta WHERE k = 'schema'").toArray()[0];
  const ver = row?.v ?? 0;
  if (ver < 1) for (const q of V1) db.exec(q);
  if (ver < 2) {
    for (const q of V2) db.exec(q);
    const set = 'INSERT OR REPLACE INTO meta(k, v) VALUES (?, ?)';
    db.exec(set, 'granted_hour', hourAt(now));
    db.exec(set, 'closed_season', seasonOf(roundAt(now)) - 1);
    // 1단계 회차(베팅 없음)는 정산된 것으로 본다. 1000줄(각 약 20KB)의 status 를 고쳐 쓰면 CPU 한도를 몇 배 넘으므로
    // 줄은 그대로 두고 경계만 적는다. 남은 줄은 prep 의 7일 정리가 하나씩 지운다.
    db.exec(set, 'settled_below', roundAt(now));
    db.exec(set, 'schema', 2);
  }
  if (ver < 3) {
    for (const q of V3) db.exec(q);
    db.exec("INSERT OR REPLACE INTO meta(k, v) VALUES ('schema', 3)");
  }
}

// 지금 회차부터
export const Q_RECENT = 'SELECT round, status FROM rounds WHERE round >= ?';
// 정산하지 않은 회차 (늦게 깨어났을 때 따라잡기, 정산 기다리기). 인자는 meta 의 settled_below
export const Q_PENDING = "SELECT round, status FROM rounds WHERE status != 'settled' AND round >= ?";
export const Q_META = 'SELECT k, v FROM meta';
