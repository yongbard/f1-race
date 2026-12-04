// 2026 F1 그리드 (시즌 개막 기준). 능력치는 대략적인 인상, 0~1.
// 차 번호 = DRIVERS 위치, 팀 번호 = TEAMS 위치.

export interface Team {
  id: string;
  name: string;
  color: string;
  power: number; // 직선 속도
  grip: number; // 코너 속도
  crew: number; // 피트 크루
  strategist: number; // 타이어 교체 판단
}

export interface Driver {
  code: string;
  name: string;
  team: number;
  pace: number;
  wet: number;
  tyre: number;
  stability: number;
}

// 팀·드라이버 능력 차이를 이 비율로 줄여 쓴다 (1 = 그대로). 측정: npm run spread -- 1500 (2026-12-04)
// 0.17: 경기 우승 맥라렌 15.2% ~ 캐딜락 5.6%, 1시간 1위(우승 수) 맥라렌 28.1% ~ 알핀 1.1%. 1 이면 36.9%, 92.5%
export const SPREAD = 0.17;

// 팀 후원 효과의 최대값 (구간 시간 비율로 줄여 줌)
export const BOOST_MAX = 0.01;

// 후원이 없을 때 시즌(1008경기) 팀 순위, 팀 번호 순. 시즌 끝 보상 배수의 기준.
// 측정: npx tsx src/tools/seasonspread.ts 4 (2026-12-04, 4시즌 모두 같았고 7·8위, 9·10위만 가끔 바뀜)
export const EXPECT_RANK: readonly number[] = [1, 3, 2, 4, 6, 5, 7, 10, 8, 9, 11];

const T = (id: string, name: string, color: string, power: number, grip: number, crew: number, strategist: number): Team =>
  ({ id, name, color, power, grip, crew, strategist });

export const TEAMS: readonly Team[] = [
  T('mclaren', 'McLaren', '#FF8000', 0.92, 0.95, 0.85, 0.8),
  T('ferrari', 'Ferrari', '#E8002D', 0.9, 0.85, 0.8, 0.65),
  T('redbull', 'Red Bull', '#3671C6', 0.88, 0.87, 0.95, 0.85),
  T('mercedes', 'Mercedes', '#27F4D2', 0.93, 0.86, 0.85, 0.8),
  T('aston', 'Aston Martin', '#229971', 0.75, 0.72, 0.7, 0.7),
  T('williams', 'Williams', '#64C4FF', 0.82, 0.72, 0.7, 0.7),
  T('rb', 'Racing Bulls', '#6692FF', 0.78, 0.76, 0.8, 0.7),
  T('alpine', 'Alpine', '#FF87BC', 0.7, 0.7, 0.65, 0.6),
  T('haas', 'Haas', '#DEE1E2', 0.72, 0.7, 0.7, 0.65),
  T('audi', 'Audi', '#5A5F66', 0.7, 0.68, 0.65, 0.65),
  T('cadillac', 'Cadillac', '#C9A227', 0.66, 0.64, 0.6, 0.6),
];

const D = (code: string, name: string, team: number, pace: number, wet: number, tyre: number, stability: number): Driver =>
  ({ code, name, team, pace, wet, tyre, stability });

export const DRIVERS: readonly Driver[] = [
  D('NOR', '랜도 노리스', 0, 0.93, 0.85, 0.85, 0.85),
  D('PIA', '오스카 피아스트리', 0, 0.91, 0.8, 0.88, 0.88),
  D('LEC', '샤를 르클레르', 1, 0.93, 0.85, 0.8, 0.8),
  D('HAM', '루이스 해밀턴', 1, 0.9, 0.95, 0.9, 0.88),
  D('VER', '막스 페르스타펜', 2, 0.98, 0.98, 0.9, 0.92),
  D('HAD', '아이작 하자르', 2, 0.8, 0.75, 0.7, 0.75),
  D('RUS', '조지 러셀', 3, 0.91, 0.88, 0.85, 0.88),
  D('ANT', '키미 안토넬리', 3, 0.82, 0.78, 0.72, 0.7),
  D('ALO', '페르난도 알론소', 4, 0.88, 0.92, 0.92, 0.9),
  D('STR', '랜스 스트롤', 4, 0.72, 0.7, 0.72, 0.72),
  D('ALB', '알렉산더 알본', 5, 0.84, 0.8, 0.82, 0.85),
  D('SAI', '카를로스 사인츠', 5, 0.87, 0.85, 0.85, 0.85),
  D('LAW', '리암 로슨', 6, 0.78, 0.74, 0.74, 0.72),
  D('LIN', '아르비드 린드블라드', 6, 0.74, 0.7, 0.7, 0.68),
  D('GAS', '피에르 가슬리', 7, 0.82, 0.82, 0.8, 0.82),
  D('COL', '프랑코 콜라핀토', 7, 0.74, 0.7, 0.7, 0.68),
  D('OCO', '에스테반 오콘', 8, 0.8, 0.82, 0.8, 0.8),
  D('BEA', '올리버 베어먼', 8, 0.79, 0.74, 0.74, 0.76),
  D('HUL', '니코 휠켄베르크', 9, 0.82, 0.84, 0.84, 0.86),
  D('BOR', '가브리에우 보르툴레투', 9, 0.78, 0.74, 0.76, 0.76),
  D('PER', '세르히오 페레스', 10, 0.82, 0.76, 0.9, 0.78),
  D('BOT', '발테리 보타스', 10, 0.82, 0.78, 0.82, 0.86),
];
