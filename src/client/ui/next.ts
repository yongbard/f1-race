// 베팅 탭: 다음 경기의 코스, 날씨, 예선 순서, 배당(우승 배당 낮은 순). 베팅 단추는 2단계에서 켠다.
import { DRIVERS, TEAMS } from '../../sim/grid';
import type { Track } from '../../sim/track';
import type { Weather } from '../../sim/round';
import { drawMinimap } from '../draw/minimap';
import type { Full } from '../net';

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

let shownRound = -1;
let shownOdds = false;

export function renderNext(el: HTMLElement, next: Full | null, now: number): void {
  if (!next?.pub) {
    el.innerHTML = '<p class="dim">다음 경기 준비 중…</p>';
    shownRound = -1;
    return;
  }
  const left = el.querySelector('#next-left');
  if (shownRound === next.round && shownOdds === !!next.odds && left) {
    left.textContent = countdown(next.startAt - now); // 매초 남은 시간만 바꾼다
    return;
  }
  shownRound = next.round;
  shownOdds = !!next.odds;
  const { pub, odds } = next;
  const grid = pub.grid.map((car, i) => `<span>${i + 1} ${DRIVERS[car].code}</span>`).join('');
  const rows = odds
    ? DRIVERS.map((_, car) => car)
        .sort((a, b) => odds.win[a] - odds.win[b])
        .map((car) => {
          const d = DRIVERS[car], t = TEAMS[d.team];
          return `<div class="row"><span class="bar" style="background:${t.color}"></span>` +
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
    `<h3>배당</h3><div class="row head"><span class="bar"></span><span class="name">드라이버</span><span class="odd">우승</span><span class="odd">3위 안</span></div>${rows}` +
    `<button class="bet-btn" disabled>베팅은 곧 열립니다</button>`;
  drawMinimap(el.querySelector<HTMLCanvasElement>('#next-map')!.getContext('2d')!, pub.track, [], null);
}
