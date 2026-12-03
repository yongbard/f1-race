// 장부: 돈이 움직이는 SQL 은 모두 여기. 모두 동기 함수라 패독은 transactionSync 안에서 부른다.
import { roundAt } from '../sim/schedule';
import { DRIVERS } from '../sim/grid';
import type { Odds } from '../sim/odds';
import type { Timeline } from '../sim/race';
import {
  START_MONEY, HOURLY, betOdds, checkBet, grantCount, payout, roundPoints, seasonOf,
  type BetError, type BetInput, type BetKind,
} from '../shared/economy';
import type { BetView, FameRow, Me, SeasonInfo, Standing } from '../shared/protocol';
import { Q_META, Q_PENDING, Q_RECENT, type Db } from './schema';
import type { Status, World } from './cycle';

type BetRow = { id: number; uid: string; round: number; kind: BetKind; car: number; other: number | null; stake: number; odds: number; payout: number | null };

const view = (b: BetRow): BetView => ({
  id: b.id, round: b.round, kind: b.kind, car: b.car, other: b.other, stake: b.stake, odds: b.odds, payout: b.payout,
});
const meta = (db: Db) => new Map(db.exec<{ k: string; v: number }>(Q_META).toArray().map((r) => [r.k, r.v]));
const setMeta = (db: Db, k: string, v: number) => db.exec('INSERT OR REPLACE INTO meta(k, v) VALUES (?, ?)', k, v);

export function readWorld(db: Db, now: number): World {
  const m = meta(db);
  const rows = [
    ...db.exec<{ round: number; status: Status }>(Q_RECENT, roundAt(now)).toArray(),
    ...db.exec<{ round: number; status: Status }>(Q_PENDING, m.get('settled_below') ?? 0).toArray(),
  ].sort((a, b) => a.round - b.round);
  return { status: new Map(rows.map((r) => [r.round, r.status])), grantedHour: m.get('granted_hour')!, closedSeason: m.get('closed_season')! };
}

export function ensurePlayer(db: Db, uid: string, name: string, now: number): void {
  db.exec('INSERT INTO players(uid, name, money, created) VALUES (?, ?, ?, ?) ON CONFLICT(uid) DO UPDATE SET name = excluded.name',
    uid, name, START_MONEY, now);
}

