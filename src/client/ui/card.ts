// 선수 카드: 팀, 선수·팀 스타일과 뜻, 능력치 막대, 오늘 성적, [이 차 따라가기]/[중계로 돌아가기]. 아래에서 올라오는 창.
import { DRIVERS, STYLE_KO, TEAMS } from '../../sim/grid';
import type { Standing } from '../../shared/protocol';

/** 능력치 0.6 ~ 1.0 → 막대 0 ~ 100% */
export const statPct = (x: number) => Math.round(Math.min(1, Math.max(0, (x - 0.6) / 0.4)) * 100);

const bar = (name: string, x: number, color: string) =>
  `<div class="stat"><span class="stat-name">${name}</span><span class="stat-bar"><i style="width:${statPct(x)}%;background:${color}"></i></span></div>`;

export function cardHtml(car: number, following: boolean, today: Standing | null, rank: number | null): string {
  const d = DRIVERS[car], t = TEAMS[d.team];
  const ds = STYLE_KO[d.style], ts = STYLE_KO[t.style];
  return `<h2><span class="swatch" style="background:${t.color}"></span> ${d.name} <span class="team">${t.ko}</span></h2>` +
    (today && rank !== null ? `<p class="dim">오늘 ${rank}위 · ${today.pts}점 · ${today.wins}승</p>` : '') +
    `<div class="style-row"><b>${ds.name}</b> <span class="dim">${ds.desc}</span></div>` +
    `<div class="style-row"><b>${ts.name}</b> <span class="dim">팀 · ${ts.desc}</span></div>` +
    '<h3>선수</h3>' + bar('속도', d.pace, 'var(--ink)') + bar('빗길', d.wet, 'var(--ink)') + bar('타이어 관리', d.tyre, 'var(--ink)') + bar('안정', d.stability, 'var(--ink)') +
    '<h3>차</h3>' + bar('직선', t.power, t.color) + bar('코너', t.grip, t.color) + bar('피트 크루', t.crew, t.color) +
    `<div class="sheet-actions"><button type="button" class="plain-btn" data-act="close">닫기</button>` +
    (following ? '<button type="button" class="ink-btn" data-act="unfollow">중계로 돌아가기</button>' : '<button type="button" class="ink-btn" data-act="follow">이 차 따라가기</button>') +
    '</div>';
}

export interface CardOpts {
  following: boolean;
  today: Standing | null;
  rank: number | null;
  onFollow(): void;
  onUnfollow(): void;
}

export function openCard(car: number, o: CardOpts): void {
  const dlg = document.createElement('dialog');
  dlg.className = 'sheet';
  dlg.innerHTML = `<div class="sheet-body card">${cardHtml(car, o.following, o.today, o.rank)}</div>`;
  const close = () => { dlg.close(); dlg.remove(); };
  dlg.addEventListener('cancel', close);
  dlg.onclick = (e) => {
    if (e.target === dlg) return close(); // 바깥(어두운 곳)을 누르면 닫는다
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (!act) return;
    close();
    if (act === 'follow') o.onFollow();
    if (act === 'unfollow') o.onUnfollow();
  };
  document.body.append(dlg);
  dlg.showModal();
}
