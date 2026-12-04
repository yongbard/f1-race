// 패독 SQLite 표와 쿼리. 무료 플랜의 하루 읽기 한도 때문에 알람마다 쓰는 쿼리는 표 전체를 읽지 않는다.
// 표 버전은 meta 의 schema. 1단계(v1)는 meta 없이 rounds 만 있었다. v1 ~ v3 은 4단계 하드 리셋으로 지운다.
import { roundAt } from '../sim/schedule';
import { hourAt, seasonOf, setSeasonShift, shiftAt } from '../shared/economy';

/** Cloudflare SqlStorage 와 node:sqlite(시험) 가 같이 맞추는 모양 */
export interface Db {
  exec<T = Record<string, unknown>>(query: string, ...args: unknown[]): { toArray(): T[] };
}

// 4단계 표. 회차 길이가 바뀌어 회차 번호가 달라지므로 v3 이하는 게임 기록을 모두 지우고 이 모양으로 새로 만든다 (하드 리셋).
const GAME = [
  `CREATE TABLE rounds(
    round INTEGER PRIMARY KEY, status TEXT NOT NULL, pub TEXT NOT NULL, secret TEXT NOT NULL,
    pub_seed INTEGER NOT NULL, odds_acc TEXT, odds TEXT, race_seed INTEGER, timeline TEXT)`,
  // 정산하지 않은 회차만 담는 부분 색인 (보통 0 ~ 3줄)
  "CREATE INDEX unsettled ON rounds(round, status) WHERE status != 'settled'",
  `CREATE TABLE players(uid TEXT PRIMARY KEY, name TEXT NOT NULL, money INTEGER NOT NULL, created INTEGER NOT NULL,
    title TEXT, color INTEGER, flag INTEGER, banned INTEGER NOT NULL DEFAULT 0, admin_name TEXT)`,
  `CREATE TABLE bets(id INTEGER PRIMARY KEY, uid TEXT NOT NULL, round INTEGER NOT NULL, kind TEXT NOT NULL,
    car INTEGER NOT NULL, other INTEGER, stake INTEGER NOT NULL, odds REAL NOT NULL, payout INTEGER, at INTEGER NOT NULL)`,
  'CREATE INDEX bets_round ON bets(round)',
  'CREATE INDEX bets_uid ON bets(uid, round)',
  `CREATE TABLE standings(season INTEGER, kind TEXT, id INTEGER, pts INTEGER NOT NULL, wins INTEGER NOT NULL,
    PRIMARY KEY(season, kind, id))`,
  'CREATE TABLE hour_pts(hour INTEGER, team INTEGER, pts INTEGER NOT NULL, wins INTEGER NOT NULL, PRIMARY KEY(hour, team))',
  `CREATE TABLE fame(season INTEGER, kind TEXT, rank INTEGER, who TEXT NOT NULL, value INTEGER NOT NULL,
    PRIMARY KEY(season, kind, rank))`,
  // 1시간 후원: 낸 때의 배수를 적어 둔다. payout 은 그 시간이 끝나 정산하기 전 null
  `CREATE TABLE sponsors(id INTEGER PRIMARY KEY, hour INTEGER NOT NULL, uid TEXT NOT NULL, team INTEGER NOT NULL,
    amount INTEGER NOT NULL, odds REAL NOT NULL, payout INTEGER, at INTEGER NOT NULL)`,
  'CREATE INDEX sponsors_hour ON sponsors(hour)',
  'CREATE INDEX sponsors_uid ON sponsors(uid, hour)',
  'CREATE TABLE achievements(uid TEXT, key TEXT, season INTEGER, PRIMARY KEY(uid, key, season))',
  'CREATE TABLE owned(uid TEXT, item TEXT, PRIMARY KEY(uid, item))',
  'CREATE TABLE intel(uid TEXT, round INTEGER, what TEXT, PRIMARY KEY(uid, round, what))',
];
const GAME_TABLES = ['rounds', 'players', 'bets', 'standings', 'hour_pts', 'fame', 'sponsors', 'achievements', 'owned', 'intel'];
// 리셋해도 남기는 것: 관리자가 한 일, 공지
const KEEP = [
  `CREATE TABLE IF NOT EXISTS admin_log(id INTEGER PRIMARY KEY, at INTEGER NOT NULL, op TEXT NOT NULL, target TEXT,
    amount INTEGER, reason TEXT)`,
  'CREATE TABLE IF NOT EXISTS notice(id INTEGER PRIMARY KEY CHECK (id = 1), text TEXT NOT NULL)',
];

/** 게임 표를 지우고 새로 만든다 (표 버전 4로 올릴 때, 관리자 리셋). 줄을 하나씩 지우지 않고 DROP 해서 CPU 한도 안에 든다 */
export function resetGame(db: Db, now: number): void {
  for (const t of GAME_TABLES) db.exec(`DROP TABLE IF EXISTS ${t}`);
  for (const q of [...GAME, ...KEEP]) db.exec(q);
  const set = 'INSERT OR REPLACE INTO meta(k, v) VALUES (?, ?)';
  db.exec(set, 'granted_hour', hourAt(now));
  db.exec(set, 'closed_season', seasonOf(roundAt(now)) - 1);
  db.exec(set, 'settled_below', roundAt(now));
  db.exec(set, 'paid_hour', hourAt(now));
  db.exec(set, 'schema', 4);
}

/** 지금 시각의 정시부터 24시간을 새 시즌으로 (관리자 리셋 뒤). 지급·마감 경계도 그 정시로 옮긴다 */
export function startSeasonNow(db: Db, now: number): void {
  const set = 'INSERT OR REPLACE INTO meta(k, v) VALUES (?, ?)';
  setSeasonShift(shiftAt(now));
  db.exec(set, 'season_shift', shiftAt(now));
  db.exec(set, 'closed_season', seasonOf(roundAt(now)) - 1);
  db.exec(set, 'granted_hour', hourAt(now));
}

export function migrate(db: Db, now: number): void {
  db.exec('CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v INTEGER NOT NULL)');
  const row = db.exec<{ v: number }>("SELECT v FROM meta WHERE k = 'schema'").toArray()[0];
  if ((row?.v ?? 0) < 4) resetGame(db, now);
  setSeasonShift(db.exec<{ v: number }>("SELECT v FROM meta WHERE k = 'season_shift'").toArray()[0]?.v ?? 0);
}

// 지금 회차부터
export const Q_RECENT = 'SELECT round, status FROM rounds WHERE round >= ?';
// 정산하지 않은 회차 (늦게 깨어났을 때 따라잡기, 정산 기다리기). 인자는 meta 의 settled_below
export const Q_PENDING = "SELECT round, status FROM rounds WHERE status != 'settled' AND round >= ?";
export const Q_META = 'SELECT k, v FROM meta';
