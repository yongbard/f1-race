// 서버가 다음에 할 일 하나를 정한다. 위에서부터 처음 맞는 규칙.
import { roundAt, roundStart } from '../sim/schedule';
import { HOURS_PER_SEASON, SETTLE_MS, hourAt, hourStartMs, seasonOf } from '../shared/economy';
import { ROUNDS_PER_HOUR } from '../shared/spend';

export type Status = 'prepped' | 'ready' | 'raced' | 'settled';
export type Action =
  | { kind: 'prep' | 'odds' | 'race' | 'settle'; round: number }
  | { kind: 'grant'; hour: number }
  | { kind: 'close'; season: number }
  | { kind: 'payhour'; hour: number };

export interface World {
  status: Map<number, Status>; // 지금 회차부터 + 정산 안 된 회차
  grantedHour: number; // 여기까지 매시간 돈을 줬다
  closedSeason: number; // 여기까지 시즌을 마감했다
  paidHour: number; // 여기까지 1시간 후원을 정산했다
}

const unraced = (s: Status | undefined) => s === 'prepped' || s === 'ready';

export function nextAction(now: number, w: World): { action: Action | null; wakeAt: number } {
  const cur = roundAt(now);
  const go = (action: Action) => ({ action, wakeAt: now });
  const rows = [...w.status].sort((a, b) => a[0] - b[0]);
  // 1) 지난 회차 중 준비됐지만 경기하지 않은 것 (늦게 깨어났을 때)
  const late = rows.find(([n, s]) => n < cur && unraced(s));
  if (late) return go({ kind: 'race', round: late[0] });
  // 2) 지금 회차 준비, 경기
  const sc = w.status.get(cur);
  if (!sc) return go({ kind: 'prep', round: cur });
  if (unraced(sc)) return go({ kind: 'race', round: cur });
  // 3) 결승선이 화면에 나온 뒤 정산
  const due = rows.find(([n, s]) => s === 'raced' && now >= roundStart(n) + SETTLE_MS);
  if (due) return go({ kind: 'settle', round: due[0] });
  // 4) 매시간 지급: 닫히지 않은 가장 오래된 시즌의 마지막 시간까지
  const target = Math.min(hourAt(now), (w.closedSeason + 2) * HOURS_PER_SEASON - 1);
  if (w.grantedHour < target) return go({ kind: 'grant', hour: target });
  // 5) 시즌 마감
  if (w.closedSeason < seasonOf(cur) - 1) return go({ kind: 'close', season: w.closedSeason + 1 });
  // 5b) 1시간 후원 정산: 그 시간 마지막 회차가 지나고 정산까지 끝난 뒤 (마감 뒤라서 자정 정산 돈은 초기화 뒤에 들어간다)
  const ph = w.paidHour + 1, last = (ph + 1) * ROUNDS_PER_HOUR - 1;
  if (last < cur && !w.status.has(last)) return go({ kind: 'payhour', hour: ph });
  // 6) 다음 회차 준비, 배당
  const sn = w.status.get(cur + 1);
  if (!sn) return go({ kind: 'prep', round: cur + 1 });
  if (sn === 'prepped') return go({ kind: 'odds', round: cur + 1 });
  // 7) 쉼: 다음 회차 출발, 다음 정시, 정산 기다리는 회차 중 이른 때
  let wakeAt = Math.min(roundStart(cur + 1), hourStartMs(hourAt(now) + 1));
  for (const [n, s] of rows) if (s === 'raced') wakeAt = Math.min(wakeAt, roundStart(n) + SETTLE_MS);
  return { action: null, wakeAt };
}
