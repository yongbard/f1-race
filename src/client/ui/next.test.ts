import { myBetsHtml } from './next';
import type { BetView } from '../../shared/protocol';

const b = (id: number, kind: 'win' | 'top3', car: number, stake: number, odds: number): BetView =>
  ({ id, round: 397, kind, car, other: null, stake, odds, payout: null });

test('다음 경기 내 베팅: 문장, 건 돈, 맞으면 받을 돈, 출발 전에만 취소', () => {
  const mine = [b(7, 'win', 0, 100, 5.2), b(8, 'top3', 4, 50, 1.8)];
  const before = myBetsHtml(mine, 2000, 1000);
  expect(before).toContain('노리스가 1위로 들어온다');
  expect(before).toContain('맞으면 520');
  expect(before).toContain('페르스타펜이 3위 안에 든다');
  expect(before).toContain('data-cancel="7"');
  expect(myBetsHtml(mine, 2000, 2000)).not.toContain('data-cancel');
  expect(myBetsHtml([], 2000, 1000)).toBe('');
});
