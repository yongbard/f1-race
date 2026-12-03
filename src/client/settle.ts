// 정산 알림: 이전 me.bets 에서 정산 전(payout null)이던 베팅이 숫자가 되면 그 회차를 묶어 알린다.
import type { BetView } from '../shared/protocol';

export function settledNow(prev: BetView[], next: BetView[]): { round: number; staked: number; paid: number } | null {
  const open = new Set(prev.filter((b) => b.payout === null).map((b) => b.id));
  const done = next.filter((b) => open.has(b.id) && b.payout !== null);
  if (!done.length) return null;
  const round = Math.min(...done.map((b) => b.round));
  const mine = done.filter((b) => b.round === round);
  return { round, staked: mine.reduce((s, b) => s + b.stake, 0), paid: mine.reduce((s, b) => s + b.payout!, 0) };
}
