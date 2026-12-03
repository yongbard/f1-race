// 장부: 실제 SQLite(node:sqlite) 로 돈이 맞게 움직이는지 본다.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
import { migrate, type Db } from './schema';
import { toDb } from './testdb';
import * as L from './ledger';
import { roundStart } from '../sim/schedule';
import { DRIVERS } from '../sim/grid';
import type { Timeline } from '../sim/race';
import type { BetInput } from '../shared/economy';

const odds = { win: Array(22).fill(3), top3: Array(22).fill(1.5), h2h: Array(484).fill(1.8) };
const NOW = roundStart(600) + 1000;
const rest = (front: number[]) => [...front, ...Array.from({ length: 22 }, (_, i) => i).filter((i) => !front.includes(i))];
const tl = { finish: rest([4, 7, 2]), retires: [{ car: 20 }, { car: 21 }] } as unknown as Timeline;
const bet = (o: Partial<BetInput> = {}): BetInput => ({ round: 601, kind: 'win', car: 4, other: null, stake: 100, ...o });

let raw: InstanceType<typeof DatabaseSync>;
let db: Db;
beforeEach(() => {
  raw = new DatabaseSync(':memory:');
  db = toDb(raw);
  migrate(db, roundStart(600));
  raw.exec("INSERT INTO rounds(round, status, pub, secret, pub_seed) VALUES (600, 'raced', '{}', '{}', 0), (601, 'ready', '{}', '{}', 0)");
  L.ensurePlayer(db, 'u1', 'abcd1', NOW);
});
const money = (uid: string) => L.meView(db, uid, 0)!.money;
const one = (q: string) => ({ ...raw.prepare(q).get() });
const raced = () => raw.exec("UPDATE rounds SET status = 'raced' WHERE round = 601");

test('처음 온 사람은 1000', () => {
  L.ensurePlayer(db, 'u1', 'abcd1', NOW + 5);
  expect(L.meView(db, 'u1', 600)).toEqual({ name: 'abcd1', money: 1000, bets: [] });
  expect(one('SELECT count(*) AS n FROM players')).toEqual({ n: 1 });
  L.ensurePlayer(db, 'u1', 'zzzz1', NOW);
  expect(L.meView(db, 'u1', 600)!.name).toBe('zzzz1');
  expect(L.meView(db, 'nobody', 600)).toBeNull();
});

test('출발 뒤 베팅은 거절되고 돈은 그대로', () => {
  expect(L.placeBet(db, 'u1', bet(), roundStart(601), odds)).toBe('closed');
  expect(money('u1')).toBe(1000);
  expect(one('SELECT count(*) AS n FROM bets')).toEqual({ n: 0 });
});

test('없는 사람의 베팅은 login', () => {
  expect(L.placeBet(db, 'ghost', bet(), NOW, odds)).toBe('login');
});

test('연달아 걸어도 돈과 한도를 넘지 않는다', () => {
  expect(L.placeBet(db, 'u1', bet({ stake: 300 }), NOW, odds)).toBeNull();
  expect(L.placeBet(db, 'u1', bet({ stake: 300 }), NOW, odds)).toBe('limit');
  expect(L.placeBet(db, 'u1', bet({ stake: 200 }), NOW, odds)).toBeNull();
  expect(money('u1')).toBe(500);
  L.ensurePlayer(db, 'u2', 'efgh2', NOW);
  raw.exec("UPDATE players SET money = 50 WHERE uid = 'u2'");
  expect(L.placeBet(db, 'u2', bet({ stake: 50 }), NOW, odds)).toBeNull();
  expect(L.placeBet(db, 'u2', bet({ stake: 10 }), NOW, odds)).toBe('money');
  expect(money('u2')).toBe(0);
  expect(L.meView(db, 'u1', 601)!.bets.map((b) => [b.stake, b.odds, b.payout])).toEqual([[300, 3, null], [200, 3, null]]);
});

test('정산: 맞힌 것만 돈이 들어오고 점수가 쌓인다', () => {
  L.placeBet(db, 'u1', bet({ car: 4 }), NOW, odds); // 우승 맞힘 → 300
  L.placeBet(db, 'u1', bet({ car: 7 }), NOW, odds); // 틀림
  L.placeBet(db, 'u1', bet({ kind: 'h2h', car: 21, other: 20 }), NOW, odds); // 둘 다 리타이어 → 100
  raced();
  L.settleRound(db, 601, tl);
  expect(money('u1')).toBe(700 + 400);
  expect(L.meView(db, 'u1', 601)!.bets.map((b) => b.payout)).toEqual([300, 0, 100]);
  expect(one('SELECT status FROM rounds WHERE round = 601')).toEqual({ status: 'settled' });
  const info = L.seasonInfo(db, 0);
  expect(info.drivers[0]).toEqual({ id: 4, pts: 25, wins: 1 });
  expect(info.teams.reduce((a, t) => a + t.pts, 0)).toBe(101);
  expect(info.teams.find((t) => t.id === DRIVERS[4].team)!.wins).toBe(1);
});

