// 2026 F1 그리드 (시즌 개막 기준). 능력치는 대략적인 인상, 0~1.
// 차 번호 = DRIVERS 위치, 팀 번호 = TEAMS 위치.

export interface Team {
  id: string;
  name: string;
  ko: string; // 화면에 쓰는 한글 이름
  color: string;
  power: number; // 직선 속도
  grip: number; // 코너 속도
  crew: number; // 피트 크루
  strategist: number; // 타이어 교체 판단
}

export interface Driver {
  code: string;
  name: string;
  ko: string; // 화면에 쓰는 성
  team: number;
  pace: number;
  wet: number;
  tyre: number;
  stability: number;
}

// 팀·드라이버 능력 차이를 이 비율로 줄여 쓴다 (1 = 그대로). 측정: npm run spread -- 1500 (2026-12-04)
// 0.09 (추월 0.75, 컨디션 0.04, npm run spread -- 6000): 경기 우승 맥라렌 17.6% ~ 알핀 4.2%, 1시간 1위(우승 수) 맥라렌 32.4% ~ 알핀 0.5%.
// 처음(1, 추월 적음)은 36.9%, 92.5%
export const SPREAD = 0.09;

// 팀 후원 효과의 최대값 (구간 시간 비율로 줄여 줌). 배수가 고정이라 효과가 크면 약팀에 몰아 큰 배수를 쉽게 터뜨린다.
// 측정 npm run boostcheck -- 4000 (2026-12-04): 알핀 1시간 1위 1.55% → 0.0001 에서 1.65%, 0.0002 에서 1.80%. 캐딜락 1.40% → 1.82%, 1.90% (잡음 큼)
export const BOOST_MAX = 0.0001;


const T = (id: string, name: string, color: string, power: number, grip: number, crew: number, strategist: number): Team =>
  ({ id, name, ko: TEAM_KO[name], color, power, grip, crew, strategist });
const TEAM_KO: Record<string, string> = {'McLaren': '맥라렌', 'Ferrari': '페라리', 'Red Bull': '레드불', 'Mercedes': '메르세데스', 'Aston Martin': '애스턴 마틴', 'Williams': '윌리엄스', 'Racing Bulls': '레이싱 불스', 'Alpine': '알핀', 'Haas': '하스', 'Audi': '아우디', 'Cadillac': '캐딜락'};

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
  ({ code, name, ko: DRIVER_KO[code], team, pace, wet, tyre, stability });
const DRIVER_KO: Record<string, string> = {'NOR': '노리스', 'PIA': '피아스트리', 'LEC': '르클레르', 'HAM': '해밀턴', 'VER': '페르스타펜', 'HAD': '하자르', 'RUS': '러셀', 'ANT': '안토넬리', 'ALO': '알론소', 'STR': '스트롤', 'ALB': '알본', 'SAI': '사인츠', 'LAW': '로슨', 'LIN': '린드블라드', 'GAS': '가슬리', 'COL': '콜라핀토', 'OCO': '오콘', 'BEA': '베어먼', 'HUL': '휠켄베르크', 'BOR': '보르툴레투', 'PER': '페레스', 'BOT': '보타스'};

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
