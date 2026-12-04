// 장부: 실제 SQLite(node:sqlite) 로 돈이 맞게 움직이는지 본다.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
import { migrate, type Db } from './schema';
import { toDb } from './testdb';
import * as L from './ledger';
import { roundStart } from '../sim/schedule';
import { DRIVERS } from '../sim/grid';
import type { Timeline } from '../sim/race';
import type { BetInput } from '../shared/economy';
import type { RoundSecret } from '../sim/round';
import { boostOf, hourOfRound, intelPrice, COLOR_PRICE, SPONSOR_ODDS } from '../shared/spend';

const odds = { win: Array(22).fill(3), top3: Array(22).fill(1.5) };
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
const NOLOOK = { title: null, color: null, flag: null };
const money = (uid: string) => L.meView(db, uid, 0)!.money;
const one = (q: string) => ({ ...raw.prepare(q).get() });
const raced = () => raw.exec("UPDATE rounds SET status = 'raced' WHERE round = 601");

test('처음 온 사람은 1000', () => {
  L.ensurePlayer(db, 'u1', 'abcd1', NOW + 5);
  expect(L.meView(db, 'u1', 600)).toEqual({ name: 'abcd1', money: 1000, bets: [], look: NOLOOK, owned: [], titles: [], intel: [] });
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
  expect(L.placeBet(db, 'u1', bet({ stake: 200 }), NOW, odds)).toBeNull();
  expect(L.placeBet(db, 'u1', bet({ stake: 200 }), NOW, odds)).toBe('limit'); // 한도 300
  expect(L.placeBet(db, 'u1', bet({ stake: 100 }), NOW, odds)).toBeNull();
  expect(money('u1')).toBe(700);
  L.ensurePlayer(db, 'u2', 'efgh2', NOW);
  raw.exec("UPDATE players SET money = 50 WHERE uid = 'u2'");
  expect(L.placeBet(db, 'u2', bet({ stake: 50 }), NOW, odds)).toBeNull();
  expect(L.placeBet(db, 'u2', bet({ stake: 10 }), NOW, odds)).toBe('money');
  expect(money('u2')).toBe(0);
  expect(L.meView(db, 'u1', 601)!.bets.map((b) => [b.stake, b.odds, b.payout])).toEqual([[200, 3, null], [100, 3, null]]);
});

// ---- 4단계: 베팅 취소 ----
const betId = () => (raw.prepare('SELECT max(id) AS id FROM bets').get() as { id: number }).id;
test('출발 전 취소: 돈이 돌아오고 줄이 없어지고 한도를 다시 쓴다', () => {
  L.placeBet(db, 'u1', bet({ stake: 300 }), NOW, odds);
  expect(L.placeBet(db, 'u1', bet({ stake: 10 }), NOW, odds)).toBe('limit');
  expect(L.cancelBet(db, 'u1', betId(), NOW)).toBeNull();
  expect(money('u1')).toBe(1000);
  expect(one('SELECT count(*) AS n FROM bets')).toEqual({ n: 0 });
  expect(L.placeBet(db, 'u1', bet({ stake: 300 }), NOW, odds)).toBeNull();
});
test('출발한 뒤에는 취소 안 됨, 남의 베팅·없는 베팅은 bad, 정지면 banned', () => {
  L.placeBet(db, 'u1', bet(), NOW, odds);
  const id = betId();
  expect(L.cancelBet(db, 'u1', id, roundStart(601))).toBe('closed');
  L.ensurePlayer(db, 'u2', 'efgh2', NOW);
  expect(L.cancelBet(db, 'u2', id, NOW)).toBe('bad');
  expect(L.cancelBet(db, 'u1', id + 99, NOW)).toBe('bad');
  expect(L.cancelBet(db, 'ghost', id, NOW)).toBe('login');
  raw.exec("UPDATE players SET banned = 1 WHERE uid = 'u1'");
  expect(L.cancelBet(db, 'u1', id, NOW)).toBe('banned');
  expect(money('u1')).toBe(900);
});

