// 서버 ↔ 화면 메시지.
import type { RoundPublic, Tyre } from '../sim/round';
import type { IntelWhat } from './spend';
import type { Odds } from '../sim/odds';
import type { TimelineSlice } from '../sim/slice';
import type { BetError, BetInput, BetKind } from './economy';

export const DELAY_MS = 12000; // 화면은 서버 시각보다 이만큼 늦게 그린다 (동기화 간격 + 구간 하나 + 왕복 여유)
export const SYNC_MS = 3000; // 동기화 간격 (웹소켓 메시지 20개 = 요청 1번)

export type InfoWhat = 'season' | 'fame' | 'history' | 'sponsor';

export type ClientMsg =
  | {
      t: 'sync';
      have: number; // 지금 회차에서 받은 upTo, 없으면 -1
      known: number[]; // pub 와 배당(null 아님)을 다 가진 회차
    }
  | { t: 'auth'; id: number; token: string } // token '' 이면 로그아웃(비회원으로)
  | { t: 'bet'; id: number; bet: BetInput }
  | { t: 'cancel'; id: number; bet: number } // 내 베팅 번호, 출발 전만
  | { t: 'info'; id: number; what: InfoWhat }
  | { t: 'sponsor'; id: number; team: number; amount: number }
  | { t: 'intel'; id: number; round: number; what: IntelWhat } // 답 data 는 IntelData (이미 샀으면 무료로 다시)
  | { t: 'shop'; id: number; item: string }
  | { t: 'wear'; id: number; look: Look }
  | { t: 'admin'; id: number; op: AdminOp }; // 관리자만 (서버가 ADMIN_UID 로 확인)

/** 답을 기다리는 메시지 (화면은 id 를 빼고 보낸다) */
export type Request = Exclude<ClientMsg, { t: 'sync' }>;
export type SyncMsg = Extract<ClientMsg, { t: 'sync' }>;

export interface RoundView {
  round: number;
  startAt: number;
  pub?: RoundPublic; // known 이면 뺀다
  odds?: Odds | null; // known 이면 뺀다, 계산 중이면 null
  race: TimelineSlice | null;
}

export type StateMsg = { t: 'state'; now: number; cur: RoundView; next: RoundView | null; me: Me | null; notice: string | null; shift: number /* 시즌 시작 정시 (회차 수) */ };
export type Reply = { t: 'reply'; id: number; ok: boolean; code?: BetError | SpendError; data?: unknown };
export type ServerMsg = StateMsg | Reply;

// 화면에 보내는 돈·베팅 모양 (서버 ledger.ts 가 만든다)
export interface BetView {
  id: number;
  round: number;
  kind: BetKind;
  car: number;
  other: number | null;
  stake: number;
  odds: number;
  payout: number | null; // 정산 전 null
}
/** 이름 꾸미기: 칭호는 업적 키, 색은 COLORS 번호, 깃발은 팀 번호 */
export interface Look { title: string | null; color: number | null; flag: number | null }
export interface Me {
  name: string;
  money: number;
  bets: BetView[];
  look: Look;
  owned: string[]; // 산 꾸미기 물건 ('color:2', 'flag:3')
  titles: string[]; // 얻은 업적 키 (중복 없이)
  intel: { round: number; what: IntelWhat }[]; // 지금 회차부터 산 정보
}
export interface Standing { id: number; pts: number; wins: number }
export interface SeasonInfo {
  season: number;
  players: { name: string; look: Look; money: number; trophies: number[] /* 1·2·3위 횟수 */ }[];
  drivers: Standing[];
  teams: Standing[];
}
export interface FameRow { season: number; kind: 'money' | 'driver' | 'team'; rank: number; who: string; value: number; look: Look | null /* money 줄만 */ }

/** 산 사람에게만 보내는 다음 회차 숨은 값 */
export type IntelData =
  | { what: 'weather'; chance: number }
  | { what: 'tyres'; plan: { start: Tyre; pitLap: number | null }[] }
  | { what: 'form'; condition: number[] };

/** 1시간 후원 탭. open 이면 hour 는 후원받는 시간(다음 1시간), 아니면 지금 진행 중인 시간 */
export interface SponsorInfo {
  open: boolean;
  hour: number;
  deadline: number | null; // 마감 시각(ms), 마감 뒤 null
  teams: { team: number; total: number; boost: number; odds: number; top: { name: string; look: Look; amount: number }[] }[]; // hour 의 후원, 팀 번호 순
  mine: { hour: number; team: number; amount: number; odds: number; payout: number | null }[]; // 오늘 낸 것
  last: { hour: number; winners: number[]; wins: number[] } | null; // 지난 1시간 결과
}
export type SpendError = 'login' | 'auth' | 'bad' | 'small' | 'money' | 'closed' | 'opener' | 'owned' | 'banned' | 'limit' | 'longshot';

// ---- 관리자 ----
export type AdminOp =
  | { op: 'give'; uid: string | null; amount: number; reason: string } // uid null = 전체, 음수 = 빼기
  | { op: 'users'; q: string }
  | { op: 'ban'; uid: string; on: boolean; reason: string }
  | { op: 'rename'; uid: string; name: string }
  | { op: 'void'; round: number } // 정산 안 된 회차의 베팅을 전액 환불
  | { op: 'notice'; text: string | null }
  | { op: 'status' }
  | { op: 'log' }
  | { op: 'reset'; confirm: string }; // confirm 이 '리셋' 일 때만
export interface AdminUser { uid: string; name: string; money: number; banned: boolean; created: number }
export interface AdminLogRow { at: number; op: string; target: string | null; amount: number | null; reason: string | null }
export interface AdminStatus { sockets: number; round: number; roundStatus: string | null; nextStatus: string | null; oddsRuns: number | null; lastAlarm: number }
