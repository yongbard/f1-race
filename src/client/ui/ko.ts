// 한글 글: 조사, 경기 번호, 타이어, 베팅 문장. 화면 글은 모두 여기 함수와 grid.ts 의 ko 이름을 쓴다.
import { DRIVERS } from '../../sim/grid';
import type { Tyre } from '../../sim/round';
import type { BetKind } from '../../shared/economy';
import { ROUNDS_PER_SEASON, seasonShift } from '../../shared/economy';

export const TYRE_KO: Record<Tyre, string> = { S: '소프트', H: '하드', W: '웨트' };

/** 받침이 있으면 a(이·은·을), 없으면 b(가·는·를) */
export function josa(word: string, a: string, b: string): string {
  const c = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (c >= 0 && c < 11172 && c % 28 !== 0 ? a : b);
}

export const roundNo = (round: number) => ((((round - seasonShift()) % ROUNDS_PER_SEASON) + ROUNDS_PER_SEASON) % ROUNDS_PER_SEASON) + 1;
export const roundLabel = (round: number) => `오늘 ${roundNo(round)}번째 경기`;

export const won = (n: number) => n.toLocaleString('ko-KR');

const KIND_END: Record<BetKind, string> = { win: '1위로 들어온다', top3: '3위 안에 든다' };
export const betPhrase = (kind: BetKind, car: number) => `${josa(DRIVERS[car].ko, '이', '가')} ${KIND_END[kind]}`;
