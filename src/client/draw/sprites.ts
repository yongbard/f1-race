// 도트 차 그림.
type Ctx = CanvasRenderingContext2D;

// 옆모습 (16×6), 오른쪽으로 달린다
export function sideCar(c: Ctx, x: number, y: number, color: string): void {
  x |= 0;
  y |= 0;
  c.fillStyle = '#222'; c.fillRect(x, y, 2, 3);
  c.fillStyle = color; c.fillRect(x + 2, y + 2, 12, 2); c.fillRect(x + 14, y + 3, 2, 1);
  c.fillStyle = '#222'; c.fillRect(x + 14, y + 4, 3, 1); c.fillRect(x + 6, y + 1, 3, 1);
  c.fillStyle = '#ffd166'; c.fillRect(x + 7, y + 1, 1, 1);
  c.fillStyle = '#000'; c.fillRect(x + 2, y + 3, 3, 3); c.fillRect(x + 11, y + 3, 3, 3);
  c.fillStyle = '#888'; c.fillRect(x + 3, y + 4, 1, 1); c.fillRect(x + 12, y + 4, 1, 1);
}

// 뒷모습, 크기 s (1 = 24×10)
export function rearCar(c: Ctx, cx: number, by: number, s: number, color: string): void {
  const w = Math.max(4, Math.round(24 * s)), h = Math.max(2, Math.round(10 * s));
  const x = Math.round(cx - w / 2), y = Math.round(by - h);
  const ww = Math.max(1, (w * 0.22) | 0), hy = (h * 0.4) | 0;
  const side = (w * 0.25) | 0, top = (h * 0.3) | 0;
  c.fillStyle = '#000'; c.fillRect(x, y + hy, ww, h - hy); c.fillRect(x + w - ww, y + hy, ww, h - hy);
  c.fillStyle = color; c.fillRect(x + side, y + top, w - 2 * side, h - top);
  c.fillStyle = '#222'; c.fillRect(x + ((w * 0.1) | 0), y, w - 2 * ((w * 0.1) | 0), Math.max(1, (h * 0.2) | 0));
  c.fillStyle = '#ffd166';
  c.fillRect(Math.round(cx) - Math.max(1, (w * 0.06) | 0), y + top, Math.max(1, (w * 0.12) | 0), Math.max(1, (h * 0.15) | 0));
}
