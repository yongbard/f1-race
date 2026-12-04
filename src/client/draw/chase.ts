// 뒤에서 따라가기 (320×192, 옛 오락실식): 카메라 차 뒤에서, 3초 안의 앞차 셋까지. 앞차는 시간 차로 원근을 계산한다.
import { DRIVERS, TEAMS } from '../../sim/grid';
import type { Track } from '../../sim/track';
import type { CarState } from '../playback';
import { rearCar } from './sprites';
import { drawRain } from './side';

const W = 320, H = 192, HZ = 76;
export const OWN_SCALE = 2.4; // 내 차 크기 (rearCar 의 s)
const LAP_SEC = 34; // 한 바퀴 시간 (거리 차이 → 시간 차이)
const NEAR = 0.6; // 이만큼 앞이면 내 차의 절반보다 조금 크게
const FAR = 3; // 이보다 멀면 그리지 않는다
let curve = 0, pos = 0;

/** 앞차까지 시간 차(초) → 화면 깊이(0 = 지평선, 1 = 내 차 자리)와 크기. 가까울수록 크고 아래 */
export function aheadPlace(gapSec: number): { depth: number; scale: number } | null {
  if (gapSec < 0 || gapSec > FAR) return null;
  const k = 1 / (1 + gapSec / NEAR);
  return { depth: 0.92 * k, scale: OWN_SCALE * k };
}

export function drawChase(c: CanvasRenderingContext2D, track: Track, states: CarState[], focus: number, wet: number, frame: number): void {
  const me = states.find((s) => s.car === focus);
  if (!me) return;
  const segs = track.straight.length;
  const k = Math.floor((((me.dist % 1) + 1) % 1) * segs);
  const target = (1 - track.straight[k]) * (k % 2 ? 1 : -1) * 1.4;
  curve += (target - curve) * 0.03;
  if (!me.retired && !me.finished) pos += 0.6;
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
  // 앞차: 먼 것부터 그려 가까운 차가 위에
  const ahead = states
    .filter((s) => !s.retired && s.car !== me.car && s.dist > me.dist)
    .map((s) => ({ s, at: aheadPlace((s.dist - me.dist) * LAP_SEC) }))
    .filter((a) => a.at)
    .sort((a, b) => b.s.dist - a.s.dist)
    .slice(-3);
  ahead.forEach(({ s, at }, i) => {
    const r = rows[Math.min(rows.length - 1, (at!.depth * (rows.length - 1)) | 0)];
    const lane = [-0.35, 0.3, 0][i % 3] * r[3];
    rearCar(c, r[2] + lane, r[0], at!.scale, TEAMS[DRIVERS[s.car].team].color);
  });
  rearCar(c, W / 2 + Math.sin(frame / 20) * 2, H - 4, OWN_SCALE, TEAMS[DRIVERS[me.car].team].color);
  if (wetRoad) drawRain(c, 1, 5);
  // 이름표
  const gap = me.gap ? `  +${me.gap.toFixed(1)}초` : '';
  c.font = '11px Galmuri11, monospace';
  const label = `${DRIVERS[me.car].ko}  ${me.pos}위${gap}`;
  c.fillStyle = 'rgba(0,0,0,.6)';
  c.fillRect(4, 4, c.measureText(label).width + 10, 16);
  c.fillStyle = '#fff';
  c.fillText(label, 9, 16);
}
