// 베팅 창: 선수 하나를 눌렀을 때 아래에서 올라온다. 무엇에 걸지(1위 / 3위 안) → 금액 → 걸기.
// 배당·한도·남은 돈은 미리 보기일 뿐이고, 서버가 다시 검사한다.
import { DRIVERS, TEAMS } from '../../sim/grid';
import type { Odds } from '../../sim/odds';
import { MIN_STAKE, betLimit, betOdds, type BetInput, type BetKind } from '../../shared/economy';
import type { Answer } from '../net';
import { betPhrase, roundLabel, won } from './ko';

export const BET_MSG: Record<string, string> = {
  closed: '출발해서 마감됐어요',
  busy: '배당 계산 중이에요',
  opener: '하루 첫 경기는 베팅이 없어요',
  small: `${MIN_STAKE} 이상 걸어 주세요`,
  count: '한 경기에 20번까지 걸 수 있어요',
  limit: '이 경기 한도를 넘어요',
  money: '돈이 모자라요',
  longshot: '가능성이 낮아 걸 수 없어요',
  login: '로그인이 필요해요',
  auth: '다시 로그인해 주세요',
  network: '연결이 안 돼요',
  bad: '걸 수 없는 베팅이에요',
  banned: '이용이 정지된 계정이에요',
};

export const KIND_TEXT: Record<BetKind, string> = { win: '1위로 들어온다', top3: '3위 안에 든다' };

/** 맞으면 받을 돈 (서버 payout 과 같은 계산) */
export const winAmount = (stake: number, odds: number) => Math.floor((stake * Math.round(odds * 100)) / 100);

export const limitText = (left: number, money: number) => `이 경기에 더 걸 수 있는 돈 ${won(left)} · 내 돈 ${won(money)}`;

export interface SheetParams {
  round: number;
  car: number;
  odds: Odds;
  money: number;
  usedStake: number; // 이 회차에 이미 건 돈
  place: (b: BetInput) => Promise<Answer>;
  onPlaced: (text: string) => void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...kids);
  return e;
}

export function openBetSheet(p: SheetParams): void {
  const d = DRIVERS[p.car], t = TEAMS[d.team];
  let kind: BetKind = betOdds(p.odds, 'win', p.car, null) ? 'win' : 'top3'; // 우승이 가능성 낮음이면 3위 안부터
  let stake = 0;
  const roomLeft = Math.max(0, betLimit(p.round) - p.usedStake);
  const left = Math.min(roomLeft, p.money);

  const kinds = el('div', { className: 'chips' });
  const chips = el('div', { className: 'chips' });
  const limit = el('p', { className: 'dim', textContent: limitText(roomLeft, p.money) });
  const preview = el('p', { className: 'preview' });
  const msg = el('p', { className: 'sheet-msg' });
  const ok = el('button', { type: 'button', className: 'ink-btn', textContent: '걸기' });
  const cancel = el('button', { type: 'button', className: 'plain-btn', textContent: '닫기' });
  const head = el('h2', {}, el('span', { className: 'swatch', style: `background:${t.color}` }), ` ${d.ko} `,
    el('span', { className: 'team' }, t.ko), el('span', { className: 'dim' }, ` · ${roundLabel(p.round)}`));
  const dlg = el('dialog', { className: 'sheet' },
    el('div', { className: 'sheet-body' }, head, el('p', { className: 'dim', textContent: '무엇에 걸까요?' }), kinds,
      el('p', { className: 'dim', textContent: '얼마 걸까요?' }), chips, limit, preview, msg, el('div', { className: 'sheet-actions' }, cancel, ok)));

  const odd = () => betOdds(p.odds, kind, p.car, null);
  const render = () => {
    kinds.replaceChildren(...(['win', 'top3'] as BetKind[]).map((k) => {
      const o = betOdds(p.odds, k, p.car, null)!;
      const b = el('button', { type: 'button', className: 'chip' + (k === kind ? ' on' : ''), disabled: o === 0 }, KIND_TEXT[k] + ' ',
        el('b', { className: o ? 'num' : 'low-txt', textContent: o ? `×${o.toFixed(2)}` : '가능성 낮음' }));
      b.onclick = () => { kind = k; render(); };
      return b;
    }));
    chips.replaceChildren(...[10, 50, 100, left].map((v, i) => {
      const b = el('button', { type: 'button', className: 'chip num' + (v === stake ? ' on' : ''), textContent: i === 3 ? `최대 ${won(v)}` : String(v), disabled: v < MIN_STAKE || v > left });
      b.onclick = () => { stake = v; render(); };
      return b;
    }));
    const o = odd();
    preview.textContent = o && stake ? `${betPhrase(kind, p.car)} · ${won(stake)} 걸고 맞으면 ${won(winAmount(stake, o))}` : left < MIN_STAKE ? '이 경기에 더 걸 수 없어요' : '';
    ok.disabled = !o || !stake;
  };
  const close = () => { dlg.close(); dlg.remove(); };
  cancel.onclick = close;
  dlg.addEventListener('cancel', close);
  ok.onclick = async () => {
    ok.disabled = true;
    const r = await p.place({ round: p.round, kind, car: p.car, other: null, stake });
    if (r.ok) {
      close();
      p.onPlaced(`${betPhrase(kind, p.car)} · ${won(stake)} 걸었어요`);
    } else {
      msg.textContent = r.code === 'limit' ? `이 경기 한도(${won(betLimit(p.round))})를 넘어요` : BET_MSG[r.code ?? 'network'] ?? BET_MSG.network;
      ok.disabled = false;
    }
  };
  render();
  document.body.append(dlg);
  dlg.showModal();
}
