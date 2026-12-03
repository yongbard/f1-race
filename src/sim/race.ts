// 경기 시뮬레이션. 구간 단위로, 마지막 통과 시각이 가장 이른 차를 한 구간씩 전진시킨다.
import { makeRng } from './rng';
import { DRIVERS, TEAMS } from './grid';
import { paceOf, type RoundPublic, type RoundSecret, type Tyre } from './round';

export const RACE_SECONDS = 420;
export const GRID_GAP = 0.015; // 출발 칸 하나의 거리 (바퀴 단위)

export interface Timeline {
  round: number;
  laps: number;
  segs: number;
  cross: number[][]; // 차마다 구간 경계 1, 2, … 통과 시각 (경기 시작부터 초)
  startTyre: Tyre[];
  pits: { car: number; t: number; to: Tyre }[]; // t = 피트에 들어간 바퀴 끝 통과 시각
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

export const DEFAULT_TUNING: Tuning = { incident: 0.0017, scChance: 0.5, passBase: 0.15 };

const NOISE = 0.04; // 구간 시간 잡음 (초)
const SC_SEG = 4.2; // 세이프티카 중 구간 시간
const LAP_EST = 25; // 날씨 변화·세이프티카 길이 계산용 바퀴 시간
const HOLD = 0.3; // 추월 실패 때 앞차와의 간격
const SC_GAP = 0.4;
const WET_STEP = 5;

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
  const needSince = new Int32Array(n).fill(-1);
  const stopped = new Uint8Array(n); // 마른 계획 피트를 했나
  const lastAt = new Float64Array(B + 1).fill(-Infinity); // 경계마다 마지막으로 지난 시각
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
  const changeLap = rng.int(3, 11);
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
        ramp = (w0 > 0 ? 4 : 2) * LAP_EST;
        // 5초마다 점을 남긴다: 화면은 6초 늦게 그리므로 늘 다음 점을 갖고 있다
        wet.push({ t: tc, wetness: w0 });
        for (let x = WET_STEP; x < ramp; x += WET_STEP) wet.push({ t: tc + x, wetness: Math.round((w0 + ((w1 - w0) * x) / ramp) * 1000) / 1000 });
        wet.push({ t: tc + ramp, wetness: w1 });
      }
      const w = wetness(now, w0, tc, w1, ramp);
      const lapsLeft = pub.laps - lap;
      let want: Tyre | null = null;
      if (w > 0.5 && tyre[c] !== 'W') want = 'W';
      else if (w < 0.3 && tyre[c] === 'W') want = lapsLeft <= 6 ? 'S' : 'H';
      let to: Tyre | null = null;
      if (want) {
        if (needSince[c] < 0) needSince[c] = lap;
        if (lap - needSince[c] >= Math.round((1 - team.strategist) * 3)) to = want;
      } else {
        needSince[c] = -1;
        if (!stopped[c] && w < 0.3 && tyre[c] !== 'W' && lap >= secret.plan[d.team].pitLap) to = tyre[c] === 'S' ? 'H' : 'S';
      }
      if (to && lapsLeft > 0) {
        extra += 5.5 - team.crew * 2 + rng.next() + (rng.next() < 0.03 ? 3 : 0);
        if (to !== 'W') stopped[c] = 1;
        tyre[c] = to;
        age[c] = 0;
        needSince[c] = -1;
        pits.push({ car: c, t: now, to });
      }
    }

    ctx.straight = pub.track.straight[k];
    ctx.wetness = wetness(now, w0, tc, w1, ramp);
    ctx.tyre = tyre[c];
    ctx.tyreAge = age[c];
    ctx.condition = secret.condition[c];
    let seg = paceOf(c, ctx) + rng.normal() * NOISE;
    if (b[c] === 0) seg *= 1 + slot[c] * GRID_GAP * S;
    const underSc = now >= scFrom && now < scTo;
    if (underSc) seg = SC_SEG;
    seg += extra;

    // 사고·고장
    const p = tu.incident * (1 - d.stability) * (ctx.wetness > 0.3 ? 3 : 1);
    if (rng.next() < p) {
      const rt = Math.min(RACE_SECONDS, now + seg * rng.next());
      const crash = rng.next() < 0.6;
      retires.push({ car: c, t: rt, reason: crash ? 'crash' : 'failure' });
      out[c] = 1;
      if (crash && !(rt >= scFrom && rt < scTo) && rng.next() < tu.scChance && rt < RACE_SECONDS) {
        scFrom = rt;
        scTo = Math.min(RACE_SECONDS, rt + LAP_EST * 1.5);
        sc.push({ from: scFrom, to: scTo });
      }
      continue;
    }

    // 앞차와의 관계
    const nb = b[c] + 1;
    let arrive = now + seg;
    const ahead = lastAt[nb];
    if (ahead > -Infinity) {
      if (underSc) arrive = Math.max(ahead + SC_GAP, now + SC_SEG * 0.6);
      else if (arrive < ahead + HOLD) {
        const pass = tu.passBase + 0.3 * ctx.straight + 0.5 * Math.min(1, ahead + HOLD - arrive);
        if (rng.next() >= pass) arrive = ahead + HOLD;
      }
    }
    if (arrive > RACE_SECONDS) { done[c] = 1; continue; } // 420초에 멈춘다
    if (arrive <= now) arrive = now + 0.01;
    arrive = Math.round(arrive * 1000) / 1000; // 저장 크기를 줄이려고 1/1000초
    t[c] = arrive;
    b[c] = nb;
    cross[c].push(arrive);
    if (arrive > lastAt[nb]) lastAt[nb] = arrive;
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
