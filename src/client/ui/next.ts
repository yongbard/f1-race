// 베팅 탭: 다음 경기의 코스, 날씨, 출발 순서, 배당(1위 배당 낮은 순), 내가 건 것(출발 전 취소). 로그인했으면 배당 줄을 눌러 건다.
import { DRIVERS, TEAMS } from '../../sim/grid';
import type { Track } from '../../sim/track';
import type { Weather } from '../../sim/round';
import { drawMinimap } from '../draw/minimap';
import type { Full } from '../net';
import type { BetView, Me } from '../../shared/protocol';
import { betLimit, isOpener } from '../../shared/economy';
import { winAmount, limitText } from './betsheet';
import { betPhrase, roundLabel, won } from './ko';

export interface NextCtx {
  me: Me | null;
  canLogin: boolean; // 로그인 서버가 있다
  onPick(car: number): void;
  onLogin(): void;
  onCancel(betId: number): void;
}

export function courseText(track: Track): string {
  if (track.straightRatio >= 0.55) return '직선이 많은 코스';
  if (track.straightRatio <= 0.4) return '코너가 많은 코스';
  return '균형 잡힌 코스';
}

export const WEATHER: Record<Weather, string> = { sun: '맑음', cloud: '흐림', rain: '비' };

export function countdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 다음 경기에 내가 건 것: 문장, 건 돈, 맞으면 받을 돈. 출발 전에는 취소 버튼 */
export function myBetsHtml(mine: BetView[], startAt: number, now: number): string {
  if (!mine.length) return '';
  const open = now < startAt;
  return '<h3>내가 건 것</h3>' + mine.map((b) =>
    `<div class="bet-line"><span>${betPhrase(b.kind, b.car)} · <span class="num">${won(b.stake)}</span><br>` +
    `<span class="dim">맞으면 ${won(winAmount(b.stake, b.odds))}</span></span>` +
    (open ? `<button class="plain-btn small" data-cancel="${b.id}">취소</button>` : '') + '</div>').join('');
}

let shownKey = '';

export function renderNext(el: HTMLElement, next: Full | null, now: number, ctx: NextCtx): void {
  if (!next?.pub) {
    el.innerHTML = '<p class="dim">다음 경기 준비 중…</p>';
    shownKey = '';
    return;
  }
  const mine = ctx.me?.bets.filter((b) => b.round === next.round) ?? [];
  const key = `${next.round}|${!!next.odds}|${!!ctx.me}|${mine.map((b) => b.id).join()}|${ctx.me?.money}|${next.startAt > now}`;
  const left = el.querySelector('#next-left');
  if (shownKey === key && left) {
    left.textContent = countdown(next.startAt - now); // 매초 남은 시간만 바꾼다
    return;
  }
  shownKey = key;
  const { pub, odds } = next;
  const open = !!odds && !!ctx.me && !isOpener(next.round) && next.startAt > now; // 화면이 12초 늦어 출발한 회차가 '다음'으로 보일 때가 있다
  const grid = pub.grid.map((car, i) => `<span><span class="num">${i + 1}</span> ${DRIVERS[car].ko}</span>`).join('');
  const rows = odds
    ? DRIVERS.map((_, car) => car)
        .sort((a, b) => odds.win[a] - odds.win[b])
        .map((car) => {
          const d = DRIVERS[car], t = TEAMS[d.team];
          return `<div class="row${open ? ' pick' : ''}" data-car="${car}"><span class="bar" style="background:${t.color}"></span>` +
            `<span class="name">${d.ko} <span class="team">${t.ko}</span></span>` +
            `<span class="odd num">×${odds.win[car].toFixed(2)}</span><span class="odd num">×${odds.top3[car].toFixed(2)}</span></div>`;
        })
        .join('')
    : '<p class="dim">배당 계산 중…</p>';
  const used = mine.reduce((a, b) => a + b.stake, 0);
  el.innerHTML =
    `<div class="next-head"><canvas id="next-map" width="160" height="140"></canvas><div>` +
    `<b>다음 경기</b><p class="dim">${roundLabel(next.round)}</p><p>출발까지 <span id="next-left" class="num">${countdown(next.startAt - now)}</span></p>` +
    `<p>${courseText(pub.track)} · ${WEATHER[pub.weather]}</p></div></div>` +
    myBetsHtml(mine, next.startAt, now) +
    (ctx.me && !isOpener(next.round) ? `<p class="dim">${limitText(Math.max(0, betLimit(next.round) - used), ctx.me.money)}</p>` : '') +
    `<h3>배당${open ? ' · 선수를 눌러 걸어요' : ''}</h3><div class="row head"><span class="bar"></span><span class="name">선수</span><span class="odd">1위</span><span class="odd">3위 안</span></div>${rows}` +
    `<h3>출발 순서</h3><div class="grid">${grid}</div>` +
    (footer(next, ctx) ? `<button class="bet-btn"${ctx.me || !ctx.canLogin ? ' disabled' : ''}>${footer(next, ctx)}</button>` : '');
  el.onclick = (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('.bet-btn') && !ctx.me) return ctx.onLogin();
    const c = t.closest<HTMLElement>('[data-cancel]');
    if (c) return ctx.onCancel(Number(c.dataset.cancel));
    const row = t.closest<HTMLElement>('.row.pick');
    if (row && open) ctx.onPick(Number(row.dataset.car));
  };
  drawMinimap(el.querySelector<HTMLCanvasElement>('#next-map')!.getContext('2d')!, pub.track, [], null);
}

function footer(next: Full, ctx: NextCtx): string {
  if (isOpener(next.round)) return '하루 첫 경기는 베팅이 없어요';
  if (!ctx.me) return ctx.canLogin ? '로그인하면 걸 수 있어요' : '구경 중';
  if (!next.odds) return '배당 계산 중…';
  return '';
}
