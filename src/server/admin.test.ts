// 관리자 동작: 실제 SQLite(node:sqlite) 로 돈·정지·이름·회차 무효·공지·리셋과 기록을 본다.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
import { migrate, type Db } from './schema';
import { toDb } from './testdb';
import * as L from './ledger';
import * as A from './admin';
import { isAdmin } from './sockets';
import { roundStart } from '../sim/schedule';
import type { Timeline } from '../sim/race';
import type { BetInput } from '../shared/economy';
import type { RoundSecret } from '../sim/round';
import { seasonOf, seasonShift, setSeasonShift } from '../shared/economy';
import { migrate as remigrate } from './schema';

const odds = { win: Array(22).fill(3), top3: Array(22).fill(1.5) };
const NOW = roundStart(600) + 1000;
const rest = (front: number[]) => [...front, ...Array.from({ length: 22 }, (_, i) => i).filter((i) => !front.includes(i))];
const tl = { finish: rest([4, 7, 2]), retires: [] } as unknown as Timeline;
const bet = (o: Partial<BetInput> = {}): BetInput => ({ round: 601, kind: 'win', car: 4, other: null, stake: 100, ...o });
const secret: RoundSecret = { condition: Array(22).fill(0), changeChance: 0.1, plan: Array.from({ length: 11 }, () => ({ start: 'S' as const, pitLap: null })) };

let raw: InstanceType<typeof DatabaseSync>;
let db: Db;
beforeEach(() => {
  raw = new DatabaseSync(':memory:');
  db = toDb(raw);
  migrate(db, roundStart(600));
  raw.exec("INSERT INTO rounds(round, status, pub, secret, pub_seed) VALUES (600, 'settled', '{}', '{}', 0), (601, 'ready', '{}', '{}', 0)");
  L.ensurePlayer(db, 'u1', 'abcd1', NOW);
  L.ensurePlayer(db, 'u2', 'efgh2', NOW);
});
const money = (uid: string) => L.meView(db, uid, 0)!.money;
const log = () => raw.prepare('SELECT op, target, amount, reason FROM admin_log ORDER BY id').all().map((r) => ({ ...r }));

test('돈 주기: 한 명, 전체, 빼도 0 아래로는 안 내려감, 기록 한 줄씩', () => {
  expect(A.give(db, 'u1', 500, '이벤트', NOW)).toBeNull();
  expect(money('u1')).toBe(1500);
  expect(A.give(db, null, 100, '점검 보상', NOW)).toBeNull();
  expect([money('u1'), money('u2')]).toEqual([1600, 1100]);
  expect(A.give(db, 'u2', -5000, '회수', NOW)).toBeNull();
  expect(money('u2')).toBe(0);
  expect(A.give(db, 'ghost', 100, 'x', NOW)).toBe('bad');
  expect(A.give(db, 'u1', 0, 'x', NOW)).toBe('bad');
  expect(A.give(db, 'u1', 1.5, 'x', NOW)).toBe('bad');
  expect(log()).toEqual([
    { op: 'give', target: 'u1', amount: 500, reason: '이벤트' },
    { op: 'give', target: '*', amount: 100, reason: '점검 보상' },
    { op: 'give', target: 'u2', amount: -5000, reason: '회수' },
  ]);
});

test('사용자 찾기: 이름 일부, 돈 많은 순', () => {
  A.give(db, 'u2', 100, '', NOW);
  expect(A.users(db, '').map((u) => u.uid)).toEqual(['u2', 'u1']);
  expect(A.users(db, 'cd')).toEqual([{ uid: 'u1', name: 'abcd1', money: 1000, banned: false, created: NOW }]);
  expect(A.users(db, '%')).toEqual([]); // LIKE 특수 문자는 글자 그대로
});

test('정지하면 베팅·취소·후원·정보·구매·꾸미기가 모두 banned, 풀면 된다', () => {
  L.placeBet(db, 'u1', bet(), NOW, odds);
  const id = (raw.prepare('SELECT max(id) AS id FROM bets').get() as { id: number }).id;
  expect(A.ban(db, 'u1', true, '도배', NOW)).toBeNull();
  expect(L.placeBet(db, 'u1', bet(), NOW, odds)).toBe('banned');
  expect(L.cancelBet(db, 'u1', id, NOW)).toBe('banned');
  expect(L.sponsor(db, 'u1', 3, 100, NOW)).toBe('banned');
  expect(L.buyIntel(db, 'u1', 601, 'form', NOW, secret)).toEqual({ err: 'banned' });
  expect(L.buyItem(db, 'u1', 'color:1')).toBe('banned');
  expect(L.wear(db, 'u1', { title: null, color: null, flag: null })).toBe('banned');
  expect(money('u1')).toBe(900);
  expect(A.users(db, 'abcd')[0].banned).toBe(true);
  A.ban(db, 'u1', false, '해제', NOW);
  expect(L.placeBet(db, 'u1', bet(), NOW, odds)).toBeNull();
  expect(A.ban(db, 'ghost', true, '', NOW)).toBe('bad');
});

