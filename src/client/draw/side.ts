// 옆에서 보는 경마식 중계 (200×120). 카메라 차를 오른쪽에 두고 거리 차이로 x 를 정한다.
import { DRIVERS, TEAMS } from '../../sim/grid';
import type { CarState } from '../playback';
import { sideCar } from './sprites';

const W = 200, H = 120;
const PX_PER_LAP = 1600;
const CROWD = ['#f4a261', '#e76f51', '#2a9d8f', '#e9c46a', '#fff', '#264653'];
const crowd = Array.from({ length: 200 }, (_, i) => [(i * 37) % W, 26 + ((i * 13) % 18), i % CROWD.length]);
const rain = Array.from({ length: 70 }, (_, i) => [(i * 53) % W, (i * 29) % H]);

export function drawRain(c: CanvasRenderingContext2D, dx: number, dy: number): void {
  c.fillStyle = 'rgba(170,190,220,.7)';
  for (const r of rain) {
    r[0] -= dx;
    r[1] += dy;
    if (r[1] > H) { r[1] = 0; r[0] = (r[0] + 97) % (W + 20); }
    if (r[0] < -5) r[0] += W + 10;
    c.fillRect(r[0] | 0, r[1] | 0, 1, 3);
  }
}

export function drawSide(c: CanvasRenderingContext2D, states: CarState[], wet: number, frame: number, focus: number | null, slow: boolean): void {
  const run = states.filter((s) => !s.retired);
  if (!run.length) return;
  const cam = run.find((s) => s.car === focus) ?? run[0];
  const scroll = (frame * (slow ? 1 : 3)) % 16;
  // 하늘, 관중석
  c.fillStyle = wet > 0.3 ? '#4a5560' : '#5c6b7a'; c.fillRect(0, 0, W, 20);
  c.fillStyle = '#3d3d45'; c.fillRect(0, 20, W, 28);
  for (const [x, y, k] of crowd) {
    c.fillStyle = ((frame >> 3) + x) % 9 === 0 ? '#fff' : CROWD[k];
    c.fillRect(x, y, 1, 1);
  }
  c.fillStyle = '#7a2e2e'; c.fillRect(0, 18, W, 3);
  // 광고판
  for (let i = -16; i < W + 16; i += 32) {
    const x = i - ((scroll * 2) % 32);
    c.fillStyle = '#1d3fa8'; c.fillRect(x, 48, 20, 6);
    c.fillStyle = '#fff'; c.fillRect(x + 3, 50, 14, 2);
    c.fillStyle = '#d62828'; c.fillRect(x + 20, 48, 12, 6);
  }
  // 길
  c.fillStyle = wet > 0.3 ? '#3b4046' : '#454a50'; c.fillRect(0, 54, W, 48);
  c.fillStyle = '#ddd';
  for (let x = -scroll; x < W; x += 16) { c.fillRect(x, 70, 8, 1); c.fillRect(x, 86, 8, 1); }
  for (let x = -scroll, k = 0; x < W; x += 8, k++) { c.fillStyle = k % 2 ? '#c1121f' : '#fff'; c.fillRect(x, 102, 8, 3); }
  c.fillStyle = '#2f6b2a'; c.fillRect(0, 105, W, 15);
  // 차: 뒤차부터 그려 앞차가 위에
  for (const s of [...run].reverse()) {
    const x = 160 - (cam.dist - s.dist) * PX_PER_LAP;
    if (x < -20 || x > W) continue;
    const y = 58 + ((s.pos - 1) % 3) * 16;
    sideCar(c, x, y, TEAMS[DRIVERS[s.car].team].color);
    if (!slow) {
      c.fillStyle = 'rgba(200,200,220,.5)';
      for (let k = 0; k < 3; k++) c.fillRect(x - 3 - k * 3 - ((frame + k) % 3), y + 5, 2, 1);
    }
    if (s.car === focus) {
      c.fillStyle = '#ffd166';
      c.fillRect((x | 0) + 6, y - 3, 3, 1);
      c.fillRect((x | 0) + 7, y - 2, 1, 1);
    }
  }
  if (wet > 0.3) drawRain(c, 1.5, 4);
}
