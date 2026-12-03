// 베팅 창: 드라이버 하나를 눌렀을 때 아래에서 올라온다. 종류(우승 / 3위 안 / 맞대결) → 금액 칩 → 걸기.
// 배당·한도·남은 돈은 미리 보기일 뿐이고, 서버가 다시 검사한다.
import { DRIVERS, TEAMS } from '../../sim/grid';
import type { Odds } from '../../sim/odds';
import { MIN_STAKE, betLimit, betOdds, type BetInput, type BetKind } from '../../shared/economy';
import type { Answer } from '../net';

export const BET_MSG: Record<string, string> = {
  closed: '출발해서 마감됐어요',
  busy: '배당 계산 중이에요',
  opener: '개막전은 베팅이 없어요',
  small: `${MIN_STAKE} 이상 걸어 주세요`,
  count: '한 회차에 20개까지예요',
  limit: '이 회차 한도를 넘어요',
  money: '돈이 모자라요',
  login: '로그인이 필요해요',
  auth: '다시 로그인해 주세요',
  network: '연결이 안 돼요',
  bad: '걸 수 없는 베팅이에요',
};

export const KIND_TEXT: Record<BetKind, string> = { win: '우승', top3: '3위 안', h2h: '맞대결' };

/** 맞으면 받을 돈 (서버 payout 과 같은 계산) */
export const winAmount = (stake: number, odds: number) => Math.floor((stake * Math.round(odds * 100)) / 100);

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
  let kind: BetKind = 'win';
  let other: number | null = null;
  let stake = 0;
  const left = Math.max(0, Math.min(betLimit(p.round) - p.usedStake, p.money));

  const kinds = el('div', { className: 'chips' });
  const rivals = el('div', { className: 'rivals' });
  const chips = el('div', { className: 'chips' });
  const preview = el('p', { className: 'preview' });
  const msg = el('p', { className: 'sheet-msg' });
  const ok = el('button', { type: 'button', className: 'ink-btn', textContent: '걸기' });
  const cancel = el('button', { type: 'button', className: 'plain-btn', textContent: '취소' });
  const head = el('h2', {}, el('span', { className: 'swatch', style: `background:${t.color}` }), ` ${d.code} ${d.name} `,
    el('span', { className: 'team' }, t.name), el('span', { className: 'dim' }, ` · R#${p.round}`));
  const dlg = el('dialog', { className: 'sheet' },
    el('div', { className: 'sheet-body' }, head, kinds, rivals, chips, preview, msg, el('div', { className: 'sheet-actions' }, cancel, ok)));

  const odd = () => betOdds(p.odds, kind, p.car, kind === 'h2h' ? other : null);
  const render = () => {
    kinds.replaceChildren(...(['win', 'top3', 'h2h'] as BetKind[]).map((k) => {
      const o = k === 'h2h' ? null : betOdds(p.odds, k, p.car, null);
      const b = el('button', { type: 'button', className: 'chip' + (k === kind ? ' on' : ''), textContent: KIND_TEXT[k] + (o ? ` ${o.toFixed(2)}` : '') });
      b.onclick = () => { kind = k; if (k !== 'h2h') other = null; render(); };
      return b;
    }));
    rivals.hidden = kind !== 'h2h';
    if (kind === 'h2h')
      rivals.replaceChildren(el('p', { className: 'dim', textContent: `${d.code} 가 누구보다 앞설까요?` }),
        ...DRIVERS.map((_, c) => c).filter((c) => c !== p.car).sort((a, b) => p.odds.win[a] - p.odds.win[b]).map((c) => {
          const b = el('button', { type: 'button', className: 'chip' + (c === other ? ' on' : ''),
            textContent: `${DRIVERS[c].code} ${p.odds.h2h[p.car * 22 + c].toFixed(2)}` });
          b.onclick = () => { other = c; render(); };
          return b;
        }));
    chips.replaceChildren(...[10, 50, 100, left].map((v, i) => {
      const b = el('button', { type: 'button', className: 'chip' + (v === stake ? ' on' : ''), textContent: i === 3 ? `전부 ${v}` : String(v), disabled: v < MIN_STAKE || v > left });
      b.onclick = () => { stake = v; render(); };
      return b;
    }));
    const o = odd();
    preview.textContent = o && stake ? `${stake} 걸고 맞으면 ${winAmount(stake, o).toLocaleString('ko-KR')}` : left < MIN_STAKE ? '이 회차에 더 걸 수 없어요' : '얼마 걸까요?';
    ok.disabled = !o || !stake;
  };
  const close = () => { dlg.close(); dlg.remove(); };
  cancel.onclick = close;
  dlg.addEventListener('cancel', close);
  ok.onclick = async () => {
    ok.disabled = true;
    const r = await p.place({ round: p.round, kind, car: p.car, other: kind === 'h2h' ? other : null, stake });
    if (r.ok) {
      close();
      p.onPlaced(`R#${p.round} ${d.code} ${KIND_TEXT[kind]}에 ${stake} 걸었어요`);
    } else {
      msg.textContent = r.code === 'limit' ? `이 회차 한도(${betLimit(p.round)})를 넘어요` : BET_MSG[r.code ?? 'network'] ?? BET_MSG.network;
      ok.disabled = false;
    }
  };
  render();
  document.body.append(dlg);
  dlg.showModal();
}
