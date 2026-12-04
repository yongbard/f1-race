// 옆에서 보는 경마식 중계 (320×192). 카메라 차를 오른쪽에 두고 거리 차이로 x 를 정한다.
import { DRIVERS, TEAMS } from '../../sim/grid';
import type { CarState } from '../playback';
import { sideCar } from './sprites';

const W = 320, H = 192;
const PX_PER_LAP = 2560;
const ROAD = 84, LANE0 = 94, LANE = 26, KERB = 168;
const SHIRT = ['#f4a261', '#e76f51', '#2a9d8f', '#e9c46a', '#f1f1f1', '#3b6fb6', '#c94f7c'];
// 관중: 머리 1칸 + 몸 2칸, 세 줄
const crowd = Array.from({ length: 150 }, (_, i) => [(i * 41) % W, 40 + ((i * 7) % 3) * 9 + ((i * 13) % 3), i % SHIRT.length]);
const rain = Array.from({ length: 110 }, (_, i) => [(i * 53) % W, (i * 29) % H]);

export function drawRain(c: CanvasRenderingContext2D, dx: number, dy: number): void {
  c.fillStyle = 'rgba(170,190,220,.7)';
  for (const r of rain) {
    r[0] -= dx;
    r[1] += dy;
    if (r[1] > H) { r[1] = 0; r[0] = (r[0] + 97) % (W + 20); }
    if (r[0] < -5) r[0] += W + 10;
    c.fillRect(r[0] | 0, r[1] | 0, 1, 4);
  }
}

export function drawSide(c: CanvasRenderingContext2D, states: CarState[], wet: number, frame: number, focus: number | null, slow: boolean): void {
  const run = states.filter((s) => !s.retired);
  if (!run.length) return;
  const cam = run.find((s) => s.car === focus) ?? run[0];
  const scroll = (frame * (slow ? 1 : 3)) % 32;
  // 하늘, 지붕, 관중석
  c.fillStyle = wet > 0.3 ? '#4a5560' : '#6d8aa6'; c.fillRect(0, 0, W, 30);
  c.fillStyle = '#7a2e2e'; c.fillRect(0, 28, W, 4);
  c.fillStyle = '#5a2222'; c.fillRect(0, 32, W, 2);
  c.fillStyle = '#34343c'; c.fillRect(0, 34, W, 38);
  c.fillStyle = '#2c2c33';
  for (let y = 43; y < 72; y += 9) c.fillRect(0, y, W, 1); // 계단
  for (const [x, y, k] of crowd) {
    const cheer = ((frame >> 3) + x) % 11 === 0 ? -1 : 0;
    c.fillStyle = '#e8c39e'; c.fillRect(x, y + cheer, 2, 2);
    c.fillStyle = SHIRT[k]; c.fillRect(x, y + 2 + cheer, 2, 3);
  }
  // 광고판
  for (let i = -32; i < W + 32; i += 48) {
    const x = i - ((scroll * 2) % 48);
    c.fillStyle = '#1d3fa8'; c.fillRect(x, 72, 30, 10);
    c.fillStyle = '#fff'; c.fillRect(x + 4, 75, 22, 2); c.fillRect(x + 4, 78, 14, 1);
    c.fillStyle = '#d62828'; c.fillRect(x + 30, 72, 18, 10);
    c.fillStyle = '#ffcf3a'; c.fillRect(x + 34, 75, 10, 4);
  }
  // 길: 아스팔트 결, 차선, 연석, 잔디
  c.fillStyle = wet > 0.3 ? '#3b4046' : '#454a50'; c.fillRect(0, ROAD - 2, W, KERB - ROAD + 2);
  c.fillStyle = wet > 0.3 ? '#353a40' : '#40454b';
  for (let x = -scroll, k = 0; x < W; x += 12, k++) c.fillRect(x + ((k * 5) % 12), ROAD + 4 + ((k * 17) % 70), 2, 1);
  c.fillStyle = '#ddd';
  for (let x = -scroll; x < W; x += 32) { c.fillRect(x, LANE0 + LANE - 6, 16, 2); c.fillRect(x, LANE0 + 2 * LANE - 6, 16, 2); }
  for (let x = -scroll, k = 0; x < W; x += 16, k++) { c.fillStyle = k % 2 ? '#c1121f' : '#fff'; c.fillRect(x, KERB, 16, 5); }
  c.fillStyle = '#2f6b2a'; c.fillRect(0, KERB + 5, W, H - KERB - 5);
  c.fillStyle = '#37792f';
  for (let x = -((scroll * 2) % 24); x < W; x += 24) c.fillRect(x, KERB + 10, 12, 3);
  // 차: 뒤차부터 그려 앞차가 위에
  for (const s of [...run].reverse()) {
    const x = 260 - (cam.dist - s.dist) * PX_PER_LAP;
    if (x < -32 || x > W) continue;
    const y = LANE0 + ((s.pos - 1) % 3) * LANE;
    c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect((x | 0) + 1, y + 10, 30, 2); // 그림자
    sideCar(c, x, y, TEAMS[DRIVERS[s.car].team].color);
    if (!slow) {
      c.fillStyle = 'rgba(200,200,220,.5)';
      for (let k = 0; k < 3; k++) c.fillRect(x - 4 - k * 4 - ((frame + k) % 3), y + 6, 3, 1);
    }
    if (s.car === focus) {
      c.fillStyle = '#ffcf3a';
      c.fillRect((x | 0) + 13, y - 5, 5, 1);
      c.fillRect((x | 0) + 14, y - 4, 3, 1);
      c.fillRect((x | 0) + 15, y - 3, 1, 1);
    }
  }
  if (wet > 0.3) drawRain(c, 1.5, 5);
}
