// 돈 쓰는 곳 규칙: 정보 가격, 꾸미기 물건, 팀 후원(효과, 돌려받는 몫, 보상 배수), 칭호 글. 서버가 정하고 화면은 미리 보기에만 쓴다.
import { roundAt } from '../sim/schedule';
import { BOOST_MAX, TEAMS } from '../sim/grid';
import { ROUND_LIMIT, betLimit, seasonOf, seasonStartMs } from './economy';
import type { Standing } from './protocol';

export type IntelWhat = 'weather' | 'tyres' | 'form';
export const INTEL_WHATS: IntelWhat[] = ['weather', 'tyres', 'form'];
// 측정: npm run intelvalue -- 150 (2026-12-04, 컨디션 폭 0.2). 500 걸 때 회차당 평균 이익 form +282(표준오차 91),
// tyres +10(78), weather -116(52). 가격 = 10 단위 내림(이익의 절반), 표준오차 2배 안이면 10.
export const INTEL_PRICE: Record<IntelWhat, number> = { weather: 10, tyres: 10, form: 140 };

/** 그 회차의 정보 가격: 베팅 한도에 비례 (최종전은 한도가 10배라 정보 값도 10배) */
export const intelPrice = (what: IntelWhat, round: number) => (INTEL_PRICE[what] * betLimit(round)) / ROUND_LIMIT;

// 닉네임 색 (어두운 바탕에서 읽히는 8색), 응원 깃발은 팀 색
export const COLORS: readonly string[] = ['#FF6B6B', '#FFB347', '#FFE066', '#7CE38B', '#4DD0E1', '#6FA8FF', '#C792EA', '#FF8AD8'];
export const COLOR_PRICE = 300;
export const FLAG_PRICE = 200;

/** 물건 이름 'color:{0..7}' 또는 'flag:{0..10}' 의 가격, 모르는 물건은 null */
export function itemPrice(item: string): number | null {
  const m = /^(color|flag):(0|[1-9]\d?)$/.exec(item);
  if (!m) return null;
  const n = Number(m[2]);
  if (m[1] === 'color') return n < COLORS.length ? COLOR_PRICE : null;
  return n < TEAMS.length ? FLAG_PRICE : null;
}

export const MIN_SPONSOR = 10;
export const BOOST_HALF = 20000; // 팀 후원금 합이 이만큼이면 효과가 상한의 절반

/** 팀 후원금 합 → 구간 시간을 줄이는 비율 (0 ~ BOOST_MAX) */
export function boostOf(total: number): number {
  if (total <= 0) return 0;
  return Math.round((BOOST_MAX * total) / (total + BOOST_HALF) * 1e5) / 1e5;
}

/** 돌려받는 몫의 바탕: 후원금 × 그 시즌 남은 시간 비율 (일찍 낼수록 크다) */
export function sponsorWeight(amount: number, now: number): number {
  const s = seasonOf(roundAt(now));
  const end = seasonStartMs(s + 1);
  return Math.floor((amount * (end - now)) / (end - seasonStartMs(s)));
}

// 순위별 기본 배수 (10배 정수): 1위 1.5 ~ 11위 0.5
const BASE_MULT10 = [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5];
export const BASE_MULT = BASE_MULT10.map((x) => x / 10);

/** 시즌 끝 보상 배수 = 기본 배수 + 0.2 × (예상 순위 − 실제 순위), 0.5 ~ 2 */
export function payoutMult(rank: number, expect: number): number {
  const m = BASE_MULT10[rank - 1] + 2 * (expect - rank);
  return Math.min(20, Math.max(5, m)) / 10;
}

export function sponsorReturn(weight: number, mult: number): number {
  return Math.floor((weight * Math.round(mult * 10)) / 10); // 정수끼리 곱해 소수점 오차를 피한다
}

/** 팀 번호별 순위(1부터). 입력은 점수·우승 수·번호 순으로 정렬된 standings, 줄이 없는 팀은 그 뒤에 번호 순 */
export function teamRanks(teams: Standing[]): number[] {
  const order = [...teams.map((t) => t.id), ...TEAMS.map((_, i) => i).filter((i) => !teams.some((t) => t.id === i))];
  const rank = new Array(TEAMS.length).fill(0);
  order.forEach((t, i) => (rank[t] = i + 1));
  return rank;
}

const TITLES: Record<string, string> = { rank1: '시즌 챔피언', rank2: '시즌 2위', rank3: '시즌 3위', champ: '후원 팀 시즌 우승' };

/** 업적 키의 칭호 글, 모르면 null */
export function titleText(key: string): string | null {
  if (key in TITLES) return TITLES[key];
  const m = /^main:(0|[1-9]\d?)$/.exec(key);
  return m && Number(m[1]) < TEAMS.length ? `${TEAMS[Number(m[1])].name} 메인 스폰서` : null;
}

/** 1시간 팀 1위: 그 시간 우승을 가장 많이 한 팀, 같으면 점수, 그래도 같으면 모두. 점수가 모두 0(경기가 없던 시간)이면 없음
 *  (점수 합으로 정하면 15경기 합이라 강팀이 너무 자주 1위다: 측정 docs 와 HISTORY 2026-12-04) */
export function hourWinners(pts: number[], wins: number[]): number[] {
  if (Math.max(...pts) <= 0) return [];
  const w = Math.max(...wins);
  const a = wins.map((_, t) => t).filter((t) => wins[t] === w);
  const top = Math.max(...a.map((t) => pts[t]));
  return a.filter((t) => pts[t] === top);
}
