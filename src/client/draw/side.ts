// 옆에서 보는 경마식 중계 (320×192). 카메라 차를 오른쪽에 두고 거리 차이로 x 를 정한다.
// 줄 4개(lanes.ts)를 쓰고, 추월하는 차는 옆 줄로 비켜 지나간다. 피트에 멈춘 차는 연석 아래 피트 줄에 선다.
import { DRIVERS, TEAMS } from '../../sim/grid';
import type { CarState } from '../playback';
import { sideCar } from './sprites';
import { placeSide, PIT_LANE, PX_PER_LAP, type LaneState } from './lanes';

const W = 320, H = 192;
const ROAD = 84, LANE0 = 86, LANE = 18, KERB = 156, PIT_TOP = 161, PIT_Y = 164, GRASS = 180;
/** 줄 위치(0 ~ 3 길, 4 피트, 사이 값은 옮기는 중) → 차 그림 y */
const rowY = (y: number) => (y <= PIT_LANE - 1 ? LANE0 + y * LANE : LANE0 + (PIT_LANE - 1) * LANE + (y - (PIT_LANE - 1)) * (PIT_Y - LANE0 - (PIT_LANE - 1) * LANE));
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

/** 체크무늬 (w×h, 칸 크기 k) */
export function checker(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, k: number): void {
  for (let j = 0; j * k < h; j++)
    for (let i = 0; i * k < w; i++) {
      c.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4';
      c.fillRect((x + i * k) | 0, (y + j * k) | 0, Math.min(k, w - i * k), Math.min(k, h - j * k));
    }
}

/** 화면 가운데 위 큰 글 띠 (우승자) */
export function drawBanner(c: CanvasRenderingContext2D, text: string): void {
  c.font = '16px Galmuri11, monospace';
  const w = c.measureText(text).width + 28;
  c.fillStyle = 'rgba(0,0,0,.75)'; c.fillRect((W - w) / 2, 36, w, 28);
  checker(c, (W - w) / 2, 36, 8, 28, 4); checker(c, (W + w) / 2 - 8, 36, 8, 28, 4);
  c.fillStyle = '#ffcf3a'; c.fillText(text, (W - w) / 2 + 14, 56);
}

export function drawSide(c: CanvasRenderingContext2D, states: CarState[], lanes: Map<number, LaneState>, wet: number, frame: number, focus: number | null, slow: boolean, finishDist: number): void {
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
  // 길: 아스팔트 결, 차선 4개, 연석, 피트 줄, 잔디
  c.fillStyle = wet > 0.3 ? '#3b4046' : '#454a50'; c.fillRect(0, ROAD - 2, W, KERB - ROAD + 2);
  c.fillStyle = wet > 0.3 ? '#353a40' : '#40454b';
  for (let x = -scroll, k = 0; x < W; x += 12, k++) c.fillRect(x + ((k * 5) % 12), ROAD + 4 + ((k * 17) % 66), 2, 1);
  c.fillStyle = '#ddd';
  for (let x = -scroll; x < W; x += 32) for (let k = 1; k < PIT_LANE; k++) c.fillRect(x, LANE0 + k * LANE - 4, 16, 1);
  for (let x = -scroll, k = 0; x < W; x += 16, k++) { c.fillStyle = k % 2 ? '#c1121f' : '#fff'; c.fillRect(x, KERB, 16, 5); }
  c.fillStyle = '#34373c'; c.fillRect(0, PIT_TOP, W, GRASS - PIT_TOP); // 피트 줄
  c.fillStyle = '#e9c46a';
  for (let x = -scroll; x < W; x += 32) c.fillRect(x, PIT_TOP, 20, 1);
  c.fillStyle = '#2f6b2a'; c.fillRect(0, GRASS, W, H - GRASS);
  c.fillStyle = '#37792f';
  for (let x = -((scroll * 2) % 24); x < W; x += 24) c.fillRect(x, GRASS + 4, 12, 3);
  // 결승 직전에는 카메라 차를 왼쪽으로 옮겨 결승선이 미리 보이게 (1초쯤에 걸쳐 부드럽게)
  const camX = 260 - 90 * Math.min(1, Math.max(0, (cam.dist - (finishDist - 0.06)) / 0.03));
  // 결승선과 깃발 (마지막 바퀴 끝)
  const fx = camX - (cam.dist - finishDist) * PX_PER_LAP;
  if (fx > -10 && fx < W) {
    checker(c, fx, ROAD - 2, 8, KERB + 5 - ROAD + 2, 4);
    c.fillStyle = '#ddd'; c.fillRect((fx | 0) + 3, 52, 1, 30); // 깃대
    const wave = (frame >> 2) % 2;
    checker(c, fx + 4, 52 + wave, 14, 9, 3);
  }
  // 차: 위 줄부터, 같은 줄은 뒤차부터 그려 아래·앞차가 위에
  const byCar = new Map(run.map((s) => [s.car, s]));
  const shown = placeSide(run, lanes, cam.dist, camX).sort((a, b) => a.y - b.y || a.x - b.x);
  c.font = '11px Galmuri11, monospace';
  for (const p of shown) {
    const s = byCar.get(p.car)!, x = p.x;
    if (x < -32 || x > W) continue;
    const y = Math.round(rowY(p.y));
    c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect((x | 0) + 1, y + 10, 30, 2); // 그림자
    sideCar(c, x, y, TEAMS[DRIVERS[s.car].team].color);
    if (s.inPit && s.pitLeft !== null) {
      const label = `피트 ${s.pitLeft.toFixed(1)}초`;
      c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect((x | 0) + 32, y, c.measureText(label).width + 6, 13);
      c.fillStyle = '#ffcf3a'; c.fillText(label, (x | 0) + 35, y + 10);
    }
    if (!slow && !s.inPit) {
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
