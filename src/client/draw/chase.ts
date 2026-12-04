// 뒤에서 따라가기 (320×192, 옛 오락실식): 카메라 차 뒤에서, 6초 안의 앞차 모두(3초 밖은 흐리게). 앞차는 시간 차로 원근을,
// 좌우 자리는 옆 화면과 같은 줄(lanes.ts)로 정한다. 막 지나친 차·나를 지나가는 차는 옆에 크게 그린다.
import { DRIVERS, TEAMS } from '../../sim/grid';
import type { Track } from '../../sim/track';
import type { CarState } from '../playback';
import { rearCar } from './sprites';
import { drawRain, checker } from './side';
import { PIT_LANE, type LaneState } from './lanes';

const W = 320, H = 192, HZ = 76;
export const OWN_SCALE = 2.4; // 내 차 크기 (rearCar 의 s)
const LAP_SEC = 34; // 한 바퀴 시간 (거리 차이 → 시간 차이)
const NEAR = 0.6; // 이만큼 앞이면 내 차의 절반보다 조금 크게
const CLEAR = 3; // 이 안은 또렷하게
const FAR = 6; // 이보다 멀면 그리지 않는다 (3 ~ 6초는 점점 흐리게: 갑자기 나타나지 않게)
const BEHIND = 0.4; // 이만큼 뒤까지는 옆에 크게 그린다
let curve = 0, pos = 0;

/** 앞차까지 시간 차(초) → 화면 깊이(0 = 지평선, 1 = 내 차 자리)와 크기. 가까울수록 크고 아래 */
export function aheadPlace(gapSec: number): { depth: number; scale: number; alpha: number } | null {
  if (gapSec < 0 || gapSec > FAR) return null;
  const k = 1 / (1 + gapSec / NEAR);
  return { depth: 0.92 * k, scale: OWN_SCALE * k, alpha: gapSec <= CLEAR ? 1 : (FAR - gapSec) / (FAR - CLEAR) };
}

/** 뒤 차(시간 차, 초) → 화면 아래 깊이(1 = 내 차 자리, 클수록 화면 밖)와 크기. 0.4초 넘으면 null */
export function behindPlace(gapSec: number): { depth: number; scale: number } | null {
  if (gapSec < 0 || gapSec > BEHIND) return null;
  return { depth: 1 + gapSec * 0.5, scale: OWN_SCALE * (1.1 + gapSec) };
}

/** 줄 차이 → 좌우 자리 (half = 그 깊이의 길 반폭). 피트 줄로 가는 차는 null */
export function laneX(laneY: number, myY: number, half: number): number | null {
  if (laneY > PIT_LANE - 0.5) return null;
  return (laneY - myY) * 0.42 * half;
}

