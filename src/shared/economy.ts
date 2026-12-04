// 돈·시간 규칙: 시즌, 매시간 지급, 베팅 한도, 배당금, 챔피언십 점수. 서버가 정하고 화면은 미리 보기에만 쓴다.
import { EPOCH_MS, RACE_MS, roundAt, roundStart } from '../sim/schedule';
import { DRIVERS } from '../sim/grid';
import { DELAY_MS } from './protocol';
import type { Odds } from '../sim/odds';

export const START_MONEY = 1000;
export const HOURLY = 100;
export const MIN_STAKE = 10;
export const ROUND_LIMIT = 300; // 한 사람이 한 회차에 거는 합
export const FINAL_LIMIT = 3000; // 시즌 최종전 (하루 마지막 경기 23:56)
export const MAX_BETS = 20; // 한 사람이 한 회차에
export const ROUNDS_PER_SEASON = 360; // 하루
export const HOURS_PER_SEASON = 24;
export const SETTLE_MS = RACE_MS + DELAY_MS + 3000; // 화면이 결승선을 보여 준 뒤 정산
export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

const HOUR_MS = 3600_000;
const N = 22;

// 시즌 시작이 00시에서 몇 회차 밀렸나 (정시 단위, 0 ~ 345). 관리자가 시즌을 초기화하면 그 시각의 정시로 옮긴다.
// 서버는 meta 의 season_shift 를, 화면은 상태 메시지의 shift 를 받아 여기에 넣는다.
const ROUNDS_PER_HOUR = ROUNDS_PER_SEASON / HOURS_PER_SEASON;
const mod = (a: number, n: number) => ((a % n) + n) % n;
let shift = 0;
export function setSeasonShift(rounds: number): void {
  shift = mod(Math.floor(rounds / ROUNDS_PER_HOUR) * ROUNDS_PER_HOUR, ROUNDS_PER_SEASON);
}
export const seasonShift = () => shift;
/** 그 시각에 시즌을 새로 시작할 때의 shift (그 시각의 정시부터) */
export const shiftAt = (ms: number) => mod(hourAt(ms), HOURS_PER_SEASON) * ROUNDS_PER_HOUR;

export const seasonOf = (round: number) => Math.floor((round - shift) / ROUNDS_PER_SEASON);
export const seasonStartMs = (season: number) => roundStart(season * ROUNDS_PER_SEASON + shift);
export const isOpener = (round: number) => mod(round - shift, ROUNDS_PER_SEASON) === 0; // 시즌 첫 경기, 베팅 없음
export const isFinal = (round: number) => mod(round - shift, ROUNDS_PER_SEASON) === ROUNDS_PER_SEASON - 1; // 시즌 마지막 경기, 시즌 끝 전에 정산된다
/** 시즌 첫 시간인가 (그 시간의 지급은 초기화 1000 이 대신한다) */
export const isSeasonFirstHour = (hour: number) => mod(hour * ROUNDS_PER_HOUR - shift, ROUNDS_PER_SEASON) === 0;
export const betLimit = (round: number) => (isFinal(round) ? FINAL_LIMIT : ROUND_LIMIT);

export const hourAt = (ms: number) => Math.floor((ms - EPOCH_MS) / HOUR_MS);
export const hourStartMs = (hour: number) => EPOCH_MS + hour * HOUR_MS;

/** (fromHour, toHour] 의 지급 횟수. 시즌 첫 시간은 초기화 1000 이 대신한다. */
export function grantCount(fromHour: number, toHour: number): number {
  let n = 0;
  for (let h = fromHour + 1; h <= toHour; h++) if (!isSeasonFirstHour(h)) n++;
  return n;
}

export type BetKind = 'win' | 'top3'; // 맞대결은 4단계에서 없앴다 (other 는 늘 null)
export interface BetInput { round: number; kind: BetKind; car: number; other: number | null; stake: number }
export type BetError = 'login' | 'auth' | 'opener' | 'closed' | 'busy' | 'bad' | 'small' | 'count' | 'limit' | 'money' | 'banned' | 'longshot';
export interface BetCtx { now: number; odds: Odds | null; money: number; roundStake: number; roundCount: number }

const isCar = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < N;

export function betOdds(odds: Odds, kind: BetKind, car: number, other: number | null): number | null {
  if (!isCar(car)) return null;
  if (other !== null) return null;
  if (kind === 'win') return odds.win[car];
  if (kind === 'top3') return odds.top3[car];
  return null;
}

export function checkBet(b: BetInput, c: BetCtx): BetError | null {
  if (isOpener(b.round)) return 'opener';
  if (b.round !== roundAt(c.now) + 1 || c.now >= roundStart(b.round)) return 'closed';
  if (!c.odds) return 'busy';
  const o = betOdds(c.odds, b.kind, b.car, b.other);
  if (o === null || !Number.isInteger(b.stake)) return 'bad';
  if (o === 0) return 'longshot'; // 가능성 낮음 (알맞은 배당이 30배 넘음)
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
  const a = ranks(r)[bet.car];
  if (bet.kind === 'win') return a === 0 ? win() : 0;
  if (bet.kind === 'top3') return a >= 0 && a < 3 ? win() : 0;
  return 0;
}

export function roundPoints(r: Result): { driver: number[]; team: number[]; winner: number | null } {
  const rank = ranks(r);
  const driver = rank.map((k) => (k >= 0 && k < POINTS.length ? POINTS[k] : 0));
  const team = new Array(11).fill(0);
  driver.forEach((p, car) => (team[DRIVERS[car].team] += p));
  const w = rank.indexOf(0);
  return { driver, team, winner: w >= 0 ? w : null };
}
