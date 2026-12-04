// 경기 화면 위: 공지 한 줄, 다음 경기 줄(남은 시간 + 지금 할 수 있는 일 + [베팅하기]), 처음 온 사람 안내.
import { countdown } from './next';
import { esc } from './look';

export type NextState = 'open' | 'login' | 'opener' | 'busy' | 'wait';

const SUB: Record<NextState, string> = {
  open: '지금 걸 수 있어요',
  login: '로그인하면 걸 수 있어요',
  opener: '하루 첫 경기는 베팅이 없어요',
  busy: '배당 계산 중이에요',
  wait: '',
};

export function nextBarHtml(msLeft: number, state: NextState): string {
  if (state === 'wait') return '<span>다음 경기 준비 중…</span>';
  const btn = state === 'open' || state === 'login' ? `<button class="ink-btn small" data-act="go-bet">${state === 'open' ? '베팅하기' : '로그인'}</button>` : '';
  return `<span>다음 경기 <span class="num">${countdown(msLeft)}</span> 뒤 출발<br><span class="dim">${SUB[state]}</span></span>${btn}`;
}

export const GUIDE_HTML =
  '<b>처음이세요?</b><ol><li>지금 경기를 구경해요</li><li>다음 경기에 누가 1위로 들어올지 걸어요</li>' +
  '<li>맞히면 돈이 늘어요. 하루가 끝나면 모두 1,000 으로 다시 시작해요</li></ol>' +
  '<button class="plain-btn small" data-act="guide-close">알겠어요</button>';

export const noticeHtml = (text: string | null) => (text ? `공지 · ${esc(text)}` : '');

const GUIDE_KEY = 'f1-guide-seen';
/** 처음 안내를 이미 봤나 (저장소를 못 쓰면 본 것으로 치지 않는다) */
export function guideSeen(): boolean {
  try { return localStorage.getItem(GUIDE_KEY) === '1'; } catch { return false; }
}
export function markGuideSeen(): void {
  try { localStorage.setItem(GUIDE_KEY, '1'); } catch { /* 저장 못 하면 다음에 또 보인다 */ }
}