test('이름 바꾸기는 다음 로그인 때 되돌아가지 않는다', () => {
  expect(A.rename(db, 'u1', '착한이름', NOW)).toBeNull();
  L.ensurePlayer(db, 'u1', 'abcd1', NOW + 10);
  expect(L.meView(db, 'u1', 0)!.name).toBe('착한이름');
  expect(L.seasonInfo(db, 1).players.map((p) => p.name)).toContain('착한이름');
  expect(A.rename(db, 'u1', '', NOW)).toBe('bad');
  expect(A.rename(db, 'u1', 'x'.repeat(13), NOW)).toBe('bad');
});

test('회차 무효: 정산 안 된 베팅을 전액 돌려주고, 정산해도 돈을 더 주지 않는다', () => {
  L.placeBet(db, 'u1', bet({ car: 4 }), NOW, odds); // 맞힐 베팅
  L.placeBet(db, 'u2', bet({ car: 7 }), NOW, odds);
  expect(A.voidRound(db, 601, NOW)).toBeNull();
  expect([money('u1'), money('u2')]).toEqual([1000, 1000]);
  raw.exec("UPDATE rounds SET status = 'raced' WHERE round = 601");
  L.settleRound(db, 601, tl);
  expect([money('u1'), money('u2')]).toEqual([1000, 1000]);
  expect(A.voidRound(db, 600, NOW)).toBe('closed'); // 이미 정산된 회차
  expect(A.voidRound(db, 9999, NOW)).toBe('bad');
});

test('공지: 켜고 끄기, 200자', () => {
  expect(A.setNotice(db, '오늘 밤 점검', NOW)).toBeNull();
  expect(A.notice(db)).toBe('오늘 밤 점검');
  expect(A.setNotice(db, 'x'.repeat(201), NOW)).toBe('bad');
  expect(A.setNotice(db, null, NOW)).toBeNull();
  expect(A.notice(db)).toBeNull();
});

test('리셋: 확인 문구가 맞을 때만, 기록은 남는다', () => {
  expect(A.reset(db, '리셋해', NOW)).toBe('bad');
  expect(money('u1')).toBe(1000);
  A.give(db, 'u1', 10, '', NOW);
  expect(A.reset(db, '리셋', NOW)).toBeNull();
  expect(L.meView(db, 'u1', 0)).toBeNull();
  expect(log().map((r) => r.op)).toEqual(['give', 'reset']);
  expect(A.recent(db).map((r) => r.op)).toEqual(['reset', 'give']); // 최근 것부터
});

test('isAdmin: 로그인·만료·uid 가 맞아야, 변수가 비면 아무도 아님', () => {
  const a = { uid: 'boss', name: 'boss1', exp: NOW + 60_000, at: 0 };
  expect(isAdmin(a, NOW, 'boss')).toBe(true);
  expect(isAdmin({ ...a, uid: 'u1' }, NOW, 'boss')).toBe(false);
  expect(isAdmin({ ...a, exp: NOW }, NOW, 'boss')).toBe(false);
  expect(isAdmin({ ...a, uid: null }, NOW, '')).toBe(false);
  expect(isAdmin(a, NOW, '')).toBe(false);
});

test('리셋하면 그 시각의 정시부터 24시간이 새 시즌이고, 서버를 다시 켜도 유지', () => {
  const at = roundStart(600) + 23 * 60_000; // 40시 23분 = 11-30 기준 16시 23분
  try {
    expect(A.reset(db, '리셋', at)).toBeNull();
    expect(seasonShift()).toBe(16 * 15);
    expect(seasonOf(600)).toBe(seasonOf(600 + 359));
    expect(seasonOf(600 + 360)).toBe(seasonOf(600) + 1);
    expect(L.readWorld(db, at).closedSeason).toBe(seasonOf(600) - 1);
    setSeasonShift(0);
    remigrate(db, at + 1000); // 패독이 다시 켜질 때 meta 에서 읽는다
    expect(seasonShift()).toBe(16 * 15);
  } finally {
    setSeasonShift(0);
  }
});
