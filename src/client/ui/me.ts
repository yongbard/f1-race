// 내 정보 탭: 내 돈과 시즌 남은 시간, 업적·칭호, 꾸미기, 이번 시즌 돈 순위, 챔피언십, 내 기록, 명예의 전당.
import { DRIVERS, TEAMS } from '../../sim/grid';
import { roundAt } from '../../sim/schedule';
import { seasonOf, seasonStartMs } from '../../shared/economy';
import { COLORS, COLOR_PRICE, FLAG_PRICE, titleText } from '../../shared/spend';
import type { BetView, FameRow, Look, Me, SeasonInfo, Standing } from '../../shared/protocol';
import { esc, lookName } from './look';
import { KIND_TEXT } from './betsheet';

export interface MeData {
  me: Me | null;
  season: SeasonInfo | null;
  fame: FameRow[] | null;
  history: BetView[] | null;
  now: number;
  canLogin: boolean;
  onLogin(): void;
  onLogout(): void;
  onShop(item: string): void;
  onWear(look: Look): void;
}

const won = (n: number) => n.toLocaleString('ko-KR');

export function betText(b: BetView): string {
  return DRIVERS[b.car].code + (b.other !== null ? ` > ${DRIVERS[b.other].code}` : '') + ` ${KIND_TEXT[b.kind]}`;
}

export function seasonLeft(now: number): string {
  const s = seasonOf(roundAt(now));
  const min = Math.floor((seasonStartMs(s + 1) - now) / 60_000);
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  return `시즌 ${s + 1} · ${d ? `${d}일 ${h}시간` : `${h}시간 ${m}분`} 남음`;
}

const TROPHY = ['🏆', '🥈', '🥉'];
const trophies = (t: number[]) => t.map((n, i) => (n ? `<span class="emoji">${TROPHY[i]}</span>${n > 1 ? n : ''}` : '')).join('');

function standings(rows: Standing[], name: (id: number) => string, top: number): string {
  if (!rows.length) return '<p class="dim">아직 경기가 없어요</p>';
  return rows.slice(0, top).map((r, i) =>
    `<div class="row"><span class="pos">${i + 1}</span><span class="name">${name(r.id)}</span><span class="odd">${r.pts}점</span><span class="odd">${r.wins}승</span></div>`).join('');
}

function fameText(rows: FameRow[]): string {
  if (!rows.length) return '<p class="dim">첫 시즌이 끝나면 여기에 남아요</p>';
  const seasons = [...new Set(rows.map((r) => r.season))];
  return seasons.map((s) => {
    const of = (k: FameRow['kind']) => rows.filter((r) => r.season === s && r.kind === k);
    const money = of('money').map((r) => `<span class="emoji">${TROPHY[r.rank - 1]}</span>${lookName(r.who, r.look)} ${won(r.value)}`).join(' · ');
    const drv = of('driver')[0], team = of('team')[0];
    return `<div class="fame"><b>시즌 ${s + 1}</b><p>${money}</p>` +
      `<p class="dim">챔피언 ${drv ? DRIVERS[Number(drv.who)].code : '-'} · ${team ? TEAMS[Number(team.who)].name : '-'}</p></div>`;
  }).join('');
}

function historyText(rows: BetView[]): string {
  if (!rows.length) return '<p class="dim">정산된 베팅이 아직 없어요</p>';
  return rows.map((b) =>
    `<div class="row ${b.payout ? 'win' : 'lose'}"><span class="pos">R#${b.round}</span><span class="name">${betText(b)}</span>` +
    `<span class="odd">${b.stake}</span><span class="odd">×${b.odds.toFixed(2)}</span><span class="odd">${b.payout ? '+' + won(b.payout) : 0}</span></div>`).join('');
}

