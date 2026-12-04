// 돈 쓰는 곳 규칙: 정보 가격, 꾸미기 물건, 1시간 팀 후원(받는 시간, 배수, 효과), 칭호 글. 서버가 정하고 화면은 미리 보기에만 쓴다.
import { roundStart } from '../sim/schedule';
import { BOOST_MAX, TEAMS } from '../sim/grid';
import { ROUND_LIMIT, betLimit, hourAt } from './economy';

export type IntelWhat = 'weather' | 'tyres' | 'form';
export const INTEL_WHATS: IntelWhat[] = ['weather', 'tyres', 'form'];
// 측정: npm run intelvalue -- 400 (2026-12-04, 3바퀴·추월 많이·컨디션 폭 0.04, 한도 300 을 걸 때 회차당 평균 이익):
// weather -30(표준오차 28), tyres +71(44), form +111(43). 가격 = 평균 이익 × 1.5 를 10 단위로 올림, 최소 20 (정보만 사서는 이득이 안 나게, 4단계 설계 5.5)
// 5단계 (npm run intelvalue -- 600, 격차 0.12·출발 칸 0.001·타이어 계획 고르게·컨디션 0.015): weather -1(40), tyres +94(48), form +10(42). 가격은 그대로 (평균 이익보다 비싸다)
export const INTEL_PRICE: Record<IntelWhat, number> = { weather: 20, tyres: 110, form: 170 };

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
export const ROUNDS_PER_HOUR = 15;
// 한 사람이 한 시간 후원에 낼 수 있는 합 (자정을 넘어 정산되는 후원으로 그날 돈을 넘겨 가지 못하게, 사용자 결정)
export const SPONSOR_LIMIT = 300;
export const hourOfRound = (round: number) => Math.floor(round / ROUNDS_PER_HOUR);

/** 지금 후원받는 시간 = 다음 1시간. 이 시간의 마지막 경기(56분) 출발부터는 null (다음 시간 첫 경기 준비에 효과를 넣어야 하므로) */
export function sponsorTarget(now: number): number | null {
  const h = hourAt(now);
  return now >= roundStart((h + 1) * ROUNDS_PER_HOUR - 1) ? null : h + 1;
}

// 1시간 팀 1위 배수 = (1 / 확률) × (1 - 수수료 0.1), 소수 둘째 자리. 팀 번호 순.
// 확률: npm run spread -- 4000 (2026-12-04 5단계, 6만 경기, 스타일, SPREAD 0.12, 출발 칸 0.001, 타이어 0.33/0.12, 컨디션 0.015, 우승 수 기준)
// 31.5 24.4 36.4 7.2 0.1 0.5 0.0 0.0 0.1 0.0 0.1 %. 30배가 넘는 팀은 0 = 가능성 낮음, 후원을 받지 않는다 (사용자 결정: 최대 30배)
export const SPONSOR_ODDS: readonly number[] = [2.86, 3.69, 2.47, 12.5, 0, 0, 0, 0, 0, 0, 0];
export const BOOST_HALF = 1000; // 그 시간 팀 후원금 합이 이만큼이면 효과가 상한의 절반

/** 팀 후원금 합 → 구간 시간을 줄이는 비율 (0 ~ BOOST_MAX) */
export function boostOf(total: number): number {
  if (total <= 0) return 0;
  return Math.round((BOOST_MAX * total) / (total + BOOST_HALF) * 1e5) / 1e5;
}

const TITLES: Record<string, string> = { rank1: '시즌 챔피언', rank2: '시즌 2위', rank3: '시즌 3위', patron: '오늘의 큰손' };

/** 업적 키의 칭호 글, 모르면 null */
export function titleText(key: string): string | null {
  return Object.hasOwn(TITLES, key) ? TITLES[key] : null;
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
