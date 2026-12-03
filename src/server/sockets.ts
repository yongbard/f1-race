// 웹소켓 사용자 정보와 동시 접속 상한. 무료 요청 한도(하루 100,000) 때문에 소켓 수를 묶는다.
import type { BetError } from '../shared/economy';

export const MAX_SOCKETS = 30;
export const FULL_CODE = 4000;

/** 소켓에 붙여 두는 값 (serializeAttachment, 패독이 잠들어도 남음) */
export interface Att { uid: string | null; name: string | null; exp: number; at: number }

/** 상한을 넘으면 닫을 소켓의 위치: 가장 오래된 비회원, 비회원이 없으면 마지막(새로 온 것) */
export function pickEvict(list: { guest: boolean; at: number }[], max: number): number | null {
  if (list.length <= max) return null;
  let pick = -1;
  list.forEach((s, i) => {
    if (s.guest && (pick < 0 || s.at < list[pick].at)) pick = i;
  });
  return pick >= 0 ? pick : list.length - 1;
}

/** 베팅을 받을 수 있는 소켓인가 */
export function betGate(a: Att, now: number): Extract<BetError, 'login' | 'auth'> | null {
  if (!a.uid) return 'login';
  return a.exp <= now ? 'auth' : null;
}
