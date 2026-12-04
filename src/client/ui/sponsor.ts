// 후원 탭: 다음 1시간 동안 가장 많이 이긴 팀 맞히기. 팀마다 배수, 모인 돈, 후원자 위 3명. 팀을 누르면 후원 창.
// 배수·받을 돈은 미리 보기일 뿐이고 서버가 정한다.
import { TEAMS } from '../../sim/grid';
import { MIN_SPONSOR, SPONSOR_LIMIT } from '../../shared/spend';
import type { Me, SponsorInfo } from '../../shared/protocol';
import type { Answer } from '../net';
import { lookName } from './look';
import { josa, won } from './ko';

const hh = (hour: number) => String(((hour % 24) + 24) % 24).padStart(2, '0'); // 시간 번호 0 = 11-30 00시 KST
const clock = (ms: number) => new Date(ms).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Seoul' });

export const SPONSOR_MSG: Record<string, string> = {
  small: `${MIN_SPONSOR} 이상 넣어 주세요`, money: '돈이 모자라요', login: '로그인이 필요해요', auth: '다시 로그인해 주세요',
  network: '연결이 안 돼요', bad: '후원할 수 없어요', closed: '이번 시간 후원은 마감됐어요', banned: '이용이 정지된 계정이에요',
  limit: `한 시간에 ${SPONSOR_LIMIT}까지 후원할 수 있어요`,
  longshot: '1위 가능성이 낮아 후원을 받지 않아요',
};

/** 맞히면 받을 돈 (서버 payHour 와 같은 계산) */
export const sponsorWin = (amount: number, odds: number) => Math.floor((amount * Math.round(odds * 100)) / 100);

function mineText(m: SponsorInfo['mine'][number]): string {
  const res = m.payout === null ? '진행 중' : m.payout > 0 ? `${won(m.payout)} 받음` : '못 맞힘';
  return `<p class="dim">${hh(m.hour)}시 ${TEAMS[m.team].ko} ${won(m.amount)} ×${m.odds.toFixed(2)} · ${res}</p>`;
}

export function sponsorHtml(info: SponsorInfo, canPick: boolean): string {
  const head = info.open
    ? `<p>${hh(info.hour)}:00 ~ ${hh(info.hour + 1)}:00 에 가장 많이 이긴 팀을 맞히면 낸 돈 × 배수를 받아요. <b>${clock(info.deadline!)} 마감</b></p>` +
      `<p class="dim">한 사람이 한 시간에 ${SPONSOR_LIMIT}까지 낼 수 있어요. 모인 돈이 많을수록 그 시간 동안 팀이 아주 조금 빨라져요.</p>`
    : `<p>지금 ${hh(info.hour)}시 경기가 진행 중이에요. 다음 후원은 ${hh(info.hour + 1)}:00 부터예요.</p>`;
  const last = info.last
    ? `<p class="dim">지난 시간(${hh(info.last.hour)}시) 1위: ${info.last.winners.map((t) => `${TEAMS[t].ko} ${info.last!.wins[t]}승`).join(', ')}</p>`
    : '';
  const mineHour = new Map<number, number>();
  for (const m of info.mine) if (m.hour === info.hour) mineHour.set(m.team, (mineHour.get(m.team) ?? 0) + m.amount);
  const key = (o: number) => (o > 0 ? o : Infinity); // 가능성 낮음은 맨 아래
  const rows = [...info.teams].sort((a, b) => key(a.odds) - key(b.odds) || a.team - b.team).map((t) => {
    const team = TEAMS[t.team];
    const top = t.top.map((p, i) => `${i + 1} ${lookName(p.name, p.look)} ${won(p.amount)}`).join(' · ');
    const my = mineHour.get(t.team);
    const low = t.odds === 0;
    return `<div class="sp${low ? ' low' : canPick ? ' pick' : ''}${my ? ' mine' : ''}" data-team="${t.team}">` +
      `<div class="row"><span class="bar" style="background:${team.color}"></span>` +
      `<span class="name">${team.ko}${my ? ` <span class="team">내 ${won(my)}</span>` : ''}</span>` +
      (low ? '<span class="odd low-txt">가능성 낮음</span>' : `<span class="odd num">×${t.odds.toFixed(2)}</span>`) + `<span class="gap num">${won(t.total)}</span></div>` +
      (top ? `<p class="dim sp-top">${top}</p>` : '') + '</div>';
  }).join('');
  const mine = info.mine.length ? '<h3>오늘 내 후원</h3>' + [...info.mine].reverse().map(mineText).join('') : '';
  return head + last +
    `<div class="row head"><span class="bar"></span><span class="name">팀</span><span class="odd">배수</span><span class="gap">모인 돈</span></div>${rows}` + mine;
}

