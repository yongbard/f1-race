// 서버 ↔ 화면 메시지.
import type { RoundPublic } from '../sim/round';
import type { Odds } from '../sim/odds';
import type { TimelineSlice } from '../sim/slice';

export const DELAY_MS = 12000; // 화면은 서버 시각보다 이만큼 늦게 그린다 (동기화 간격 + 구간 하나 + 왕복 여유)
export const SYNC_MS = 3000; // 동기화 간격 (웹소켓 메시지 20개 = 요청 1번)

export type ClientMsg = {
  t: 'sync';
  have: number; // 지금 회차에서 받은 upTo, 없으면 -1
  known: number[]; // pub 와 배당(null 아님)을 다 가진 회차
};

export interface RoundView {
  round: number;
  startAt: number;
  pub?: RoundPublic; // known 이면 뺀다
  odds?: Odds | null; // known 이면 뺀다, 계산 중이면 null
  race: TimelineSlice | null;
}

export type ServerMsg = { t: 'state'; now: number; cur: RoundView; next: RoundView | null };
