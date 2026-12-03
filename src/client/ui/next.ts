// 베팅 탭: 다음 경기의 코스, 날씨, 예선 순서, 배당(우승 배당 낮은 순), 내가 건 것. 로그인했으면 배당 줄을 눌러 건다.
import { DRIVERS, TEAMS } from '../../sim/grid';
import type { Track } from '../../sim/track';
import type { Weather } from '../../sim/round';
import { drawMinimap } from '../draw/minimap';
import type { Full } from '../net';
import type { Me } from '../../shared/protocol';
import { isOpener } from '../../shared/economy';
import { KIND_TEXT, winAmount } from './betsheet';

export interface NextCtx {
  me: Me | null;
  canLogin: boolean; // 로그인 서버가 있다
  onPick(car: number): void;
  onLogin(): void;
}

export function courseText(track: Track): string {
  if (track.straightRatio >= 0.55) return '직선이 많은 코스';
  if (track.straightRatio <= 0.4) return '코너가 많은 코스';
  return '균형 잡힌 코스';
}

export const WEATHER: Record<Weather, string> = { sun: '☀ 맑음', cloud: '☁ 흐림', rain: '☂ 비' };

export function countdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

let shownKey = '';

export function renderNext(el: HTMLElement, next: Full | null, now: number, ctx: NextCtx): void {
  if (!next?.pub) {
    el.innerHTML = '<p class="dim">다음 경기 준비 중…</p>';
    shownKey = '';
    return;
  }
  const mine = ctx.me?.bets.filter((b) => b.round === next.round) ?? [];
  const key = `${next.round}|${!!next.odds}|${!!ctx.me}|${mine.length}|${ctx.me?.money}|${next.startAt > now}`;
  const left = el.querySelector('#next-left');
  if (shownKey === key && left) {
    left.textContent = countdown(next.startAt - now); // 매초 남은 시간만 바꾼다
    return;
  }
  shownKey = key;
  const { pub, odds } = next;
  const open = !!odds && !!ctx.me && !isOpener(next.round) && next.startAt > now; // 화면이 12초 늦어 출발한 회차가 '다음'으로 보일 때가 있다
  const grid = pub.grid.map((car, i) => `<span>${i + 1} ${DRIVERS[car].code}</span>`).join('');
  const rows = odds
    ? DRIVERS.map((_, car) => car)
        .sort((a, b) => odds.win[a] - odds.win[b])
        .map((car) => {
          const d = DRIVERS[car], t = TEAMS[d.team];
          return `<div class="row${open ? ' pick' : ''}" data-car="${car}"><span class="bar" style="background:${t.color}"></span>` +
            `<span class="name">${d.code} <span class="team">${t.name}</span></span>` +
            `<span class="odd">${odds.win[car].toFixed(2)}</span><span class="odd">${odds.top3[car].toFixed(2)}</span></div>`;
        })
        .join('')
    : '<p class="dim">배당 계산 중…</p>';
  el.innerHTML =
    `<div class="next-head"><canvas id="next-map" width="160" height="140"></canvas><div>` +
    `<b>다음 경기 R#${next.round}</b><p>출발까지 <span id="next-left">${countdown(next.startAt - now)}</span></p>` +
    `<p>${courseText(pub.track)}</p><p>${WEATHER[pub.weather]}</p></div></div>` +
    `<h3>예선 순서</h3><div class="grid">${grid}</div>` +
    myBets(mine, next.round) +
    `<h3>배당${open ? ' · 드라이버를 눌러 걸기' : ''}</h3><div class="row head"><span class="bar"></span><span class="name">드라이버</span><span class="odd">우승</span><span class="odd">3위 안</span></div>${rows}` +
    `<button class="bet-btn"${ctx.me || !ctx.canLogin ? ' disabled' : ''}>${footer(next, ctx)}</button>`;
  el.onclick = (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('.bet-btn') && !ctx.me) return ctx.onLogin();
    const row = t.closest<HTMLElement>('.row.pick');
    if (row && open) ctx.onPick(Number(row.dataset.car));
  };
  drawMinimap(el.querySelector<HTMLCanvasElement>('#next-map')!.getContext('2d')!, pub.track, [], null);
}

function footer(next: Full, ctx: NextCtx): string {
  if (isOpener(next.round)) return '개막전은 베팅이 없어요';
  if (!ctx.me) return ctx.canLogin ? '로그인하면 걸 수 있어요' : '구경 중';
  if (!next.odds) return '배당 계산 중…';
  return `💰${ctx.me.money.toLocaleString('ko-KR')} · 드라이버를 눌러 걸어요`;
}

function myBets(mine: Me['bets'], round: number): string {
  if (!mine.length) return '';
  const rows = mine.map((b) => {
    const who = DRIVERS[b.car].code + (b.other !== null ? ` > ${DRIVERS[b.other].code}` : '');
    return `<div class="row mine"><span class="name">${who} ${KIND_TEXT[b.kind]}</span><span class="odd">${b.stake}</span>` +
      `<span class="odd">×${b.odds.toFixed(2)}</span><span class="odd">${winAmount(b.stake, b.odds)}</span></div>`;
  }).join('');
  return `<h3>내가 건 것 (R#${round}) · 건 돈 · 배당 · 맞으면</h3>${rows}`;
}
