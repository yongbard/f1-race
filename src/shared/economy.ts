// 돈·시간 규칙: 시즌, 매시간 지급, 베팅 한도, 배당금, 챔피언십 점수. 서버가 정하고 화면은 미리 보기에만 쓴다.
import { EPOCH_MS, RACE_MS, roundAt, roundStart } from '../sim/schedule';
import { DRIVERS } from '../sim/grid';
import { DELAY_MS } from './protocol';
import type { Odds } from '../sim/odds';

export const START_MONEY = 1000;
export const HOURLY = 100;
export const MIN_STAKE = 10;
export const ROUND_LIMIT = 300; // 한 사람이 한 회차에 거는 합
export const FINAL_LIMIT = 3000; // 시즌 최종전 (21:00)
export const MAX_BETS = 20; // 한 사람이 한 회차에
export const ROUNDS_PER_SEASON = 360; // 하루
export const HOURS_PER_SEASON = 24;
export const SETTLE_MS = RACE_MS + DELAY_MS + 3000; // 화면이 결승선을 보여 준 뒤 정산
export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

const HOUR_MS = 3600_000;
const N = 22;

export const seasonOf = (round: number) => Math.floor(round / ROUNDS_PER_SEASON);
export const seasonStartMs = (season: number) => EPOCH_MS + season * HOURS_PER_SEASON * HOUR_MS;
export const isOpener = (round: number) => round % ROUNDS_PER_SEASON === 0; // 00:00, 베팅 없음
export const isFinal = (round: number) => round % ROUNDS_PER_SEASON === 315; // 21:00
export const betLimit = (round: number) => (isFinal(round) ? FINAL_LIMIT : ROUND_LIMIT);

export const hourAt = (ms: number) => Math.floor((ms - EPOCH_MS) / HOUR_MS);
export const hourStartMs = (hour: number) => EPOCH_MS + hour * HOUR_MS;

/** (fromHour, toHour] 의 지급 횟수. 시즌 첫 시간은 초기화 1000 이 대신한다. */
export function grantCount(fromHour: number, toHour: number): number {
  let n = 0;
  for (let h = fromHour + 1; h <= toHour; h++) if (h % HOURS_PER_SEASON !== 0) n++;
  return n;
}

export type BetKind = 'win' | 'top3' | 'h2h';
export interface BetInput { round: number; kind: BetKind; car: number; other: number | null; stake: number }
export type BetError = 'login' | 'auth' | 'opener' | 'closed' | 'busy' | 'bad' | 'small' | 'count' | 'limit' | 'money' | 'banned';
export interface BetCtx { now: number; odds: Odds | null; money: number; roundStake: number; roundCount: number }

const isCar = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < N;

export function betOdds(odds: Odds, kind: BetKind, car: number, other: number | null): number | null {
  if (!isCar(car)) return null;
  if (kind === 'h2h') return isCar(other) && other !== car ? odds.h2h[car * N + other] : null;
  if (other !== null) return null;
  if (kind === 'win') return odds.win[car];
  if (kind === 'top3') return odds.top3[car];
  return null;
}

export function checkBet(b: BetInput, c: BetCtx): BetError | null {
  if (isOpener(b.round)) return 'opener';
  if (b.round !== roundAt(c.now) + 1 || c.now >= roundStart(b.round)) return 'closed';
  if (!c.odds) return 'busy';
  if (betOdds(c.odds, b.kind, b.car, b.other) === null || !Number.isInteger(b.stake)) return 'bad';
  if (b.stake < MIN_STAKE) return 'small';
  if (c.roundCount >= MAX_BETS) return 'count';
  if (c.roundStake + b.stake > betLimit(b.round)) return 'limit';
  if (b.stake > c.money) return 'money';
  return null;
}

export interface Result { finish: number[]; retires: { car: number }[] }

const rankMemo = new WeakMap<Result, number[]>(); // 정산 때 베팅마다 다시 세지 않게

/** 리타이어를 뺀 순위 (0 부터), 리타이어는 -1 */
function ranks(r: Result): number[] {
  const hit = rankMemo.get(r);
  if (hit) return hit;
  const out = new Set(r.retires.map((x) => x.car));
  const rank = new Array(N).fill(-1);
  let k = 0;
  for (const car of r.finish) if (!out.has(car)) rank[car] = k++;
  rankMemo.set(r, rank);
  return rank;
}

export function payout(bet: { kind: BetKind; car: number; other: number | null; stake: number; odds: number }, r: Result): number {
  const win = () => Math.floor((bet.stake * Math.round(bet.odds * 100)) / 100); // 정수끼리 곱해 소수점 오차를 피한다
  const rank = ranks(r);
  const a = rank[bet.car];
  if (bet.kind === 'win') return a === 0 ? win() : 0;
  if (bet.kind === 'top3') return a >= 0 && a < 3 ? win() : 0;
  const b = rank[bet.other!];
  if (a < 0 && b < 0) return bet.stake; // 둘 다 리타이어 → 돌려줌
  return r.finish.indexOf(bet.car) < r.finish.indexOf(bet.other!) ? win() : 0;
}

export function roundPoints(r: Result): { driver: number[]; team: number[]; winner: number | null } {
  const rank = ranks(r);
  const driver = rank.map((k) => (k >= 0 && k < POINTS.length ? POINTS[k] : 0));
  const team = new Array(11).fill(0);
  driver.forEach((p, car) => (team[DRIVERS[car].team] += p));
  const w = rank.indexOf(0);
  return { driver, team, winner: w >= 0 ? w : null };
}
