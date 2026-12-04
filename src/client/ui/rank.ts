// 랭킹 탭: 오늘 돈 순위, 오늘 선수 순위(누르면 선수 카드), 오늘 팀 순위, 명예의 전당. 데이터는 내 정보와 같은 season·fame 요청.
import { DRIVERS, TEAMS } from '../../sim/grid';
import { seasonStartMs } from '../../shared/economy';
import type { FameRow, SeasonInfo, Standing } from '../../shared/protocol';
import { lookName } from './look';
import { won } from './ko';

export interface RankData {
  season: SeasonInfo | null;
  fame: FameRow[] | null;
  myName: string | null;
  now: number;
}

// 지난 날들의 돈 1 ~ 3위 횟수
const trophies = (t: number[]) => t.map((n, i) => (n ? `<span class="medal m${i + 1}">${i + 1}위${n > 1 ? '×' + n : ''}</span>` : '')).join('');
/** 시즌 번호 → 날짜 (시즌 0 = 11월 30일) */
const dayText = (s: number) => new Date(seasonStartMs(s)).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' });

function standings(rows: Standing[], name: (id: number) => string, top: number, car = false): string {
  if (!rows.length) return '<p class="dim">아직 경기가 없어요</p>';
  return rows.slice(0, top).map((r, i) =>
    `<div class="row"${car ? ` data-car="${r.id}"` : ''}><span class="pos num">${i + 1}위</span><span class="name">${name(r.id)}</span><span class="odd num">${r.pts}점</span><span class="odd num">${r.wins}승</span></div>`).join('');
}

function fameText(rows: FameRow[]): string {
  if (!rows.length) return '<p class="dim">오늘이 끝나면 여기에 남아요</p>';
  const seasons = [...new Set(rows.map((r) => r.season))];
  return seasons.map((s) => {
    const of = (k: FameRow['kind']) => rows.filter((r) => r.season === s && r.kind === k);
    const money = of('money').map((r) => `<span class="medal m${r.rank}">${r.rank}위</span> ${lookName(r.who, r.look)} ${won(r.value)}`).join(' · ');
    const drv = of('driver')[0], team = of('team')[0];
    return `<div class="fame"><b>${dayText(s)}</b><p>${money}</p>` +
      `<p class="dim">1위 선수 ${drv ? DRIVERS[Number(drv.who)].ko : '-'} · 1위 팀 ${team ? TEAMS[Number(team.who)].ko : '-'}</p></div>`;
  }).join('');
}

export function rankHtml(d: RankData): string {
  const s = d.season;
  if (!s) return '<p class="dim">불러오는 중…</p>';
  const players = s.players.length
    ? s.players.map((p, i) => `<div class="row${p.name === d.myName ? ' mine' : ''}"><span class="pos num">${i + 1}위</span>` +
        `<span class="name">${lookName(p.name, p.look)} ${trophies(p.trophies)}</span><span class="gap num">${won(p.money)}</span></div>`).join('')
    : '<p class="dim">아직 아무도 없어요</p>';
  return `<h3>오늘 돈 순위</h3>${players}` +
    `<h3>오늘 선수 순위</h3>${standings(s.drivers, (id) => `${DRIVERS[id].ko} <span class="team">${TEAMS[DRIVERS[id].team].ko}</span>`, 22, true)}` +
    '<p class="dim">선수를 누르면 정보를 볼 수 있어요</p>' +
    `<h3>오늘 팀 순위</h3>${standings(s.teams, (id) => `<span class="bar" style="background:${TEAMS[id].color}"></span> ${TEAMS[id].ko}`, 11)}` +
    `<h3>명예의 전당</h3>${d.fame ? fameText(d.fame) : '<p class="dim">불러오는 중…</p>'}`;
}

export function renderRank(el: HTMLElement, d: RankData, onDriver: (car: number) => void): void {
  el.innerHTML = rankHtml(d);
  el.onclick = (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.row[data-car]');
    if (row) onDriver(Number(row.dataset.car));
  };
}
