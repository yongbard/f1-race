// 뒤에서 따라가기 (200×120, 옛 오락실식): 카메라 차 뒤에서, 앞의 차 둘까지.
import { DRIVERS, TEAMS } from '../../sim/grid';
import type { Track } from '../../sim/track';
import type { CarState } from '../playback';
import { rearCar } from './sprites';
import { drawRain } from './side';

const W = 200, H = 120, HZ = 48;
let curve = 0, pos = 0;

export function drawChase(c: CanvasRenderingContext2D, track: Track, states: CarState[], focus: number, wet: number, frame: number): void {
  const me = states.find((s) => s.car === focus);
  if (!me) return;
  const segs = track.straight.length;
  const k = Math.floor((((me.dist % 1) + 1) % 1) * segs);
  const target = (1 - track.straight[k]) * (k % 2 ? 1 : -1) * 1.4;
  curve += (target - curve) * 0.03;
  if (!me.retired && !me.finished) pos += 0.6;
  const wetRoad = wet > 0.3;
  c.fillStyle = wetRoad ? '#4a5560' : '#5c6b7a';
  c.fillRect(0, 0, W, HZ);
  c.fillStyle = '#45525e';
  for (let x = 0; x < W; x++) {
    const m = 8 + Math.sin((x + curve * 20) / 9) * 4;
    c.fillRect(x, HZ - m, 1, m);
  }
  const rows: [number, number, number, number][] = [];
  for (let y = HZ; y < H; y++) {
    const p = (y - HZ) / (H - HZ), z = 1 / (p + 0.02), half = 5 + p * 96, cx = W / 2 + curve * Math.pow(1 - p, 2) * 60;
    const band = Math.floor(z * 2 + pos) % 2;
    c.fillStyle = band ? '#2f6b2a' : '#37792f'; c.fillRect(0, y, W, 1);
    c.fillStyle = band ? '#c1121f' : '#eee'; c.fillRect((cx - half - p * 7) | 0, y, ((half + p * 7) * 2) | 0, 1);
    c.fillStyle = wetRoad ? (band ? '#3b4046' : '#41464c') : band ? '#454a50' : '#4c5157';
    c.fillRect((cx - half) | 0, y, (half * 2) | 0, 1);
    rows.push([y, p, cx, half]);
  }
  // 앞의 차 둘: 거리 차이를 깊이로
  const ahead = states
    .filter((s) => !s.retired && s.dist > me.dist && s.dist - me.dist < 0.06)
    .sort((a, b) => b.dist - a.dist)
    .slice(-2);
  ahead.forEach((s, i) => {
    const p = Math.max(0.05, Math.min(0.85, 0.85 - (s.dist - me.dist) * 14));
    const r = rows[(p * (rows.length - 1)) | 0];
    rearCar(c, r[2] + (i ? 0.4 : -0.3) * r[3], r[0], r[1] * 1.1, TEAMS[DRIVERS[s.car].team].color);
  });
  rearCar(c, W / 2 + Math.sin(frame / 20) * 2, H - 4, 2.6, TEAMS[DRIVERS[me.car].team].color);
  if (wetRoad) drawRain(c, 1, 5);
  c.fillStyle = 'rgba(0,0,0,.55)';
  c.fillRect(2, 2, 70, 9);
  c.fillStyle = '#fff';
  c.font = '7px monospace';
  const gap = me.gap ? '  +' + me.gap.toFixed(1) : '';
  c.fillText(DRIVERS[me.car].code + '  P' + me.pos + gap, 5, 9);
}
