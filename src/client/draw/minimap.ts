// 위에서 본 미니맵 (240×210): 코스 모양과 모든 차. 내가 건 차는 노란 테두리, 따라가는 차는 노란 네모.
import { DRIVERS, TEAMS } from '../../sim/grid';
import type { Track } from '../../sim/track';
import type { CarState } from '../playback';

const W = 240, H = 210, PAD = 15;
const px = (p: [number, number]): [number, number] => [PAD + p[0] * (W - 2 * PAD), PAD + p[1] * (H - 2 * PAD)];

function pointAt(track: Track, dist: number): [number, number] {
  const n = track.points.length;
  const f = (((dist % 1) + 1) % 1) * n;
  const i = Math.floor(f), u = f - i;
  const a = track.points[i % n], b = track.points[(i + 1) % n];
  return px([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
}

export function drawMinimap(c: CanvasRenderingContext2D, track: Track, states: CarState[], highlight: number | null, mine: Set<number> = new Set()): void {
  c.fillStyle = '#1f3d1a';
  c.fillRect(0, 0, W, H);
  c.lineJoin = 'round';
  c.strokeStyle = '#777';
  c.lineWidth = 14;
  c.strokeStyle = '#5c5c5c';
  c.beginPath();
  track.points.forEach((p, i) => {
    const [x, y] = px(p);
    if (i) c.lineTo(x, y);
    else c.moveTo(x, y);
  });
  c.closePath();
  c.stroke();
  c.strokeStyle = '#7a7a7a';
  c.lineWidth = 10;
  c.beginPath();
  track.points.forEach((p, i) => {
    const [x, y] = px(p);
    if (i) c.lineTo(x, y);
    else c.moveTo(x, y);
  });
  c.closePath();
  c.stroke();
  const [sx, sy] = px(track.points[0]); // 출발선
  c.fillStyle = '#fff';
  c.fillRect((sx | 0) - 1, (sy | 0) - 6, 3, 12);
  for (const s of [...states].reverse()) {
    if (s.retired) continue;
    const [x, y] = pointAt(track, Math.max(0, s.dist));
    c.fillStyle = mine.has(s.car) ? '#ffcf3a' : '#000'; c.fillRect((x | 0) - 5, (y | 0) - 5, 10, 10);
    c.fillStyle = TEAMS[DRIVERS[s.car].team].color; c.fillRect((x | 0) - 4, (y | 0) - 4, 8, 8);
    if (s.car === highlight) {
      c.strokeStyle = '#ffcf3a';
      c.lineWidth = 2;
      c.strokeRect((x | 0) - 8, (y | 0) - 8, 16, 16);
    }
  }
}