/** 얻은 칭호 목록, 단 칭호는 on. 누르면 달고, 단 것을 다시 누르면 뗀다 */
export function titlesHtml(titles: string[], worn: string | null): string {
  const known = titles.filter((k) => titleText(k) !== null);
  if (!known.length) return '<p class="dim">시즌이 끝나면 돈 1 ~ 3위, 메인 스폰서, 후원 팀 우승으로 칭호를 얻어요</p>';
  return '<div class="chips">' + known.map((k) =>
    `<button class="chip${k === worn ? ' on' : ''}" data-title="${esc(k)}">${esc(titleText(k)!)}</button>`).join('') + '</div>';
}

/** 닉네임 색·응원 깃발: 산 것은 누르면 달기/떼기, 안 산 것은 가격을 보이고 누르면 사기 */
function decoHtml(me: Me): string {
  const has = new Set(me.owned);
  const colors = COLORS.map((c, i) => {
    const own = has.has(`color:${i}`);
    return `<button class="chip${me.look.color === i ? ' on' : ''}" data-color="${i}" data-own="${own ? 1 : 0}"><span style="color:${c}">가나</span>${own ? '' : ` 💰${COLOR_PRICE}`}</button>`;
  }).join('');
  const flags = TEAMS.map((t, i) => {
    const own = has.has(`flag:${i}`);
    return `<button class="chip${me.look.flag === i ? ' on' : ''}" data-flag="${i}" data-own="${own ? 1 : 0}"><span style="color:${t.color}">⚑</span>${t.name}${own ? '' : ` 💰${FLAG_PRICE}`}</button>`;
  }).join('');
  return `<p>${lookName(me.name, me.look)}</p><p class="dim">닉네임 색 (영구, 누르면 사기·달기)</p><div class="chips">${colors}</div>` +
    `<p class="dim">응원 깃발 (영구)</p><div class="chips">${flags}</div>`;
}

export function renderMe(el: HTMLElement, d: MeData): void {
  const head = d.me
    ? `<div class="me-head"><b>${esc(d.me.name)}</b> <span class="money-big">💰${won(d.me.money)}</span><button class="plain-btn small" data-act="logout">로그아웃</button></div>`
    : `<div class="me-head"><span class="dim">구경 중</span>${d.canLogin ? '<button class="ink-btn small" data-act="login">로그인</button>' : ''}</div>`;
  const s = d.season;
  const players = s?.players.length
    ? s.players.map((p, i) => `<div class="row${p.name === d.me?.name ? ' mine' : ''}"><span class="pos">${i + 1}</span>` +
        `<span class="name">${lookName(p.name, p.look)} ${trophies(p.trophies)}</span><span class="gap">💰${won(p.money)}</span></div>`).join('')
    : '<p class="dim">아직 아무도 없어요</p>';
  el.innerHTML = head + `<p class="dim">${seasonLeft(d.now)} · 시즌이 끝나면 돈 1 ~ 3위가 전당에 남고 모두 1,000 으로</p>` +
    (d.me ? `<h3>업적·칭호</h3>${titlesHtml(d.me.titles, d.me.look.title)}<h3>꾸미기</h3>${decoHtml(d.me)}` : '') +
    `<h3>이번 시즌 돈 순위</h3>${s ? players : '<p class="dim">불러오는 중…</p>'}` +
    `<h3>드라이버 챔피언십</h3>${s ? standings(s.drivers, (id) => `${DRIVERS[id].code} <span class="team">${TEAMS[DRIVERS[id].team].name}</span>`, 10) : ''}` +
    `<h3>팀 챔피언십</h3>${s ? standings(s.teams, (id) => `<span class="bar" style="background:${TEAMS[id].color}"></span> ${TEAMS[id].name}`, 11) : ''}` +
    (d.me ? `<h3>내 기록 (최근 30개) · 건 돈 · 배당 · 받은 돈</h3>${d.history ? historyText(d.history) : '<p class="dim">불러오는 중…</p>'}` : '') +
    `<h3>명예의 전당</h3>${d.fame ? fameText(d.fame) : '<p class="dim">불러오는 중…</p>'}`;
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