test('정산: 맞힌 것만 돈이 들어오고 점수가 쌓인다', () => {
  L.placeBet(db, 'u1', bet({ car: 4 }), NOW, odds); // 우승 맞힘 → 300
  L.placeBet(db, 'u1', bet({ car: 7 }), NOW, odds); // 틀림
  L.placeBet(db, 'u1', bet({ kind: 'top3', car: 2 }), NOW, odds); // 3위 → 150
  raced();
  L.settleRound(db, 601, tl);
  expect(money('u1')).toBe(700 + 450);
  expect(L.meView(db, 'u1', 601)!.bets.map((b) => b.payout)).toEqual([300, 0, 150]);
  expect(one('SELECT status FROM rounds WHERE round = 601')).toEqual({ status: 'settled' });
  const info = L.seasonInfo(db, 1); // 회차 601 은 시즌 1 (하루 360회차)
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
  expect(L.seasonInfo(db, 1).drivers[0]).toEqual({ id: 4, pts: 25, wins: 1 });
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
  raw.exec("INSERT INTO standings VALUES (1, 'd', 5, 50, 2), (1, 'd', 6, 50, 1), (1, 't', 3, 80, 3), (1, 't', 1, 20, 0)"); // 회차 600 = 시즌 1
}

test('시즌 마감: 1 ~ 3위와 챔피언이 전당에, 돈은 1000', () => {
  seasonSetup();
  L.closeSeason(db, 1);
  expect(L.fameList(db)).toEqual([
    { season: 1, kind: 'driver', rank: 1, who: '5', value: 50, look: null },
    { season: 1, kind: 'money', rank: 1, who: 'namea', value: 5000, look: NOLOOK },
    { season: 1, kind: 'money', rank: 2, who: 'nameb', value: 3000, look: NOLOOK },
    { season: 1, kind: 'money', rank: 3, who: 'namec', value: 3000, look: NOLOOK },
    { season: 1, kind: 'team', rank: 1, who: '3', value: 80, look: null },
  ]);
  expect(money('a')).toBe(1000);
  expect(money('d')).toBe(1000);
  expect(L.readWorld(db, NOW).closedSeason).toBe(1);
});

test('시즌 마감은 두 번 해도 한 번', () => {
  seasonSetup();
  L.closeSeason(db, 1);
  raw.exec("UPDATE players SET money = 7000 WHERE uid = 'a'");
  L.closeSeason(db, 1);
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
  L.closeSeason(db, 1);
  raw.exec("UPDATE players SET money = 2000 WHERE uid = 'c'");
  const info = L.seasonInfo(db, 2);
  expect(info.season).toBe(2);
  expect(info.players[0]).toEqual({ name: 'namec', look: NOLOOK, money: 2000, trophies: [0, 0, 1] });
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
  expect(L.seasonInfo(db, 1).drivers[0]).toEqual({ id: 4, pts: 25, wins: 1 }); // 점수는 한 번만
});

// ---- 3단계: 후원, 정보, 꾸미기 ----
const secret: RoundSecret = {
  condition: Array.from({ length: 22 }, (_, i) => (i - 10) / 30),
  changeChance: 0.1234,
  plan: Array.from({ length: 11 }, () => ({ start: 'S' as const, pitLap: 6 })),
};
const count = (t: string) => (one('SELECT count(*) AS n FROM ' + t) as { n: number }).n;



test('출발한 회차나 다른 회차의 정보는 팔지 않는다', () => {
  expect(L.buyIntel(db, 'u1', 601, 'form', roundStart(601), secret)).toEqual({ err: 'closed' });
  expect(L.buyIntel(db, 'u1', 600, 'form', NOW, secret)).toEqual({ err: 'closed' });
  expect(L.buyIntel(db, 'u1', 602, 'form', NOW, secret)).toEqual({ err: 'closed' });
  expect(L.buyIntel(db, 'u1', 601, 'form', NOW, null)).toEqual({ err: 'closed' });
  expect(L.buyIntel(db, 'u1', 720, 'form', roundStart(719) + 1000, secret)).toEqual({ err: 'opener' });
  expect(L.buyIntel(db, 'ghost', 601, 'form', NOW, secret)).toEqual({ err: 'login' });
  expect(money('u1')).toBe(1000);
  expect(count('intel')).toBe(0);
});

test('연달아 사도 돈은 음수가 아니고 정보는 한 번만 돈을 뺀다', () => {
  const a = L.buyIntel(db, 'u1', 601, 'form', NOW, secret);
  const b = L.buyIntel(db, 'u1', 601, 'form', NOW, secret);
  expect(a).toEqual({ data: { what: 'form', condition: secret.condition.map((x) => Math.round(x * 100) / 100) } });
  expect(b).toEqual(a);
  expect(money('u1')).toBe(1000 - intelPrice('form', 601));
  expect(L.buyIntel(db, 'u1', 601, 'weather', NOW, secret)).toEqual({ data: { what: 'weather', chance: 0.12 } });
  expect(L.buyIntel(db, 'u1', 601, 'tyres', NOW, secret)).toEqual({ data: { what: 'tyres', plan: secret.plan } });
  L.ensurePlayer(db, 'u2', 'efgh2', NOW);
  raw.exec("UPDATE players SET money = 10 WHERE uid = 'u2'");
  expect(L.buyIntel(db, 'u2', 601, 'form', NOW, secret)).toEqual({ err: 'money' });
  expect(money('u2')).toBe(10);
  expect(L.buyItem(db, 'u1', 'color:2')).toBeNull();
  expect(L.buyItem(db, 'u1', 'color:2')).toBe('owned');
  expect(L.buyItem(db, 'u1', 'hat:1')).toBe('bad');
  expect(L.buyItem(db, 'u2', 'flag:0')).toBe('money');
  expect(L.buyItem(db, 'ghost', 'flag:0')).toBe('login');
  expect(money('u1')).toBe(1000 - intelPrice('form', 601) - intelPrice('weather', 601) - intelPrice('tyres', 601) - COLOR_PRICE);
});

test('갖지 않은 것으로는 꾸밀 수 없다', () => {
  expect(L.wear(db, 'u1', { title: 'rank1', color: null, flag: null })).toBe('bad');
  L.buyItem(db, 'u1', 'color:2');
  expect(L.wear(db, 'u1', { title: null, color: 2, flag: 3 })).toBe('bad');
  expect(L.meView(db, 'u1', 600)!.look).toEqual(NOLOOK);
  L.buyItem(db, 'u1', 'flag:3');
  expect(L.wear(db, 'u1', { title: null, color: 2, flag: 3 })).toBeNull();
  expect(L.meView(db, 'u1', 600)!.look).toEqual({ title: null, color: 2, flag: 3 });
  raw.exec("INSERT INTO achievements VALUES ('u1', 'rank1', 0), ('u1', 'zzz', 0)");
  expect(L.wear(db, 'u1', { title: 'zzz', color: 2, flag: 3 })).toBe('bad'); // 모르는 칭호
  expect(L.wear(db, 'u1', { title: 'rank1', color: null, flag: 3 })).toBeNull();
  expect(L.meView(db, 'u1', 600)!.look).toEqual({ title: 'rank1', color: null, flag: 3 });
});



test('meView 는 꾸미기, 산 물건, 칭호, 산 정보를 준다', () => {
  L.buyItem(db, 'u1', 'color:2');
  L.wear(db, 'u1', { title: null, color: 2, flag: null });
  L.buyIntel(db, 'u1', 601, 'form', NOW, secret);
  raw.exec("INSERT INTO intel VALUES ('u1', 590, 'form')");
  raw.exec("INSERT INTO achievements VALUES ('u1', 'rank2', 0), ('u1', 'rank2', 1), ('u1', 'patron', 1)");
  const me = L.meView(db, 'u1', 600)!;
  expect(me.look).toEqual({ title: null, color: 2, flag: null });
  expect(me.owned).toEqual(['color:2']);
  expect([...me.titles].sort()).toEqual(['patron', 'rank2']);
  expect(me.intel).toEqual([{ round: 601, what: 'form' }]);
});


// ---- 마지막 검토 ----


// ---- 4단계: 1시간 후원 ----
// NOW = 회차 600 출발 1초 뒤 = 40시 정각 1초 뒤 → 41시 후원, 40시 56분(회차 614 출발) 마감
const H = hourOfRound(600) + 1; // 41
const ptsRow = (hour: number, team: number, pts: number, wins: number) =>
  raw.prepare('INSERT INTO hour_pts(hour, team, pts, wins) VALUES (?, ?, ?, ?)').run(hour, team, pts, wins);
const won = (amount: number, odds: number) => Math.floor((amount * Math.round(odds * 100)) / 100);

test('후원: 다음 1시간에 그때 배수로 한 줄씩, 돈이 빠진다', () => {
  expect(L.sponsor(db, 'u1', 3, 200, NOW)).toBeNull();
  expect(L.sponsor(db, 'u1', 3, 50, NOW + 5)).toBeNull();
  expect(raw.prepare('SELECT hour, team, amount, odds, payout FROM sponsors ORDER BY id').all().map((r) => ({ ...r }))).toEqual([
    { hour: H, team: 3, amount: 200, odds: SPONSOR_ODDS[3], payout: null },
    { hour: H, team: 3, amount: 50, odds: SPONSOR_ODDS[3], payout: null },
  ]);
  expect(money('u1')).toBe(750);
  expect(L.sponsor(db, 'u1', 11, 100, NOW)).toBe('bad');
  expect(L.sponsor(db, 'u1', 3, 9, NOW)).toBe('small');
  expect(L.sponsor(db, 'u1', 3, 10.5, NOW)).toBe('bad');
  expect(L.sponsor(db, 'u1', 3, 751, NOW)).toBe('money');
  expect(L.sponsor(db, 'ghost', 3, 100, NOW)).toBe('login');
  expect(L.sponsor(db, 'u1', 3, 100, roundStart(614))).toBe('closed'); // 56분 마지막 경기 출발
  raw.exec("UPDATE players SET banned = 1 WHERE uid = 'u1'");
  expect(L.sponsor(db, 'u1', 3, 10, NOW)).toBe('banned');
  expect(money('u1')).toBe(750);
});

test('후원 효과는 그 시간 후원금 합으로', () => {
  L.sponsor(db, 'u1', 3, 300, NOW);
  expect(L.teamBoost(db, H)[3]).toBe(boostOf(300));
  expect(L.teamBoost(db, H)[2]).toBe(0);
  expect(L.teamBoost(db, H + 1)).toEqual(Array(11).fill(0));
});

test('정산하면 그 시간 팀 점수·우승이 쌓인다', () => {
  raced();
  L.settleRound(db, 601, tl);
  const rows = raw.prepare('SELECT team, pts, wins FROM hour_pts WHERE hour = ?').all(hourOfRound(601)).map((r) => ({ ...r }) as { team: number; pts: number; wins: number });
  expect(rows.reduce((a, r) => a + r.pts, 0)).toBe(101);
  expect(rows.find((r) => r.team === DRIVERS[4].team)!.wins).toBe(1);
});

test('1시간 정산: 우승 수 1위 팀 후원자만 낸 돈 × 배수, 두 번 해도 한 번', () => {
  L.ensurePlayer(db, 'u2', 'efgh2', NOW);
  L.sponsor(db, 'u1', 3, 100, NOW);
  L.sponsor(db, 'u2', 0, 100, NOW);
  ptsRow(H, 3, 40, 2);
  ptsRow(H, 0, 60, 1);
  L.payHour(db, H);
  expect(money('u1')).toBe(900 + won(100, SPONSOR_ODDS[3]));
  expect(money('u2')).toBe(900);
  expect(raw.prepare('SELECT payout FROM sponsors ORDER BY id').all().map((r) => r.payout)).toEqual([won(100, SPONSOR_ODDS[3]), 0]);
  L.payHour(db, H);
  expect(money('u1')).toBe(900 + won(100, SPONSOR_ODDS[3]));
  expect(L.readWorld(db, NOW).paidHour).toBe(H);
});

test('1시간 정산: 같으면 둘 다, 경기가 없던 시간은 원금', () => {
  L.ensurePlayer(db, 'u2', 'efgh2', NOW);
  L.sponsor(db, 'u1', 3, 100, NOW);
  L.sponsor(db, 'u2', 0, 100, NOW);
  ptsRow(H, 3, 40, 1);
  ptsRow(H, 0, 40, 1);
  L.payHour(db, H);
  expect(money('u1')).toBe(900 + won(100, SPONSOR_ODDS[3]));
  expect(money('u2')).toBe(900 + won(100, SPONSOR_ODDS[0]));
  L.sponsor(db, 'u1', 1, 50, roundStart((H + 1) * 15) + 1000); // 42시에 낸 43시 후원
  L.payHour(db, H + 1);
  L.payHour(db, H + 2); // 43시: 경기 기록 없음
  expect({ ...raw.prepare('SELECT payout FROM sponsors WHERE team = 1').get() }).toEqual({ payout: 50 });
});

test('하루 마감: 그날 후원을 가장 많이 한 사람이 오늘의 큰손, 보상금은 없다', () => {
  L.ensurePlayer(db, 'u2', 'efgh2', NOW);
  L.sponsor(db, 'u1', 3, 100, NOW);
  L.sponsor(db, 'u2', 1, 60, NOW + 1);
  L.sponsor(db, 'u2', 2, 60, NOW + 2); // 합 120
  L.closeSeason(db, 1);
  const keys = (uid: string) => raw.prepare('SELECT key FROM achievements WHERE uid = ? ORDER BY key').all(uid).map((r) => r.key);
  expect(keys('u2')).toEqual(['patron', 'rank2']); // 돈은 u1 900, u2 880
  expect(keys('u1')).toEqual(['rank1']);
  expect(money('u1')).toBe(1000);
});

test('sponsorInfo: 받는 시간·마감·팀별 합과 배수·위 3명, 오늘 내 후원, 지난 시간 결과', () => {
  L.ensurePlayer(db, 'u2', 'efgh2', NOW);
  L.sponsor(db, 'u1', 3, 300, NOW);
  L.sponsor(db, 'u2', 3, 250, NOW);
  ptsRow(H - 2, 2, 50, 2); // 39시 (지난 시간)
  ptsRow(H - 2, 4, 30, 1);
  const info = L.sponsorInfo(db, 'u1', NOW);
  expect(info.open).toBe(true);
  expect(info.hour).toBe(H);
  expect(info.deadline).toBe(roundStart(614));
  expect(info.teams).toHaveLength(11);
  expect(info.teams[3]).toEqual({
    team: 3, total: 550, boost: boostOf(550), odds: SPONSOR_ODDS[3],
    top: [{ name: 'abcd1', look: NOLOOK, amount: 300 }, { name: 'efgh2', look: NOLOOK, amount: 250 }],
  });
  expect(info.mine).toEqual([{ hour: H, team: 3, amount: 300, odds: SPONSOR_ODDS[3], payout: null }]);
  expect(info.last).toEqual({ hour: H - 2, winners: [2], wins: [0, 0, 2, 0, 1, 0, 0, 0, 0, 0, 0] });
  expect(L.sponsorInfo(db, null, NOW).mine).toEqual([]);
  const late = L.sponsorInfo(db, null, roundStart(614));
  expect(late.open).toBe(false);
  expect(late.hour).toBe(H - 1); // 마감 뒤에는 지금 진행 중인 시간을 보여 준다
  expect(late.deadline).toBeNull();
});

// ---- 마지막 검토 ----
test('자정 직후 하루 마감 전에는 후원을 받지 않는다 (초기화될 어제 돈으로 공짜 후원 막기)', () => {
  const after = roundStart(720) + 500; // 시즌 2 시작, 시즌 1 마감 알람 전
  expect(L.sponsor(db, 'u1', 3, 300, after)).toBe('closed');
  expect(money('u1')).toBe(1000);
  L.closeSeason(db, 1);
  expect(L.sponsor(db, 'u1', 3, 300, after)).toBeNull();
});

test('오늘 내 후원에는 어제 23시에 낸 오늘 00시 후원도 보인다', () => {
  L.sponsor(db, 'u1', 3, 100, roundStart(47 * 15) + 1000); // 하루 1의 23시 → 00시(48) 후원
  L.closeSeason(db, 1);
  const mine = L.sponsorInfo(db, 'u1', roundStart(48 * 15) + 1000).mine;
  expect(mine).toEqual([{ hour: 48, team: 3, amount: 100, odds: SPONSOR_ODDS[3], payout: null }]);
});

test('후원은 한 사람이 한 시간에 300까지 (팀을 나눠도 합으로)', () => {
  raw.exec("UPDATE players SET money = 5000 WHERE uid = 'u1'");
  expect(L.sponsor(db, 'u1', 3, 200, NOW)).toBeNull();
  expect(L.sponsor(db, 'u1', 0, 100, NOW)).toBeNull();
  expect(L.sponsor(db, 'u1', 1, 10, NOW)).toBe('limit');
  expect(money('u1')).toBe(4700);
  expect(L.sponsor(db, 'u1', 1, 300, roundStart(605) + 1000)).toBe('limit'); // 40시 20분에 낸 같은 41시 후원
  expect(L.sponsor(db, 'u1', 1, 300, roundStart(H * 15) + 1000)).toBeNull(); // 41시에 낸 42시 후원은 따로
});

test('가능성 낮은 팀(배수 0)은 후원을 받지 않는다', () => {
  const low = SPONSOR_ODDS.findIndex((o) => o === 0);
  expect(L.sponsor(db, 'u1', low, 100, NOW)).toBe('longshot');
  expect(money('u1')).toBe(1000);
});
