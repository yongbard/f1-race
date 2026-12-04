// 내 정보 탭: 내 돈과 오늘 남은 시간, 칭호, 꾸미기, 내 기록. (시즌 = 하루, 순위는 랭킹 탭 rank.ts)
import { TEAMS } from '../../sim/grid';
import { roundAt } from '../../sim/schedule';
import { seasonOf, seasonStartMs } from '../../shared/economy';
import { COLORS, COLOR_PRICE, FLAG_PRICE, titleText } from '../../shared/spend';
import type { BetView, Look, Me } from '../../shared/protocol';
import { esc, lookName } from './look';
import { betPhrase, roundNo, won } from './ko';

export interface MeData {
  me: Me | null;
  history: BetView[] | null;
  now: number;
  canLogin: boolean;
  onLogin(): void;
  onLogout(): void;
  onShop(item: string): void;
  onWear(look: Look): void;
}

export function betText(b: BetView): string {
  return betPhrase(b.kind, b.car);
}

export function seasonLeft(now: number): string {
  const s = seasonOf(roundAt(now));
  const min = Math.floor((seasonStartMs(s + 1) - now) / 60_000);
  return `오늘 남은 시간 ${Math.floor(min / 60)}시간 ${min % 60}분`;
}

function historyText(rows: BetView[]): string {
  if (!rows.length) return '<p class="dim">정산된 베팅이 아직 없어요</p>';
  return rows.map((b) =>
    `<div class="row ${b.payout ? 'win' : 'lose'}"><span class="pos num">${roundNo(b.round)}번째</span><span class="name">${betText(b)} · <span class="num">${won(b.stake)}</span></span>` +
    `<span class="odd">${b.payout ? `<span class="good">${won(b.payout)} 받음</span>` : '<span class="bad">못 맞힘</span>'}</span></div>`).join('');
}

/** 얻은 칭호 목록, 단 칭호는 on. 누르면 달고, 단 것을 다시 누르면 뗀다 */
export function titlesHtml(titles: string[], worn: string | null): string {
  const known = titles.filter((k) => titleText(k) !== null);
  if (!known.length) return '<p class="dim">하루가 끝날 때 돈 1 ~ 3위, 후원을 가장 많이 한 사람(오늘의 큰손)이 칭호를 얻어요</p>';
  return '<div class="chips">' + known.map((k) =>
    `<button class="chip${k === worn ? ' on' : ''}" data-title="${esc(k)}">${esc(titleText(k)!)}</button>`).join('') + '</div>';
}

/** 닉네임 색·응원 깃발: 산 것은 누르면 달기/떼기, 안 산 것은 가격을 보이고 누르면 사기 */
function decoHtml(me: Me): string {
  const has = new Set(me.owned);
  const colors = COLORS.map((c, i) => {
    const own = has.has(`color:${i}`);
    return `<button class="chip${me.look.color === i ? ' on' : ''}" data-color="${i}" data-own="${own ? 1 : 0}"><span style="color:${c}">가나</span>${own ? '' : ` <span class="num">${COLOR_PRICE}</span>`}</button>`;
  }).join('');
  const flags = TEAMS.map((t, i) => {
    const own = has.has(`flag:${i}`);
    return `<button class="chip${me.look.flag === i ? ' on' : ''}" data-flag="${i}" data-own="${own ? 1 : 0}"><span style="color:${t.color}">⚑</span>${t.ko}${own ? '' : ` <span class="num">${FLAG_PRICE}</span>`}</button>`;
  }).join('');
  return `<p>${lookName(me.name, me.look)}</p><p class="dim">닉네임 색 (한 번 사면 계속, 누르면 사기·달기)</p><div class="chips">${colors}</div>` +
    `<p class="dim">응원 깃발 (한 번 사면 계속)</p><div class="chips">${flags}</div>`;
}

export function meHtml(d: MeData): string {
  const head = d.me
    ? `<div class="me-head"><b>${esc(d.me.name)}</b> <span class="money-big">내 돈 <span class="num">${won(d.me.money)}</span></span><button class="plain-btn small" data-act="logout">로그아웃</button></div>`
    : `<div class="me-head"><span class="dim">구경 중</span>${d.canLogin ? '<button class="ink-btn small" data-act="login">로그인</button>' : ''}</div>`;
  return head + `<p class="dim">${seasonLeft(d.now)} · 하루가 끝나면 돈 1 ~ 3위가 명예의 전당에 남고 모두 1,000 으로 다시 시작해요 (순위는 랭킹 탭)</p>` +
    (d.me ? `<h3>칭호</h3>${titlesHtml(d.me.titles, d.me.look.title)}<h3>꾸미기</h3>${decoHtml(d.me)}` : '') +
    (d.me ? `<h3>내 기록 (최근 30개)</h3>${d.history ? historyText(d.history) : '<p class="dim">불러오는 중…</p>'}` : '');
}

export function renderMe(el: HTMLElement, d: MeData): void {
  el.innerHTML = meHtml(d);
  el.onclick = (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'login') d.onLogin();
    if (act === 'logout') d.onLogout();
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-title], [data-color], [data-flag]');
    const me = d.me;
    if (!b || !me) return;
    const look = { ...me.look };
    if (b.dataset.title !== undefined) look.title = me.look.title === b.dataset.title ? null : b.dataset.title;
    for (const slot of ['color', 'flag'] as const) {
      const v = b.dataset[slot];
      if (v === undefined) continue;
      if (b.dataset.own !== '1') return d.onShop(`${slot}:${v}`);
      look[slot] = me.look[slot] === Number(v) ? null : Number(v);
    }
    d.onWear(look);
  };
}
