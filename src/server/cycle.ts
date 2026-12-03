// 서버가 다음에 할 일 하나를 정한다. 위에서부터 처음 맞는 규칙.
import { roundAt, roundStart } from '../sim/schedule';

export type Status = 'prepped' | 'ready' | 'raced';
export type Action = { kind: 'prep' | 'odds' | 'race'; round: number };

export function nextAction(now: number, status: Map<number, Status>): { action: Action | null; wakeAt: number } {
  const cur = roundAt(now);
  const go = (kind: Action['kind'], round: number) => ({ action: { kind, round }, wakeAt: now });
  // 1) 지난 회차 중 준비됐지만 경기하지 않은 것 (늦게 깨어났을 때)
  const late = [...status].filter(([n, s]) => n < cur && s !== 'raced').map(([n]) => n).sort((a, b) => a - b);
  if (late.length) return go('race', late[0]);
  // 2) 지금 회차가 없으면 준비
  const sc = status.get(cur);
  if (!sc) return go('prep', cur);
  // 3) 지금 회차 경기
  if (sc !== 'raced') return go('race', cur);
  // 4) 다음 회차 준비, 5) 배당
  const sn = status.get(cur + 1);
  if (!sn) return go('prep', cur + 1);
  if (sn === 'prepped') return go('odds', cur + 1);
  // 6) 쉼
  return { action: null, wakeAt: roundStart(cur + 1) };
}
