// 장부: 돈이 움직이는 SQL 은 모두 여기. 모두 동기 함수라 패독은 transactionSync 안에서 부른다.
import { roundAt, roundStart } from '../sim/schedule';
import { DRIVERS, TEAMS } from '../sim/grid';
import type { Odds } from '../sim/odds';
import type { Timeline } from '../sim/race';
import type { RoundSecret } from '../sim/round';
import {
  START_MONEY, HOURLY, betOdds, checkBet, grantCount, hourAt, isOpener, payout, roundPoints, seasonOf, seasonStartMs,
  type BetError, type BetInput, type BetKind,
} from '../shared/economy';
import {
  INTEL_WHATS, MIN_SPONSOR, ROUNDS_PER_HOUR, SPONSOR_LIMIT, SPONSOR_ODDS, boostOf, hourOfRound, hourWinners, intelPrice, itemPrice, sponsorTarget, titleText,
  type IntelWhat,
} from '../shared/spend';
import type { BetView, FameRow, IntelData, Look, Me, SeasonInfo, SpendError, SponsorInfo, Standing } from '../shared/protocol';
import { Q_META, Q_PENDING, Q_RECENT, type Db } from './schema';
import type { Status, World } from './cycle';

type BetRow = { id: number; uid: string; round: number; kind: BetKind; car: number; other: number | null; stake: number; odds: number; payout: number | null };

const view = (b: BetRow): BetView => ({
  id: b.id, round: b.round, kind: b.kind, car: b.car, other: b.other, stake: b.stake, odds: b.odds, payout: b.payout,
});
const meta = (db: Db) => new Map(db.exec<{ k: string; v: number }>(Q_META).toArray().map((r) => [r.k, r.v]));
const setMeta = (db: Db, k: string, v: number) => db.exec('INSERT OR REPLACE INTO meta(k, v) VALUES (?, ?)', k, v);
type LookRow = { title: string | null; color: number | null; flag: number | null };
const look = (r: LookRow): Look => ({ title: r.title ?? null, color: r.color ?? null, flag: r.flag ?? null });
/** 돈과 정지 여부. 없는 사람은 undefined */
const playerOf = (db: Db, uid: string) => db.exec<{ money: number; banned: number }>('SELECT money, banned FROM players WHERE uid = ?', uid).toArray()[0];

export function readWorld(db: Db, now: number): World {
  const m = meta(db);
  const rows = [
    ...db.exec<{ round: number; status: Status }>(Q_RECENT, roundAt(now)).toArray(),
    ...db.exec<{ round: number; status: Status }>(Q_PENDING, m.get('settled_below') ?? 0).toArray(),
  ].sort((a, b) => a.round - b.round);
  return { status: new Map(rows.map((r) => [r.round, r.status])), grantedHour: m.get('granted_hour')!, closedSeason: m.get('closed_season')!, paidHour: m.get('paid_hour')! };
}

export function ensurePlayer(db: Db, uid: string, name: string, now: number): void {
  // 관리자가 바꾼 이름(admin_name)은 로그인 아이디로 되돌리지 않는다
  db.exec(`INSERT INTO players(uid, name, money, created) VALUES (?, ?, ?, ?)
    ON CONFLICT(uid) DO UPDATE SET name = coalesce(admin_name, excluded.name)`,
    uid, name, START_MONEY, now);
}