export function placeBet(db: Db, uid: string, b: BetInput, now: number, odds: Odds | null): BetError | null {
  const p = db.exec<{ money: number }>('SELECT money FROM players WHERE uid = ?', uid).toArray()[0];
  if (!p) return 'login';
  const s = db.exec<{ stake: number | null; n: number }>(
    'SELECT sum(stake) AS stake, count(*) AS n FROM bets WHERE uid = ? AND round = ?', uid, b.round).toArray()[0];
  const err = checkBet(b, { now, odds, money: p.money, roundStake: s.stake ?? 0, roundCount: s.n });
  if (err) return err;
  db.exec('INSERT INTO bets(uid, round, kind, car, other, stake, odds, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    uid, b.round, b.kind, b.car, b.other, b.stake, betOdds(odds!, b.kind, b.car, b.other), now);
  db.exec('UPDATE players SET money = money - ? WHERE uid = ?', b.stake, uid);
  return null;
}

export const SETTLE_CHUNK = 150; // 한 알람에서 정산하는 베팅 수 (10ms 한도)

export function settleRound(db: Db, round: number, tl: Timeline): void {
  const r = db.exec<{ status: Status }>('SELECT status FROM rounds WHERE round = ?', round).toArray()[0];
  if (r?.status !== 'raced') return;
  // 베팅마다 문장을 하나씩 돌리면 1000개에 10ms 를 넘는다 → 결과를 JSON 하나로 묶어 문장 두 개로
  const paid: Record<number, number> = {};
  const gain: Record<string, number> = {};
  const rows = db.exec<BetRow>(
    'SELECT id, uid, kind, car, other, stake, odds FROM bets WHERE round = ? AND payout IS NULL ORDER BY id LIMIT ?', round, SETTLE_CHUNK + 1).toArray(); // 하나 더 읽어 남은 것이 있는지 본다
  for (const b of rows.slice(0, SETTLE_CHUNK)) {
    const p = payout(b, tl);
    paid[b.id] = p;
    gain[b.uid] = (gain[b.uid] ?? 0) + p;
  }
  db.exec('UPDATE bets SET payout = j.value FROM json_each(?) AS j WHERE bets.id = CAST(j.key AS INTEGER)', JSON.stringify(paid));
  db.exec('UPDATE players SET money = money + j.value FROM json_each(?) AS j WHERE players.uid = j.key', JSON.stringify(gain));
  if (rows.length > SETTLE_CHUNK) return; // 남은 베팅은 다음 알람이 (회차는 아직 'raced' 라 다시 정산할 일로 잡힌다)
  const pts = roundPoints(tl);
  const winTeam = pts.winner === null ? -1 : DRIVERS[pts.winner].team;
  const up = `INSERT INTO standings(season, kind, id, pts, wins) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(season, kind, id) DO UPDATE SET pts = pts + excluded.pts, wins = wins + excluded.wins`;
  const season = seasonOf(round);
  pts.driver.forEach((p, car) => {
    const w = car === pts.winner ? 1 : 0;
    if (p || w) db.exec(up, season, 'd', car, p, w);
  });
  pts.team.forEach((p, t) => {
    const w = t === winTeam ? 1 : 0;
    if (p || w) db.exec(up, season, 't', t, p, w);
  });
  db.exec("UPDATE rounds SET status = 'settled' WHERE round = ?", round);
}

export function grantTo(db: Db, hour: number): void {
  const from = meta(db).get('granted_hour')!;
  const n = grantCount(from, hour);
  if (n > 0) db.exec('UPDATE players SET money = money + ?', HOURLY * n);
  setMeta(db, 'granted_hour', Math.max(from, hour));
}

export function closeSeason(db: Db, season: number): void {
  if (meta(db).get('closed_season')! >= season) return;
  const ins = 'INSERT OR IGNORE INTO fame(season, kind, rank, who, value) VALUES (?, ?, ?, ?, ?)';
  db.exec<{ uid: string; money: number }>('SELECT uid, money FROM players ORDER BY money DESC, created ASC LIMIT 3')
    .toArray().forEach((p, i) => db.exec(ins, season, 'money', i + 1, p.uid, p.money));
  for (const kind of ['d', 't'] as const) {
    const c = db.exec<Standing>('SELECT id, pts, wins FROM standings WHERE season = ? AND kind = ? ORDER BY pts DESC, wins DESC, id ASC LIMIT 1',
      season, kind).toArray()[0];
    if (c) db.exec(ins, season, kind === 'd' ? 'driver' : 'team', 1, String(c.id), c.pts);
  }
  db.exec('UPDATE players SET money = ?', START_MONEY);
  setMeta(db, 'closed_season', season);
}

export function meView(db: Db, uid: string, fromRound: number): Me | null {
  const p = db.exec<{ name: string; money: number }>('SELECT name, money FROM players WHERE uid = ?', uid).toArray()[0];
  if (!p) return null;
  const bets = db.exec<BetRow>('SELECT * FROM bets WHERE uid = ? AND round >= ? ORDER BY id', uid, fromRound).toArray();
  return { name: p.name, money: p.money, bets: bets.map(view) };
}

export function seasonInfo(db: Db, season: number): SeasonInfo {
  const trophies = new Map<string, number[]>();
  for (const f of db.exec<{ who: string; rank: number; n: number }>(
    "SELECT who, rank, count(*) AS n FROM fame WHERE kind = 'money' GROUP BY who, rank").toArray()) {
    const t = trophies.get(f.who) ?? [0, 0, 0];
    t[f.rank - 1] = f.n;
    trophies.set(f.who, t);
  }
  const players = db.exec<{ uid: string; name: string; money: number }>(
    'SELECT uid, name, money FROM players ORDER BY money DESC, created ASC LIMIT 50').toArray()
    .map((p) => ({ name: p.name, money: p.money, trophies: trophies.get(p.uid) ?? [0, 0, 0] }));
  const table = (kind: string) => db.exec<Standing>(
    'SELECT id, pts, wins FROM standings WHERE season = ? AND kind = ? ORDER BY pts DESC, wins DESC, id ASC', season, kind).toArray();
  return { season, players, drivers: table('d'), teams: table('t') };
}

export function fameList(db: Db): FameRow[] {
  return db.exec<FameRow>(
    `SELECT f.season AS season, f.kind AS kind, f.rank AS rank, coalesce(p.name, f.who) AS who, f.value AS value
     FROM fame f LEFT JOIN players p ON f.kind = 'money' AND p.uid = f.who
     ORDER BY f.season DESC, f.kind, f.rank`).toArray();
}

export function history(db: Db, uid: string): BetView[] {
  return db.exec<BetRow>('SELECT * FROM bets WHERE uid = ? AND payout IS NOT NULL ORDER BY id DESC LIMIT 30', uid).toArray().map(view);
}
