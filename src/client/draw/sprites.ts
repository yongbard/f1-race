// 도트 차 그림 (320×192 화면 기준).
type Ctx = CanvasRenderingContext2D;

const TYRE = '#111', TREAD = '#3a3a3a', HUB = '#9a9a9a', CARBON = '#1d1d22', HELMET = '#ffcf3a';

/** 팀 색을 조금 어둡게 (그늘·날개) */
function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function wheel(c: Ctx, x: number, y: number): void {
  c.fillStyle = TYRE; c.fillRect(x, y + 1, 6, 4); c.fillRect(x + 1, y, 4, 6);
  c.fillStyle = TREAD; c.fillRect(x + 1, y + 1, 4, 1);
  c.fillStyle = HUB; c.fillRect(x + 2, y + 2, 2, 2);
}

// 옆모습 (30×10), 오른쪽으로 달린다. x, y 는 왼쪽 위
export function sideCar(c: Ctx, x: number, y: number, color: string): void {
  x |= 0;
  y |= 0;
  const dark = shade(color, 0.6);
  // 뒷날개 (기둥 + 판)
  c.fillStyle = CARBON; c.fillRect(x + 1, y + 1, 1, 4);
  c.fillStyle = dark; c.fillRect(x, y, 4, 2);
  // 몸통: 엔진 덮개 → 사이드포드 → 코
  c.fillStyle = color;
  c.fillRect(x + 3, y + 4, 21, 3);
  c.fillRect(x + 6, y + 3, 9, 1); // 엔진 덮개
  c.fillRect(x + 24, y + 5, 4, 2); // 코
  c.fillStyle = dark; c.fillRect(x + 3, y + 6, 21, 1); // 바닥 그늘
  c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(x + 8, y + 5, 10, 1); // 사이드포드 줄
  // 운전석: 헤일로와 헬멧
  c.fillStyle = CARBON; c.fillRect(x + 14, y + 2, 5, 2);
  c.fillStyle = HELMET; c.fillRect(x + 15, y + 2, 2, 2);
  // 앞날개
  c.fillStyle = dark; c.fillRect(x + 25, y + 7, 5, 1);
  wheel(c, x + 2, y + 4);
  wheel(c, x + 20, y + 4);
}

// 뒷모습, 크기 s (1 = 32×14). cx 는 가운데, by 는 바닥
export function rearCar(c: Ctx, cx: number, by: number, s: number, color: string): void {
  const w = Math.max(6, Math.round(32 * s)), h = Math.max(3, Math.round(14 * s));
  const x = Math.round(cx - w / 2), y = Math.round(by - h);
  const u = (f: number) => Math.max(1, Math.round(f * w)), v = (f: number) => Math.max(1, Math.round(f * h));
  const dark = shade(color, 0.6);
  // 바퀴
  c.fillStyle = TYRE;
  c.fillRect(x, y + v(0.35), u(0.22), h - v(0.35));
  c.fillRect(x + w - u(0.22), y + v(0.35), u(0.22), h - v(0.35));
  if (s >= 0.6) {
    c.fillStyle = TREAD;
    for (let k = y + v(0.45); k < y + h - 1; k += Math.max(2, v(0.18))) { c.fillRect(x + 1, k, u(0.22) - 2, 1); c.fillRect(x + w - u(0.22) + 1, k, u(0.22) - 2, 1); }
  }
  // 몸통과 엔진 덮개
  c.fillStyle = color; c.fillRect(x + u(0.24), y + v(0.3), w - 2 * u(0.24), h - v(0.3));
  c.fillStyle = dark; c.fillRect(x + u(0.4), y + v(0.12), w - 2 * u(0.4), v(0.3));
  // 디퓨저
  c.fillStyle = CARBON; c.fillRect(x + u(0.26), y + h - v(0.22), w - 2 * u(0.26), v(0.22));
  // 뒷날개 (판 + 양쪽 끝판)
  c.fillStyle = CARBON; c.fillRect(x + u(0.08), y, w - 2 * u(0.08), v(0.14));
  c.fillStyle = dark; c.fillRect(x + u(0.08), y, u(0.06), v(0.3)); c.fillRect(x + w - u(0.14), y, u(0.06), v(0.3));
  // 헬멧, 빨간 뒷불
  c.fillStyle = HELMET; c.fillRect(Math.round(cx) - u(0.06), y + v(0.18), u(0.12), v(0.14));
  c.fillStyle = '#ff3b3b'; c.fillRect(Math.round(cx) - u(0.03), y + h - v(0.3), u(0.06), v(0.08));
}
