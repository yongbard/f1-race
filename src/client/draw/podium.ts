// 경기 뒤 시상대 (320×192): 왼쪽부터 2·1·3위 단상 위에 도트 차와 선수 이름.
import { DRIVERS, TEAMS } from '../../sim/grid';
import { sideCar } from './sprites';

const W = 320, H = 192;
// 왼쪽부터 2위, 1위, 3위
const STEPS = [
  { place: 1, x: 96, h: 54, color: '#aab' },
  { place: 0, x: 160, h: 70, color: '#c9a227' },
  { place: 2, x: 224, h: 42, color: '#a0663a' },
];
const CONFETTI = Array.from({ length: 70 }, (_, i) => [(i * 47) % W, (i * 31) % 110, i % 4]);
const PAPER = ['#ffcf3a', '#e10600', '#fff', '#27f4d2'];

export function drawPodium(c: CanvasRenderingContext2D, finish: number[], frame: number): void {
  c.fillStyle = '#1b1b24'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#2a2a36'; c.fillRect(0, 112, W, 80);
  for (const [x, y, k] of CONFETTI) {
    c.fillStyle = PAPER[k];
    c.fillRect(x, (y + frame) % 120, 2, 3);
  }
  c.textAlign = 'center';
  for (const s of STEPS) {
    const top = 176 - s.h;
    c.fillStyle = s.color;
    c.fillRect(s.x - 30, top, 60, s.h);
    c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(s.x - 30, top + s.h - 4, 60, 4);
    c.fillStyle = '#111';
    c.font = '16px Galmuri11, monospace';
    c.fillText(String(s.place + 1), s.x, top + 22);
    const car = finish[s.place];
    if (car === undefined) continue;
    sideCar(c, s.x - 15, top - 12, TEAMS[DRIVERS[car].team].color);
    c.fillStyle = '#fff';
    c.font = '11px Galmuri11, monospace';
    c.fillText(DRIVERS[car].ko, s.x, top - 18);
  }
  c.textAlign = 'left';
}