export interface SponsorCtx {
  me: Me | null;
  canLogin: boolean;
  onLogin(): void;
  onPick(team: number): void;
}

export function renderSponsor(el: HTMLElement, info: SponsorInfo | null, ctx: SponsorCtx): void {
  const head = ctx.me ? '' : `<p class="dim">${ctx.canLogin ? '로그인하면 후원할 수 있어요' : '구경 중'}</p>` +
    (ctx.canLogin ? '<button class="ink-btn small" data-act="login">로그인</button>' : '');
  el.innerHTML = head + (info ? sponsorHtml(info, !!ctx.me && info.open) : '<p class="dim">불러오는 중…</p>');
  el.onclick = (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-act="login"]')) return ctx.onLogin();
    const row = t.closest<HTMLElement>('.sp.pick');
    if (row) ctx.onPick(Number(row.dataset.team));
  };
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...kids);
  return e;
}

export interface SponsorSheet {
  row: SponsorInfo['teams'][number];
  hour: number;
  money: number;
  used: number; // 이 시간에 이미 낸 돈 (한 시간 SPONSOR_LIMIT 까지)
  send(amount: number): Promise<Answer>;
  onDone(text: string): void;
}

export function openSponsorSheet(p: SponsorSheet): void {
  const team = TEAMS[p.row.team];
  let amount = 0;
  const left = Math.max(0, Math.min(p.money, SPONSOR_LIMIT - p.used));
  const chips = el('div', { className: 'chips' });
  const input = el('input', { className: 'line-input', type: 'number', inputMode: 'numeric', min: String(MIN_SPONSOR), placeholder: '직접 넣기' });
  const preview = el('p', { className: 'preview' });
  const msg = el('p', { className: 'sheet-msg' });
  const ok = el('button', { type: 'button', className: 'ink-btn', textContent: '후원' });
  const cancel = el('button', { type: 'button', className: 'plain-btn', textContent: '취소' });
  const head = el('h2', {}, el('span', { className: 'swatch', style: `background:${team.color}` }), ` ${team.ko} 후원 `,
    el('span', { className: 'dim' }, `· ${hh(p.hour)}시 · ×${p.row.odds.toFixed(2)}`));
  const dlg = el('dialog', { className: 'sheet' }, el('div', { className: 'sheet-body' }, head,
    el('p', { className: 'dim', textContent: `${hh(p.hour)}:00 ~ ${hh(p.hour + 1)}:00 에 ${josa(team.ko, '이', '가')} 가장 많이 이기면 받아요. 지금 모인 돈 ${won(p.row.total)}` }),
    chips, input, preview, msg, el('div', { className: 'sheet-actions' }, cancel, ok)));
  const render = () => {
    chips.replaceChildren(...[10, 50, 100, left].map((v, i) => {
      const b = el('button', { type: 'button', className: 'chip num' + (v === amount ? ' on' : ''), textContent: i === 3 ? `최대 ${won(v)}` : won(v), disabled: v < MIN_SPONSOR || v > left });
      b.onclick = () => { amount = v; input.value = ''; render(); };
      return b;
    }));
    const okAmount = Number.isInteger(amount) && amount >= MIN_SPONSOR && amount <= left;
    preview.textContent = okAmount ? `${won(amount)} 내고 맞히면 ${won(sponsorWin(amount, p.row.odds))}` : left < MIN_SPONSOR ? (p.used >= SPONSOR_LIMIT ? SPONSOR_MSG.limit : '돈이 모자라요') : `얼마 넣을까요? (이 시간에 ${won(left)}까지)`;
    ok.disabled = !okAmount;
  };
  input.oninput = () => { amount = Number(input.value); render(); };
  const close = () => { dlg.close(); dlg.remove(); };
  cancel.onclick = close;
  dlg.addEventListener('cancel', close);
  ok.onclick = async () => {
    ok.disabled = true;
    const r = await p.send(amount);
    if (r.ok) {
      close();
      p.onDone(`${team.ko}에 ${won(amount)} 후원했어요`);
    } else {
      msg.textContent = SPONSOR_MSG[r.code ?? 'network'] ?? SPONSOR_MSG.network;
      ok.disabled = false;
    }
  };
  render();
  document.body.append(dlg);
  dlg.showModal();
}