export function placeBet(db: Db, uid: string, b: BetInput, now: number, odds: Odds | null): BetError | null {
  const p = db.exec<{ money: number; banned: number }>('SELECT money, banned FROM players WHERE uid = ?', uid).toArray()[0];
  if (!p) return 'login';
  if (p.banned) return 'banned';
  const s = db.exec<{ stake: number | null; n: number }>(
    'SELECT sum(stake) AS stake, count(*) AS n FROM bets WHERE uid = ? AND round = ?', uid, b.round).toArray()[0];
  const err = checkBet(b, { now, odds, money: p.money, roundStake: s.stake ?? 0, roundCount: s.n });
  if (err) return err;
  db.exec('INSERT INTO bets(uid, round, kind, car, other, stake, odds, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    uid, b.round, b.kind, b.car, b.other, b.stake, betOdds(odds!, b.kind, b.car, b.other), now);
  db.exec('UPDATE players SET money = money - ? WHERE uid = ?', b.stake, uid);
  return null;
}

/** 출발 전 베팅 취소: 줄을 지우고 건 돈을 돌려준다 */
export function cancelBet(db: Db, uid: string, betId: number, now: number): BetError | null {
  const p = db.exec<{ banned: number }>('SELECT banned FROM players WHERE uid = ?', uid).toArray()[0];
  if (!p) return 'login';
  if (p.banned) return 'banned';
  const b = db.exec<{ round: number; stake: number }>('SELECT round, stake FROM bets WHERE id = ? AND uid = ? AND payout IS NULL', betId, uid).toArray()[0];
  if (!b) return 'bad';
  if (now >= roundStart(b.round)) return 'closed';
  db.exec('DELETE FROM bets WHERE id = ?', betId);
  db.exec('UPDATE players SET money = money + ? WHERE uid = ?', b.stake, uid);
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
  const upHour = `INSERT INTO hour_pts(hour, team, pts, wins) VALUES (?, ?, ?, ?)
    ON CONFLICT(hour, team) DO UPDATE SET pts = pts + excluded.pts, wins = wins + excluded.wins`;
  pts.team.forEach((p, t) => {
    const w = t === winTeam ? 1 : 0;
    if (p || w) db.exec(up, season, 't', t, p, w);
    if (p || w) db.exec(upHour, hourOfRound(round), t, p, w);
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
  const ach = 'INSERT OR IGNORE INTO achievements(uid, key, season) VALUES (?, ?, ?)';
  // 1) 오늘의 큰손: 그날 낸 후원 합 1위 (같으면 먼저 낸 사람)
  const top = db.exec<{ uid: string; total: number }>(
    'SELECT uid, sum(amount) AS total, min(at) AS first FROM sponsors WHERE at >= ? AND at < ? GROUP BY uid ORDER BY total DESC, first ASC LIMIT 1',
    seasonStartMs(season), seasonStartMs(season + 1)).toArray()[0];
  if (top && top.total >= MIN_SPONSOR) db.exec(ach, top.uid, 'patron', season);
  // 2) 돈 1 ~ 3위
  const ins = 'INSERT OR IGNORE INTO fame(season, kind, rank, who, value) VALUES (?, ?, ?, ?, ?)';
  db.exec<{ uid: string; money: number }>('SELECT uid, money FROM players ORDER BY money DESC, created ASC LIMIT 3')
    .toArray().forEach((p, i) => {
      db.exec(ins, season, 'money', i + 1, p.uid, p.money);
      db.exec(ach, p.uid, `rank${i + 1}`, season);
    });
  for (const kind of ['d', 't'] as const) {
    const c = db.exec<Standing>('SELECT id, pts, wins FROM standings WHERE season = ? AND kind = ? ORDER BY pts DESC, wins DESC, id ASC LIMIT 1',
      season, kind).toArray()[0];
    if (c) db.exec(ins, season, kind === 'd' ? 'driver' : 'team', 1, String(c.id), c.pts);
  }
  db.exec('UPDATE players SET money = ?', START_MONEY);
  setMeta(db, 'closed_season', season);
}

export function meView(db: Db, uid: string, fromRound: number): Me | null {
  const p = db.exec<{ name: string; money: number } & LookRow>('SELECT name, money, title, color, flag FROM players WHERE uid = ?', uid).toArray()[0];
  if (!p) return null;
  const bets = db.exec<BetRow>('SELECT * FROM bets WHERE uid = ? AND round >= ? ORDER BY id', uid, fromRound).toArray();
  return {
    name: p.name, money: p.money, bets: bets.map(view), look: look(p),
    owned: db.exec<{ item: string }>('SELECT item FROM owned WHERE uid = ? ORDER BY item', uid).toArray().map((r) => r.item),
    titles: db.exec<{ key: string }>('SELECT DISTINCT key FROM achievements WHERE uid = ?', uid).toArray().map((r) => r.key),
    intel: db.exec<{ round: number; what: IntelWhat }>('SELECT round, what FROM intel WHERE uid = ? AND round >= ? ORDER BY round, what',
      uid, fromRound).toArray().map((r) => ({ round: r.round, what: r.what })),
  };
}

export function sponsor(db: Db, uid: string, team: number, amount: number, now: number): SpendError | null {
  const p = db.exec<{ money: number; banned: number }>('SELECT money, banned FROM players WHERE uid = ?', uid).toArray()[0];
  if (!p) return 'login';
  if (p.banned) return 'banned';
  if (!Number.isInteger(team) || team < 0 || team >= TEAMS.length || !Number.isInteger(amount)) return 'bad';
  if (amount < MIN_SPONSOR) return 'small';
  if (SPONSOR_ODDS[team] === 0) return 'longshot'; // 가능성 낮음 (1시간 1위 배수가 30배 넘음)
  if (amount > p.money) return 'money';
  const hour = sponsorTarget(now);
  if (hour === null) return 'closed';
  // 자정 직후 하루 마감 알람 전에는 어제 돈이 남아 있다: 곧 1000 으로 초기화될 돈으로 공짜 후원을 하지 않게
  if (meta(db).get('closed_season')! < seasonOf(roundAt(now)) - 1) return 'closed';
  const used = db.exec<{ s: number | null }>('SELECT sum(amount) AS s FROM sponsors WHERE uid = ? AND hour = ?', uid, hour).toArray()[0].s ?? 0;
  if (used + amount > SPONSOR_LIMIT) return 'limit';
  db.exec('INSERT INTO sponsors(hour, uid, team, amount, odds, at) VALUES (?, ?, ?, ?, ?, ?)', hour, uid, team, amount, SPONSOR_ODDS[team], now);
  db.exec('UPDATE players SET money = money - ? WHERE uid = ?', amount, uid);
  return null;
}

/** 그 시간 팀별 후원 효과 (회차 준비 때 부른다) */
export function teamBoost(db: Db, hour: number): number[] {
  const out = new Array(TEAMS.length).fill(0);
  for (const r of db.exec<{ team: number; total: number }>(
    'SELECT team, sum(amount) AS total FROM sponsors WHERE hour = ? GROUP BY team', hour).toArray()) out[r.team] = boostOf(r.total);
  return out;
}

const hourTable = (db: Db, hour: number) => {
  const pts = new Array(TEAMS.length).fill(0), wins = new Array(TEAMS.length).fill(0);
  for (const r of db.exec<{ team: number; pts: number; wins: number }>('SELECT team, pts, wins FROM hour_pts WHERE hour = ?', hour).toArray()) {
    pts[r.team] = r.pts;
    wins[r.team] = r.wins;
  }
  return { pts, wins };
};

/** 1시간 후원 정산: 그 시간 1위 팀 후원자에게 낸 돈 × 배수. 경기가 없던 시간(서버가 멈춤)은 원금을 돌려준다 */
export function payHour(db: Db, hour: number): void {
  if (meta(db).get('paid_hour')! >= hour) return;
  const { pts, wins } = hourTable(db, hour);
  const top = hourWinners(pts, wins);
  const paid: Record<number, number> = {};
  const gain: Record<string, number> = {};
  for (const r of db.exec<{ id: number; uid: string; team: number; amount: number; odds: number }>(
    'SELECT id, uid, team, amount, odds FROM sponsors WHERE hour = ?', hour).toArray()) {
    const p = !top.length ? r.amount : top.includes(r.team) ? Math.floor((r.amount * Math.round(r.odds * 100)) / 100) : 0;
    paid[r.id] = p;
    gain[r.uid] = (gain[r.uid] ?? 0) + p;
  }
  db.exec('UPDATE sponsors SET payout = j.value FROM json_each(?) AS j WHERE sponsors.id = CAST(j.key AS INTEGER)', JSON.stringify(paid));
  db.exec('UPDATE players SET money = money + j.value FROM json_each(?) AS j WHERE players.uid = j.key', JSON.stringify(gain));
  setMeta(db, 'paid_hour', hour);
}

function intelData(what: IntelWhat, s: RoundSecret): IntelData {
  if (what === 'weather') return { what, chance: Math.round(s.changeChance * 100) / 100 };
  if (what === 'tyres') return { what, plan: s.plan };
  return { what, condition: s.condition.map((x) => Math.round(x * 100) / 100) };
}

/** 다음 회차 정보 사기. 이미 샀으면 돈을 빼지 않고 다시 준다 */
export function buyIntel(db: Db, uid: string, round: number, what: IntelWhat, now: number, secret: RoundSecret | null):
  { err: SpendError } | { data: IntelData } {
  const p = playerOf(db, uid);
  if (!p) return { err: 'login' };
  if (p.banned) return { err: 'banned' };
  const money = p.money;
  if (!INTEL_WHATS.includes(what)) return { err: 'bad' };
  if (isOpener(round)) return { err: 'opener' };
  if (round !== roundAt(now) + 1 || now >= roundStart(round) || !secret) return { err: 'closed' };
  const have = db.exec('SELECT 1 FROM intel WHERE uid = ? AND round = ? AND what = ?', uid, round, what).toArray().length > 0;
  if (!have) {
    const price = intelPrice(what, round);
    if (price > money) return { err: 'money' };
    db.exec('INSERT INTO intel(uid, round, what) VALUES (?, ?, ?)', uid, round, what);
    db.exec('UPDATE players SET money = money - ? WHERE uid = ?', price, uid);
  }
  return { data: intelData(what, secret) };
}

export function buyItem(db: Db, uid: string, item: string): SpendError | null {
  const p = playerOf(db, uid);
  if (!p) return 'login';
  if (p.banned) return 'banned';
  const money = p.money;
  const price = itemPrice(item);
  if (price === null) return 'bad';
  if (db.exec('SELECT 1 FROM owned WHERE uid = ? AND item = ?', uid, item).toArray().length) return 'owned';
  if (price > money) return 'money';
  db.exec('INSERT INTO owned(uid, item) VALUES (?, ?)', uid, item);
  db.exec('UPDATE players SET money = money - ? WHERE uid = ?', price, uid);
  return null;
}

/** 이름 꾸미기: 칭호는 얻은 업적, 색·깃발은 산 것만. 하나라도 아니면 아무것도 바꾸지 않는다 */
export function wear(db: Db, uid: string, l: Look): SpendError | null {
  const p = playerOf(db, uid);
  if (!p) return 'login';
  if (p.banned) return 'banned';
  const owns = (item: string) => db.exec('SELECT 1 FROM owned WHERE uid = ? AND item = ?', uid, item).toArray().length > 0;
  if (l.title !== null && (titleText(l.title) === null ||
    !db.exec('SELECT 1 FROM achievements WHERE uid = ? AND key = ?', uid, l.title).toArray().length)) return 'bad';
  if (l.color !== null && !owns(`color:${l.color}`)) return 'bad';
  if (l.flag !== null && !owns(`flag:${l.flag}`)) return 'bad';
  db.exec('UPDATE players SET title = ?, color = ?, flag = ? WHERE uid = ?', l.title, l.color, l.flag, uid);
  return null;
}

export function sponsorInfo(db: Db, uid: string | null, now: number): SponsorInfo {
  const target = sponsorTarget(now);
  const cur = hourAt(now);
  const hour = target ?? cur;
  const rows = db.exec<{ uid: string; team: number; amount: number; name: string } & LookRow>(
    `SELECT s.uid AS uid, s.team AS team, sum(s.amount) AS amount, min(s.at) AS first, p.name AS name, p.title AS title, p.color AS color, p.flag AS flag
     FROM sponsors s JOIN players p ON p.uid = s.uid WHERE s.hour = ? GROUP BY s.uid, s.team ORDER BY s.team, amount DESC, first ASC`, hour).toArray();
  const teams = TEAMS.map((_, team) => {
    const of = rows.filter((r) => r.team === team);
    const total = of.reduce((a, r) => a + r.amount, 0);
    return { team, total, boost: boostOf(total), odds: SPONSOR_ODDS[team], top: of.slice(0, 3).map((r) => ({ name: r.name, look: look(r), amount: r.amount })) };
  });
  const mine = uid
    ? db.exec<{ hour: number; team: number; amount: number; odds: number; payout: number | null }>(
      // 오늘 시간들의 후원 (어제 23시에 낸 오늘 00시 후원 포함). (uid, hour) 색인 범위만 읽는다
      'SELECT hour, team, amount, odds, payout FROM sponsors WHERE uid = ? AND hour >= ? ORDER BY id', uid, hourAt(seasonStartMs(seasonOf(roundAt(now))))).toArray()
    : [];
  const prev = hourTable(db, cur - 1);
  const winners = hourWinners(prev.pts, prev.wins);
  return {
    open: target !== null, hour, deadline: target === null ? null : roundStart((cur + 1) * ROUNDS_PER_HOUR - 1), teams, mine,
    last: winners.length ? { hour: cur - 1, winners, wins: prev.wins } : null,
  };
}

export function seasonInfo(db: Db, season: number): SeasonInfo {
  const trophies = new Map<string, number[]>();
  for (const f of db.exec<{ who: string; rank: number; n: number }>(
    "SELECT who, rank, count(*) AS n FROM fame WHERE kind = 'money' GROUP BY who, rank").toArray()) {
    const t = trophies.get(f.who) ?? [0, 0, 0];
    t[f.rank - 1] = f.n;
    trophies.set(f.who, t);
  }
  const players = db.exec<{ uid: string; name: string; money: number } & LookRow>(
    'SELECT uid, name, money, title, color, flag FROM players ORDER BY money DESC, created ASC LIMIT 50').toArray()
    .map((p) => ({ name: p.name, look: look(p), money: p.money, trophies: trophies.get(p.uid) ?? [0, 0, 0] }));
  const table = (kind: string) => db.exec<Standing>(
    'SELECT id, pts, wins FROM standings WHERE season = ? AND kind = ? ORDER BY pts DESC, wins DESC, id ASC', season, kind).toArray();
  return { season, players, drivers: table('d'), teams: table('t') };
}

export function fameList(db: Db): FameRow[] {
  return db.exec<Omit<FameRow, 'look'> & LookRow>(
    `SELECT f.season AS season, f.kind AS kind, f.rank AS rank, coalesce(p.name, f.who) AS who, f.value AS value,
       p.title AS title, p.color AS color, p.flag AS flag
     FROM fame f LEFT JOIN players p ON f.kind = 'money' AND p.uid = f.who
     ORDER BY f.season DESC, f.kind, f.rank`).toArray()
    .map(({ title, color, flag, ...f }) => ({ ...f, look: f.kind === 'money' ? look({ title, color, flag }) : null }));
}

export function history(db: Db, uid: string): BetView[] {
  return db.exec<BetRow>('SELECT * FROM bets WHERE uid = ? AND payout IS NOT NULL ORDER BY id DESC LIMIT 30', uid).toArray().map(view);
}
