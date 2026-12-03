// 경기 뒤 시상대 (200×120): 왼쪽부터 2·1·3위 단상 위에 도트 차와 약칭.
import { DRIVERS, TEAMS } from '../../sim/grid';
import { sideCar } from './sprites';

const W = 200, H = 120;
// 왼쪽부터 2위, 1위, 3위
const STEPS = [
  { place: 1, x: 60, h: 34, color: '#aab' },
  { place: 0, x: 100, h: 44, color: '#c9a227' },
  { place: 2, x: 140, h: 26, color: '#a0663a' },
];
const CONFETTI = Array.from({ length: 40 }, (_, i) => [(i * 47) % W, (i * 31) % 70, i % 4]);
const PAPER = ['#ffd166', '#e10600', '#fff', '#27f4d2'];

export function drawPodium(c: CanvasRenderingContext2D, finish: number[], frame: number): void {
  c.fillStyle = '#1b1b24'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#2a2a36'; c.fillRect(0, 70, W, 50);
  for (const [x, y, k] of CONFETTI) {
    c.fillStyle = PAPER[k];
    c.fillRect(x, (y + frame) % 80, 1, 2);
  }
  c.font = '7px monospace';
  c.textAlign = 'center';
  for (const s of STEPS) {
    const top = 110 - s.h;
    c.fillStyle = s.color;
    c.fillRect(s.x - 18, top, 36, s.h);
    c.fillStyle = '#111';
    c.fillText(String(s.place + 1), s.x, top + 12);
    const car = finish[s.place];
    if (car === undefined) continue;
    sideCar(c, s.x - 8, top - 8, TEAMS[DRIVERS[car].team].color);
    c.fillStyle = '#fff';
    c.fillText(DRIVERS[car].code, s.x, top - 12);
  }
  c.textAlign = 'left';
}
