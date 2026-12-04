// 경기 시뮬레이션. 구간 단위로, 마지막 통과 시각이 가장 이른 차를 한 구간씩 전진시킨다.
import { makeRng } from './rng';
import { DRIVERS, STYLE_FX, TEAMS } from './grid';
import { paceOf, type RoundPublic, type RoundSecret, type Tyre } from './round';

export const RACE_SECONDS = 120;
// 출발 칸 하나의 거리 (바퀴 단위). 0.004 면 3바퀴에서 맨 앞 출발이 45% 이기고 10번째 뒤는 거의 못 이겨 배당이 수백 배가 된다 (5단계 사용자 사진).
// 0.001: 맨 앞 출발 18%, 경기마다 30배 안 선수 약 9명 (npm run gridwin)
export const GRID_GAP = 0.001;

export interface Timeline {
  round: number;
  laps: number;
  segs: number;
  cross: number[][]; // 차마다 구간 경계 1, 2, … 통과 시각 (경기 시작부터 초)
  startTyre: Tyre[];
  pits: { car: number; t: number; to: Tyre; loss?: number }[]; // t = 피트에 들어간 바퀴 끝 통과 시각, loss = 잃은 초 (5단계부터, 화면이 그만큼 세워 둔다)
  retires: { car: number; t: number; reason: 'crash' | 'failure' }[];
  sc: { from: number; to: number }[];
  wet: { t: number; wetness: number }[]; // 젖은 정도의 변곡점, 첫 점 t=0
  finish: number[]; // 최종 순위의 차 번호
}

export interface Tuning {
  incident: number; // 구간당 사고·고장 기본 확률
  scChance: number; // 사고 때 세이프티카 확률
  passBase: number; // 추월 기본 확률
}

// passBase 0.75: 3바퀴에서 맨 앞 출발 우승 59% → 약 43%, 선두 바뀜 0.7 → 약 2번/판 (사용자 결정 2026-12-04 '추월 많이'). 0.85 도 42% 로 더 안 줄어든다
export const DEFAULT_TUNING: Tuning = { incident: 0.0017, scChance: 0.5, passBase: 0.75 };

const NOISE = 0.04; // 구간 시간 잡음 (초)
const SC_SEG = 6.5; // 세이프티카 중 구간 시간
const LAP_EST = 36; // 날씨 변화·세이프티카 길이 계산용 바퀴 시간
const HOLD = 0.3; // 추월 실패 때 앞차와의 간격
const SC_GAP = 0.4;
const WET_STEP = 5;
const FREE_PASS = 1;

/** 피트에서 잃는 시간 (드물게 1.5초 더 잃는 것은 빼고). r 은 0 ~ 1 난수 */
export const pitLoss = (crew: number, r: number) => 3.2 - crew * 1.2 + r;

/** 팀의 피트 손실 (빠른 피트 팀은 덜, 날씨 대응 팀은 날씨 때문에 바꿀 때 덜). weather = 웨트로 또는 웨트에서 바꾸는 피트 */
export function pitLossOf(team: number, r: number, weather = false): number {
  const s = TEAMS[team].style;
  return pitLoss(TEAMS[team].crew, r) - (s === 'pit' ? STYLE_FX.pit : 0) - (weather && s === 'weather' ? STYLE_FX.weatherPit : 0);
}

/** 타이어를 바꾸는 젖음 기준: 이보다 젖으면 웨트로, 이보다 마르면 소프트로 (날씨 대응 팀은 일찍) */
export const wetSwitch = (team: number) => (TEAMS[team].style === 'weather' ? { toWet: 0.4, toDry: 0.4 } : { toWet: 0.5, toDry: 0.3 });

/** 추월 확률: 기본 + 직선 + 다가오는 속도, 공격형 +, 수비형 상대 − (0 ~ 1). defender 는 앞차 (모르면 null) */
export function passChance(attacker: number, defender: number | null, straight: number, closing: number, base: number): number {
  let p = base + 0.3 * straight + 0.5 * Math.min(1, closing);
  if (DRIVERS[attacker].style === 'attack') p += STYLE_FX.pass;
  if (defender !== null && DRIVERS[defender].style === 'defend') p -= STYLE_FX.defend;
  return Math.min(1, Math.max(0, p));
}