export function drawChase(c: CanvasRenderingContext2D, track: Track, states: CarState[], lanes: Map<number, LaneState>, focus: number, wet: number, frame: number, finishDist: number): void {
  const me = states.find((s) => s.car === focus);
  if (!me) return;
  const segs = track.straight.length;
  const k = Math.floor((((me.dist % 1) + 1) % 1) * segs);
  const target = (1 - track.straight[k]) * (k % 2 ? 1 : -1) * 1.4;
  curve += (target - curve) * 0.03;
  if (!me.retired && !me.finished && !me.inPit) pos += 0.6; // 피트에 서 있으면 길도 멈춘다
  const wetRoad = wet > 0.3;
  // 하늘과 먼 산
  c.fillStyle = wetRoad ? '#4a5560' : '#6d8aa6';
  c.fillRect(0, 0, W, HZ);
  c.fillStyle = wetRoad ? '#56626e' : '#86a2bd';
  c.fillRect(0, 0, W, 24);
  c.fillStyle = '#3e4b57';
  for (let x = 0; x < W; x++) {
    const m = 12 + Math.sin((x + curve * 30) / 14) * 6 + Math.sin((x + curve * 30) / 5) * 2;
    c.fillRect(x, HZ - m, 1, m);
  }
  // 길: 줄마다 원근 (p = 0 지평선 → 1 화면 아래)
  const rows: [number, number, number, number][] = [];
  for (let y = HZ; y < H; y++) {
    const p = (y - HZ) / (H - HZ), z = 1 / (p + 0.02), half = 8 + p * 150, cx = W / 2 + curve * Math.pow(1 - p, 2) * 95;
    const band = Math.floor(z * 2 + pos) % 2;
    c.fillStyle = band ? '#2f6b2a' : '#37792f'; c.fillRect(0, y, W, 1);
    c.fillStyle = band ? '#c1121f' : '#eee'; c.fillRect((cx - half - p * 11) | 0, y, ((half + p * 11) * 2) | 0, 1);
    c.fillStyle = wetRoad ? (band ? '#3b4046' : '#41464c') : band ? '#454a50' : '#4c5157';
    c.fillRect((cx - half) | 0, y, (half * 2) | 0, 1);
    if (band) { c.fillStyle = '#d8d8d8'; c.fillRect((cx - p * 2) | 0, y, Math.max(1, (p * 4) | 0), 1); } // 가운데 점선
    rows.push([y, p, cx, half]);
  }
  // 결승선: 남은 거리를 시간으로 바꿔 앞차처럼 원근
  const fin = aheadPlace((finishDist - me.dist) * LAP_SEC);
  if (fin && me.dist < finishDist) {
    const r = rows[Math.min(rows.length - 1, (fin.depth * (rows.length - 1)) | 0)];
    const h = Math.max(2, Math.round(fin.scale * 3));
    c.globalAlpha = fin.alpha;
    checker(c, r[2] - r[3], r[0] - h, r[3] * 2, h, Math.max(1, h / 2));
    c.globalAlpha = 1;
  }
  // 다른 차: 먼 것부터 그려 가까운 차가 위에. 내 차(깊이 1)도 같은 순서에 끼워 막 지나친 차는 내 차 위에 그린다
  const myY = lanes.get(me.car)?.y ?? 1.5;
  const others = states
    .filter((s) => !s.retired && s.car !== me.car)
    .map((s) => {
      const gap = (s.dist - me.dist) * LAP_SEC;
      const a = gap >= 0 ? aheadPlace(gap) : behindPlace(-gap);
      return a ? { s, depth: a.depth, scale: a.scale, alpha: 'alpha' in a ? (a.alpha as number) : 1, laneY: lanes.get(s.car)?.y ?? myY } : null;
    })
    .filter((o) => o !== null)
    .sort((a, b) => a!.depth - b!.depth);
  let meDrawn = false;
  const drawMe = () => { rearCar(c, W / 2 + Math.sin(frame / 20) * 2, H - 4, OWN_SCALE, TEAMS[DRIVERS[me.car].team].color); meDrawn = true; };
  for (const o of others) {
    if (!meDrawn && o!.depth >= 1) drawMe();
    let x: number | null, y: number;
    if (o!.depth < 1) {
      const r = rows[Math.min(rows.length - 1, (o!.depth * (rows.length - 1)) | 0)];
      x = laneX(o!.laneY, myY, r[3]);
      if (x === null) continue;
      x += r[2];
      y = r[0];
    } else {
      x = laneX(o!.laneY, myY, 280); // 옆 차는 내 차와 겹치지 않게 멀찍이 (한 줄 차이 약 118px)
      if (x === null || Math.abs(x) < 30) continue; // 같은 줄 뒤차는 내 차에 가려 안 보인다
      x += W / 2;
      y = H - 4 + (o!.depth - 1) * 160;
    }
    c.globalAlpha = o!.alpha;
    rearCar(c, x, y, o!.scale, TEAMS[DRIVERS[o!.s.car].team].color);
    c.globalAlpha = 1;
  }
  if (!meDrawn) drawMe();
  if (wetRoad) drawRain(c, 1, 5);
  // 이름표
  const gap = me.gap ? `  +${me.gap.toFixed(1)}초` : '';
  c.font = '11px Galmuri11, monospace';
  if (me.inPit && me.pitLeft !== null) {
    const t = `피트 스톱 ${me.pitLeft.toFixed(1)}초`;
    const w = c.measureText(t).width + 16;
    c.fillStyle = 'rgba(0,0,0,.7)'; c.fillRect((W - w) / 2, 70, w, 20);
    c.fillStyle = '#ffcf3a'; c.fillText(t, (W - w) / 2 + 8, 84);
  }
  const label = `${DRIVERS[me.car].ko}  ${me.pos}위${gap}`;
  c.fillStyle = 'rgba(0,0,0,.6)';
  c.fillRect(4, 4, c.measureText(label).width + 10, 16);
  c.fillStyle = '#fff';
  c.fillText(label, 9, 16);
}