test('같은 회차를 두 번 정산해도 한 번만', () => {
  L.placeBet(db, 'u1', bet(), NOW, odds);
  raced();
  L.settleRound(db, 601, tl);
  L.settleRound(db, 601, tl);
  expect(money('u1')).toBe(1200);
  expect(L.seasonInfo(db, 0).drivers[0]).toEqual({ id: 4, pts: 25, wins: 1 });
});

test('매시간 지급', () => {
  raw.exec("UPDATE meta SET v = 99 WHERE k = 'granted_hour'");
  L.grantTo(db, 102);
  expect(money('u1')).toBe(1300);
  L.grantTo(db, 102);
  expect(money('u1')).toBe(1300);
  expect(L.readWorld(db, NOW).grantedHour).toBe(102);
});

function seasonSetup() {
  for (const [uid, m, c] of [['a', 5000, 1], ['b', 3000, 2], ['c', 3000, 3], ['d', 100, 4]] as const) {
    L.ensurePlayer(db, uid, 'name' + uid, c);
    raw.prepare('UPDATE players SET money = ? WHERE uid = ?').run(m, uid);
  }
  raw.exec("INSERT INTO standings VALUES (0, 'd', 5, 50, 2), (0, 'd', 6, 50, 1), (0, 't', 3, 80, 3), (0, 't', 1, 20, 0)");
}

test('시즌 마감: 1 ~ 3위와 챔피언이 전당에, 돈은 1000', () => {
  seasonSetup();
  L.closeSeason(db, 0);
  expect(L.fameList(db)).toEqual([
    { season: 0, kind: 'driver', rank: 1, who: '5', value: 50 },
    { season: 0, kind: 'money', rank: 1, who: 'namea', value: 5000 },
    { season: 0, kind: 'money', rank: 2, who: 'nameb', value: 3000 },
    { season: 0, kind: 'money', rank: 3, who: 'namec', value: 3000 },
    { season: 0, kind: 'team', rank: 1, who: '3', value: 80 },
  ]);
  expect(money('a')).toBe(1000);
  expect(money('d')).toBe(1000);
  expect(L.readWorld(db, NOW).closedSeason).toBe(0);
});

test('시즌 마감은 두 번 해도 한 번', () => {
  seasonSetup();
  L.closeSeason(db, 0);
  raw.exec("UPDATE players SET money = 7000 WHERE uid = 'a'");
  L.closeSeason(db, 0);
  expect(money('a')).toBe(7000);
  expect(L.fameList(db)).toHaveLength(5);
});

test('meView 는 fromRound 이후 베팅만', () => {
  raw.exec("INSERT INTO bets(uid, round, kind, car, other, stake, odds, payout, at) VALUES ('u1', 599, 'win', 1, NULL, 10, 2, 0, 0)");
  L.placeBet(db, 'u1', bet(), NOW, odds);
  expect(L.meView(db, 'u1', 600)!.bets.map((b) => b.round)).toEqual([601]);
});

test('seasonInfo: 돈 순, 트로피는 지난 시즌 전당에서 센다', () => {
  seasonSetup();
  L.closeSeason(db, 0);
  raw.exec("UPDATE players SET money = 2000 WHERE uid = 'c'");
  const info = L.seasonInfo(db, 1);
  expect(info.season).toBe(1);
  expect(info.players[0]).toEqual({ name: 'namec', money: 2000, trophies: [0, 0, 1] });
  expect(info.players.find((p) => p.name === 'namea')!.trophies).toEqual([1, 0, 0]);
  expect(info.drivers).toEqual([]);
});

test('history 는 정산된 것만, 최근 것부터', () => {
  L.placeBet(db, 'u1', bet({ car: 4 }), NOW, odds);
  L.placeBet(db, 'u1', bet({ car: 7 }), NOW, odds);
  expect(L.history(db, 'u1')).toEqual([]);
  raced();
  L.settleRound(db, 601, tl);
  expect(L.history(db, 'u1').map((b) => b.car)).toEqual([7, 4]);
});

test('readWorld 는 정산 안 된 회차와 meta 를 읽는다', () => {
  const w = L.readWorld(db, roundStart(601) + 1000);
  expect([...w.status]).toEqual([[600, 'raced'], [601, 'ready']]);
});

test('베팅이 많으면 여러 번에 나눠 정산한다', () => {
  for (let u = 0; u < 20; u++) {
    L.ensurePlayer(db, 'p' + u, 'name' + u, NOW);
    for (let k = 0; k < 15; k++) L.placeBet(db, 'p' + u, bet({ stake: 10, car: 4 }), NOW, odds); // 300개 = 두 몫, 모두 맞힘
  }
  raced();
  L.settleRound(db, 601, tl);
  expect(one("SELECT status FROM rounds WHERE round = 601")).toEqual({ status: 'raced' }); // 아직 남음
  expect(one('SELECT count(*) AS n FROM bets WHERE payout IS NULL')).toEqual({ n: 300 - L.SETTLE_CHUNK });
  L.settleRound(db, 601, tl); // 남은 150개가 마지막 몫
  expect(one("SELECT status FROM rounds WHERE round = 601")).toEqual({ status: 'settled' });
  expect(money('p0')).toBe(1000 - 150 + 15 * 30);
  expect(L.seasonInfo(db, 0).drivers[0]).toEqual({ id: 4, pts: 25, wins: 1 }); // 점수는 한 번만
});
