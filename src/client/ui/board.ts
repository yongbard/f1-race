// 순위표: 순위, 팀 색, 약칭 + 팀, 타이어, 선두와 차, 📷. 내가 건 드라이버는 노란 줄.
import { DRIVERS, TEAMS } from '../../sim/grid';
import type { CarState } from '../playback';

const TYRE = { S: '#e10600', H: '#eeeeee', W: '#1e88e5' };

function gapText(s: CarState): string {
  if (s.retired) return '리타이어';
  if (s.pos === 1) return s.finished ? '완주' : '선두';
  return s.gap === null ? '' : '+' + s.gap.toFixed(1) + 's';
}

export function renderBoard(el: HTMLElement, states: CarState[], cam: number | null, onCam: (car: number | null) => void, mine: Set<number> = new Set()): void {
  el.innerHTML = states
    .map((s) => {
      const d = DRIVERS[s.car], t = TEAMS[d.team];
      const pit = s.inPit ? ' <span class="pit">PIT</span>' : '';
      return (
        `<div class="row${s.retired ? ' out' : ''}${mine.has(s.car) ? ' mine' : ''}">` +
        `<span class="pos">P${s.pos}</span><span class="bar" style="background:${t.color}"></span>` +
        `<span class="name">${d.code} <span class="team">${t.name}</span>${pit}</span>` +
        `<span class="tyre" style="border-color:${TYRE[s.tyre]}">${s.tyre}</span>` +
        `<span class="gap">${gapText(s)}</span>` +
        `<button class="cam${cam === s.car ? ' on' : ''}" data-car="${s.car}" aria-label="${d.name} 따라가기">📷</button></div>`
      );
    })
    .join('');
  el.onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.cam');
    if (!b) return;
    const car = Number(b.dataset.car);
    onCam(cam === car ? null : car);
  };
}