/** 첫 구간 시간에 곱해지는 출발 칸 손해 (스타트형은 덜) */
export const startPenalty = (car: number, slot: number, segs: number) => slot * GRID_GAP * segs * (DRIVERS[car].style === 'start' ? STYLE_FX.start : 1);

/** 구간당 사고·고장 확률 (젖으면 3배, 안정형은 덜) */
export function incidentChance(car: number, wetness: number, base: number, style = true): number {
  const d = DRIVERS[car];
  return base * (1 - d.stability) * (wetness > 0.3 ? 3 : 1) * (style && d.style === 'steady' ? STYLE_FX.steady : 1);
}

function wetness(x: number, w0: number, tc: number, w1: number, ramp: number): number {
  if (tc < 0 || x <= tc) return w0;
  if (x >= tc + ramp) return w1;
  return w0 + ((w1 - w0) * (x - tc)) / ramp;
}

export function runRace(pub: RoundPublic, secret: RoundSecret, raceSeed: number, boost: number[], tuning: Partial<Tuning> = {}): Timeline {
  const tu = { ...DEFAULT_TUNING, ...tuning };
  const rng = makeRng(raceSeed);
  const n = DRIVERS.length;
  const S = pub.track.straight.length;
  const B = pub.laps * S;

  const slot = new Int32Array(n);
  pub.grid.forEach((car, p) => (slot[car] = p));
  const t = new Float64Array(n); // 마지막 통과 시각 (출발 전 0)
  const b = new Int32Array(n); // 지난 경계 수
  const age = new Int32Array(n);
  const out = new Uint8Array(n);
  const done = new Uint8Array(n);
  const stopped = new Uint8Array(n); // 마른 계획 피트를 했나
  const lastAt = new Float64Array(B + 1).fill(-Infinity); // 경계마다 마지막으로 지난 시각
  const lastCar = new Int32Array(B + 1).fill(-1); // 그 차 (추월 때 수비자)
  const tyre: Tyre[] = DRIVERS.map((d) => secret.plan[d.team].start);
  const startTyre = tyre.slice();
  const cross: number[][] = DRIVERS.map(() => []);
  const pits: Timeline['pits'] = [];
  const retires: Timeline['retires'] = [];
  const sc: Timeline['sc'] = [];

  // 날씨
  const w0 = pub.weather === 'rain' ? 0.8 : 0;
  const wet: Timeline['wet'] = [{ t: 0, wetness: w0 }];
  const changes = rng.next() < secret.changeChance;
  const changeLap = rng.int(1, 2);
  let tc = -1, w1 = w0, ramp = 0;
  let scFrom = -1, scTo = -1; // 세이프티카는 한 번에 하나
  const ctx = { straight: 0, wetness: 0, tyre: 'S' as Tyre, tyreAge: 0, condition: 0, boost };

  for (;;) {
    let c = -1;
    for (let i = 0; i < n; i++) if (!out[i] && !done[i] && (c < 0 || t[i] < t[c])) c = i;
    if (c < 0) break;
    const now = t[c];
    if (now >= RACE_SECONDS) { done[c] = 1; continue; }
    const d = DRIVERS[c], team = TEAMS[d.team];
    const k = b[c] % S, lap = Math.floor(b[c] / S);
    let extra = 0;

    if (k === 0 && b[c] > 0) {
      age[c]++;
      if (changes && tc < 0 && lap >= changeLap) {
        tc = now;
        w1 = w0 > 0 ? 0 : 0.8;
        ramp = (w0 > 0 ? 1.5 : 0.75) * LAP_EST;
        // 5초마다 점을 남긴다: 화면은 6초 늦게 그리므로 늘 다음 점을 갖고 있다
        wet.push({ t: tc, wetness: w0 });
        for (let x = WET_STEP; x < ramp; x += WET_STEP) wet.push({ t: tc + x, wetness: Math.round((w0 + ((w1 - w0) * x) / ramp) * 1000) / 1000 });
        wet.push({ t: tc + ramp, wetness: w1 });
      }
      const w = wetness(now, w0, tc, w1, ramp);
      const lapsLeft = pub.laps - lap;
      let want: Tyre | null = null;
      const sw = wetSwitch(d.team);
      if (w > sw.toWet && tyre[c] !== 'W') want = 'W';
      else if (w < sw.toDry && tyre[c] === 'W') want = 'S';
      // 3바퀴라 날씨가 바뀌면 바로 바꾼다 (기다릴 바퀴가 없다)
      let to: Tyre | null = want;
      const pitLap = secret.plan[d.team].pitLap;
      if (!want && !stopped[c] && w < 0.3 && tyre[c] !== 'W' && pitLap !== null && lap >= pitLap) to = 'S';
      if (to && lapsLeft > 0) {
        extra += pitLossOf(d.team, rng.next(), to === 'W' || tyre[c] === 'W') + (rng.next() < 0.03 ? 1.5 : 0);
        if (to !== 'W') stopped[c] = 1;
        tyre[c] = to;
        age[c] = 0;
        pits.push({ car: c, t: now, to, loss: Math.round(extra * 100) / 100 });
      }
    }

    ctx.straight = pub.track.straight[k];
    ctx.wetness = wetness(now, w0, tc, w1, ramp);
    ctx.tyre = tyre[c];
    ctx.tyreAge = age[c];
    ctx.condition = secret.condition[c];
    let seg = paceOf(c, ctx) + rng.normal() * NOISE;
    if (b[c] === 0) seg *= 1 + startPenalty(c, slot[c], S);
    const underSc = now >= scFrom && now < scTo;
    if (underSc) seg = SC_SEG;
    seg += extra;

    // 사고·고장
    const p = incidentChance(c, ctx.wetness, tu.incident);
    if (rng.next() < p) {
      const rt = Math.min(RACE_SECONDS, now + seg * rng.next());
      const crash = rng.next() < 0.6;
      retires.push({ car: c, t: rt, reason: crash ? 'crash' : 'failure' });
      out[c] = 1;
      if (crash && !(rt >= scFrom && rt < scTo) && rng.next() < tu.scChance && rt < RACE_SECONDS) {
        scFrom = rt;
        scTo = Math.min(RACE_SECONDS, rt + LAP_EST * 0.75);
        sc.push({ from: scFrom, to: scTo });
      }
      continue;
    }

    // 앞차와의 관계
    const nb = b[c] + 1;
    let arrive = now + seg;
    const ahead = lastAt[nb];
    if (ahead > -Infinity) {
      if (underSc) arrive = ahead > now + SC_SEG + FREE_PASS ? now + SC_SEG : Math.max(ahead + SC_GAP, now + SC_SEG * 0.6);
      // 앞차보다 1초 넘게 빠르면 앞차는 피트·사고로 느려진 것: 다툼 없이 지나간다
      else if (arrive < ahead + HOLD && arrive > ahead - FREE_PASS) {
        const pass = passChance(c, lastCar[nb] >= 0 ? lastCar[nb] : null, ctx.straight, ahead + HOLD - arrive, tu.passBase);
        if (rng.next() >= pass) arrive = ahead + HOLD;
      }
    }
    if (arrive > RACE_SECONDS) { done[c] = 1; continue; } // 120초에 멈춘다
    if (arrive <= now) arrive = now + 0.01;
    arrive = Math.round(arrive * 1000) / 1000; // 저장 크기를 줄이려고 1/1000초
    t[c] = arrive;
    b[c] = nb;
    cross[c].push(arrive);
    if (arrive > lastAt[nb]) { lastAt[nb] = arrive; lastCar[nb] = c; }
    if (nb === B) done[c] = 1;
  }

  // 순위: 완주(경계 많은 순 → 빠른 순) → 리타이어(오래 달린 순)
  const outT = new Map(retires.map((r) => [r.car, r.t]));
  const finish = DRIVERS.map((_, i) => i).sort((x, y) => {
    const ox = outT.has(x) ? 1 : 0, oy = outT.has(y) ? 1 : 0;
    if (ox !== oy) return ox - oy;
    if (b[x] !== b[y]) return b[y] - b[x];
    if (ox) return outT.get(y)! - outT.get(x)!;
    return t[x] - t[y];
  });

  return { round: pub.round, laps: pub.laps, segs: S, cross, startTyre, pits, retires, sc, wet, finish };
}
