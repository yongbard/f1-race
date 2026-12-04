// 회차 준비: 날씨, 코스, 숨은 값(컨디션, 날씨 변화 확률, 팀 타이어 계획), 예선 → 출발 순서.
import { makeRng, type Rng } from './rng';
import { makeTrack, SEGS, type Track } from './track';
import { DRIVERS, SPREAD, STYLE_FX, TEAMS } from './grid';

export type Weather = 'sun' | 'cloud' | 'rain';
export type Tyre = 'S' | 'H' | 'W';
export const LAPS = 3;

export interface RoundPublic {
  round: number;
  track: Track;
  weather: Weather;
  grid: number[]; // 출발 순서의 차 번호
  laps: number;
  boost: number[]; // 11 팀, 이 회차 준비 때까지 쌓인 후원금의 효과 (배당에도 들어감)
}

export interface RoundSecret {
  condition: number[]; // 22, 바퀴당 초, 음수가 좋음
  changeChance: number; // 경기 중 날씨가 바뀔 확률 (맑음·흐림 → 비, 비 → 그침)
  plan: { start: Tyre; pitLap: number | null }[]; // 11 팀, pitLap 바퀴 끝에 새 소프트로 (null 이면 끝까지)
}

export interface PaceCtx {
  straight: number;
  wetness: number;
  tyre: Tyre;
  tyreAge: number; // 바퀴
  condition: number;
  boost: number[];
}

const BASE_SEG = 4.0; // 한 바퀴(8구간) 약 35초

// 구간 한 칸 기준 시간(초). race.ts 와 예선이 같이 쓴다.
/** 타이어 닳는 배율. 타이어 능력 0.8 = 보통(0.5), 스타일(관리형 덜, 공격형 더)을 곱한다 */
export function careOf(car: number, style = true): number {
  const d = DRIVERS[car];
  const k = !style ? 1 : d.style === 'tyre' ? STYLE_FX.tyreCare : d.style === 'attack' ? STYLE_FX.attackCare : 1;
  return (0.5 + SPREAD * (0.8 - d.tyre)) * k;
}

/** 젖은 길에서 느려지는 비율 (빗길 강자는 덜) */
export function wetSlow(car: number, wetness: number, style = true): number {
  const d = DRIVERS[car];
  return wetness * (0.08 + SPREAD * 0.06 * (1 - d.wet) - (style && d.style === 'wet' ? STYLE_FX.wetBonus : 0));
}

/** 팀 스타일로 빨라지는 비율: 직선형은 직선 구간에서 +, 코너 구간에서 −, 코너형은 반대 */
export function teamStyleFactor(team: number, straight: number): number {
  const s = TEAMS[team].style;
  if (s === 'straight') return STYLE_FX.line * (straight - 0.5) * 2;
  if (s === 'corner') return STYLE_FX.cornerLine * (0.5 - straight) * 2;
  return 0;
}

export function paceOf(car: number, c: PaceCtx): number {
  const d = DRIVERS[car], t = TEAMS[d.team];
  const carf = SPREAD * (0.07 * (t.power - 0.8) * c.straight + 0.07 * (t.grip - 0.8) * (1 - c.straight));
  const drv = SPREAD * 0.06 * (d.pace - 0.85);
  let time = BASE_SEG * (1 - carf - drv - c.boost[d.team] - teamStyleFactor(d.team, c.straight));
  time *= 1 + wetSlow(car, c.wetness);
  const care = careOf(car);
  // 3바퀴에서도 고를 게 있게 빨리 닳는다: 소프트는 2바퀴 타면 하드보다 느리다 (race.test 의 세 계획 비교)
  // 5단계: 출발 칸을 좁힌 뒤 실제 경기에서 계획별 우승 비율이 고르게 (npm run planwin). 소프트 0.365·하드 0.165 는 피트 계획이 2배로 이겼다
  if (c.tyre === 'S') time += -0.05 + 0.33 * care * c.tyreAge + c.wetness * 0.9;
  else if (c.tyre === 'H') time += 0.05 + 0.12 * care * c.tyreAge + c.wetness * 0.9;
  else time += 0.02 + 0.003 * care * c.tyreAge + (1 - c.wetness) * 0.5;
  return time + c.condition / SEGS;
}

const CHANGE: Record<Weather, [number, number]> = { sun: [0.05, 0.2], cloud: [0.25, 0.6], rain: [0.3, 0.7] };

export function sampleSecret(weather: Weather, rng: Rng): RoundSecret {
  // 0.4 면 컨디션 정보 하나로 500 걸 때 회차당 +1,120. 추월을 늘린 뒤(4단계) 0.2 면 300 걸 때 +770, 0.04 면 +111 (src/tools/intelvalue.ts)
  // 5단계 (격차 0.12, 출발 칸 0.001): 0.04 면 +322, 0.025 면 +190, 0.015 면 +60 → 0.015
  const condition = DRIVERS.map(() => rng.normal() * 0.015);
  const [lo, hi] = CHANGE[weather];
  const changeChance = lo + rng.next() * (hi - lo);
  // 마른 날 세 계획: 소프트 끝까지, 하드 끝까지, 소프트 → 1·2바퀴 끝 피트 → 소프트
  const plan = TEAMS.map((): { start: Tyre; pitLap: number | null } => {
    if (weather === 'rain') return { start: 'W', pitLap: null };
    const x = rng.next();
    return x < 1 / 3 ? { start: 'S', pitLap: null } : x < 2 / 3 ? { start: 'H', pitLap: null } : { start: 'S', pitLap: rng.int(1, 2) };
  });
  return { condition, changeChance, plan };
}

/** 회차의 후원 효과. 3단계 전에 준비한 회차(boost 없음)는 0 */
export const boostOfPub = (pub: RoundPublic): number[] => pub.boost ?? new Array(TEAMS.length).fill(0);

export function makeRound(round: number, pubSeed: number, secretSeed: number, boost: number[]): { pub: RoundPublic; secret: RoundSecret } {
  const rng = makeRng(pubSeed);
  const w = rng.next();
  const weather: Weather = w < 0.5 ? 'sun' : w < 0.8 ? 'cloud' : 'rain';
  const track = makeTrack(rng.fork(1));
  const secret = sampleSecret(weather, makeRng(secretSeed));
  const q = rng.fork(2);
  const wetness = weather === 'rain' ? 0.8 : 0;
  const tyre: Tyre = weather === 'rain' ? 'W' : 'S';
  const times = DRIVERS.map((_, car) => {
    let t = 0;
    for (const straight of track.straight)
      t += paceOf(car, { straight, wetness, tyre, tyreAge: 0, condition: 0, boost });
    return t + q.normal() * 0.35; // 예선은 숨은 컨디션과 무관 (배당 미리 돌리기와 맞추려고)
  });
  const grid = DRIVERS.map((_, i) => i).sort((a, b) => times[a] - times[b]);
  return { pub: { round, track, weather, grid, laps: LAPS, boost }, secret };
}
