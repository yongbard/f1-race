// 후원 탭: 팀별 후원금 합, 지금 효과, 지금 순위와 예상 순위, 시즌 끝 배수, 후원자 위 3명, 내 후원. 팀을 누르면 후원 창.
// 배수·돌려받는 돈은 미리 보기일 뿐이고 서버가 정한다.
import { EXPECT_RANK, TEAMS } from '../../sim/grid';
import { MIN_SPONSOR, sponsorReturn, sponsorWeight } from '../../shared/spend';
import type { Me, SponsorInfo } from '../../shared/protocol';
import type { Answer } from '../net';
import { lookName } from './look';

const won = (n: number) => n.toLocaleString('ko-KR');
const pct = (b: number) => `+${(b * 100).toFixed(2)}%`;

export const SPONSOR_MSG: Record<string, string> = {
  small: `${MIN_SPONSOR} 이상 넣어 주세요`, money: '돈이 모자라요', login: '로그인이 필요해요', auth: '다시 로그인해 주세요',
  network: '연결이 안 돼요', bad: '후원할 수 없어요', closed: '시즌 마감 중이에요, 잠시 뒤에 해 주세요',
};

/** 지금 내면 시즌 끝에 돌려받을 돈 (지금 순위 기준, 서버와 같은 계산) */
export const sheetPreview = (amount: number, now: number, mult: number) => sponsorReturn(sponsorWeight(amount, now), mult);

export function sponsorHtml(info: SponsorInfo, canPick: boolean): string {
  const mine = new Map(info.mine.map((m) => [m.team, m.amount]));
  const rows = [...info.teams].sort((a, b) => a.rank - b.rank).map((t) => {
    const team = TEAMS[t.team];
    const top = t.top.map((p, i) => `${i + 1} ${lookName(p.name, p.look)} ${won(p.amount)}`).join(' · ');
    const my = mine.get(t.team);
    return `<div class="sp${canPick ? ' pick' : ''}${my ? ' mine' : ''}" data-team="${t.team}">` +
      `<div class="row"><span class="pos">${t.rank}</span><span class="bar" style="background:${team.color}"></span>` +
      `<span class="name">${team.name} <span class="team">예상 ${EXPECT_RANK[t.team]}위${my ? ` · 내 ${won(my)}` : ''}</span></span>` +
      `<span class="odd">×${t.mult.toFixed(1)}</span><span class="gap">💰${won(t.total)}</span><span class="odd">${pct(t.boost)}</span></div>` +
      (top ? `<p class="dim sp-top">${top}</p>` : '') + '</div>';
  }).join('');
  return `<p class="dim">후원금 합이 클수록 그 팀이 조금 빨라져요(최대 1%, 다음 경기부터). 시즌 끝에 팀 순위와 예상보다 오른 만큼 돌려받아요(0.5 ~ 2배). 일찍 낼수록 많이 돌려받아요.</p>` +
    `<div class="row head"><span class="pos">순위</span><span class="bar"></span><span class="name">팀</span><span class="odd">배수</span><span class="gap">후원금</span><span class="odd">효과</span></div>${rows}`;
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
  el.innerHTML = head + (info ? `<h3>시즌 ${info.season + 1} 팀 후원 · 팀을 눌러 후원</h3>` + sponsorHtml(info, !!ctx.me) : '<p class="dim">불러오는 중…</p>');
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
  money: number;
  now: number;
  send(amount: number): Promise<Answer>;
  onDone(text: string): void;
}

export function openSponsorSheet(p: SponsorSheet): void {
  const team = TEAMS[p.row.team];
  let amount = 0;
  const chips = el('div', { className: 'chips' });
  const input = el('input', { className: 'line-input', type: 'number', inputMode: 'numeric', min: String(MIN_SPONSOR), placeholder: '직접 넣기' });
  const preview = el('p', { className: 'preview' });
  const msg = el('p', { className: 'sheet-msg' });
  const ok = el('button', { type: 'button', className: 'ink-btn', textContent: '후원' });
  const cancel = el('button', { type: 'button', className: 'plain-btn', textContent: '취소' });
  const top = p.row.top.map((x, i) => `${i + 1} ${x.name} ${won(x.amount)}`).join(' · ');
  const head = el('h2', {}, el('span', { className: 'swatch', style: `background:${team.color}` }), ` ${team.name} 후원 `,
    el('span', { className: 'dim' }, `· 지금 ${p.row.rank}위 (예상 ${EXPECT_RANK[p.row.team]}위) ×${p.row.mult.toFixed(1)}`));
  const dlg = el('dialog', { className: 'sheet' }, el('div', { className: 'sheet-body' }, head,
    el('p', { className: 'dim', textContent: `팀 합 💰${won(p.row.total)} · 효과 ${pct(p.row.boost)}${top ? ' · ' + top : ''}` }),
    chips, input, preview, msg, el('div', { className: 'sheet-actions' }, cancel, ok)));
  const render = () => {
    chips.replaceChildren(...[100, 500, 1000, p.money].map((v, i) => {
      const b = el('button', { type: 'button', className: 'chip' + (v === amount ? ' on' : ''), textContent: i === 3 ? `전부 ${won(v)}` : won(v), disabled: v < MIN_SPONSOR || v > p.money });
      b.onclick = () => { amount = v; input.value = ''; render(); };
      return b;
    }));
    const okAmount = Number.isInteger(amount) && amount >= MIN_SPONSOR && amount <= p.money;
    preview.textContent = okAmount
      ? `지금 내면 몫 ${Math.round((sponsorWeight(1e6, p.now) / 1e6) * 100)}% (남은 시즌만큼) × ${p.row.mult.toFixed(1)} → 시즌 끝에 약 ${won(sheetPreview(amount, p.now, p.row.mult))} 돌려받아요 (지금 순위 기준)`
      : p.money < MIN_SPONSOR ? '돈이 모자라요' : '얼마 넣을까요?';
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
      p.onDone(`${team.name} 에 ${won(amount)} 후원했어요`);
    } else {
      msg.textContent = SPONSOR_MSG[r.code ?? 'network'] ?? SPONSOR_MSG.network;
      ok.disabled = false;
    }
  };
  render();
  document.body.append(dlg);
  dlg.showModal();
}
