// 순위표: 순위, 팀 색, 선수 성 + 팀, 타이어, 1위와 차. 줄을 누르면 그 차를 따라간다(다시 누르면 중계). 내가 건 선수는 노란 줄.
import { DRIVERS, TEAMS } from '../../sim/grid';
import type { CarState } from '../playback';
import { TYRE_KO } from './ko';

function gapText(s: CarState): string {
  if (s.retired) return '리타이어';
  if (s.pos === 1) return s.finished ? '완주' : '선두';
  return s.gap === null ? '' : '+' + s.gap.toFixed(1) + '초';
}

export function boardHtml(states: CarState[], cam: number | null, mine: Set<number>): string {
  return '<div class="row head"><span class="pos">순위</span><span class="bar"></span><span class="name">선수 · 팀</span><span class="tyre">타이어</span><span class="gap">1위와</span></div>' +
    states.map((s) => {
      const d = DRIVERS[s.car], t = TEAMS[d.team];
      const pit = s.inPit ? ' <span class="pit">정비 중</span>' : '';
      return (
        `<div class="row${s.retired ? ' out' : ''}${mine.has(s.car) ? ' mine' : ''}${cam === s.car ? ' cam-on' : ''}" data-car="${s.car}">` +
        `<span class="pos num">${s.pos}위</span><span class="bar" style="background:${t.color}"></span>` +
        `<span class="name">${d.ko} <span class="team">${t.ko}</span>${pit}</span>` +
        `<span class="tyre t-${s.tyre}">${TYRE_KO[s.tyre]}</span>` +
        `<span class="gap num">${gapText(s)}</span></div>`
      );
    }).join('') +
    '<p class="dim hint">선수를 누르면 화면이 그 차를 따라가요</p>';
}

export function renderBoard(el: HTMLElement, states: CarState[], cam: number | null, onCam: (car: number | null) => void, mine: Set<number> = new Set()): void {
  el.innerHTML = boardHtml(states, cam, mine);
  el.onclick = (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.row[data-car]');
    if (!row) return;
    const car = Number(row.dataset.car);
    onCam(cam === car ? null : car);
  };
}
