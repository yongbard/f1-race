// 관리자 페이지의 HTML 조각: 서버 상태, 사용자 목록, 관리자 기록. 권한 검사는 서버가 한다.
import { ODDS_RUNS } from '../../sim/odds';
import type { AdminLogRow, AdminStatus, AdminUser } from '../../shared/protocol';
import { esc } from './look';
import { roundLabel, won } from './ko';

const clock = (ms: number) => new Date(ms).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Seoul' });
const STATUS: Record<string, string> = { prepped: '준비', ready: '배당 완료', raced: '경기 중·끝', settled: '정산 끝' };
const OP: Record<string, string> = { give: '돈 주기', ban: '정지', unban: '정지 풀기', rename: '이름 바꾸기', void: '회차 무효', notice: '공지', reset: '전체 리셋' };

export function statusHtml(s: AdminStatus): string {
  return `<p>접속 ${s.sockets}명 · ${roundLabel(s.round)} (${STATUS[s.roundStatus ?? ''] ?? '없음'})</p>` +
    `<p class="dim">다음 경기: ${STATUS[s.nextStatus ?? ''] ?? '없음'}${s.oddsRuns !== null && s.nextStatus === 'prepped' ? ` · 배당 ${s.oddsRuns} / ${ODDS_RUNS}` : ''}` +
    ` · 마지막 알람 ${s.lastAlarm ? clock(s.lastAlarm) : '아직 없음'}</p>`;
}

export function usersHtml(users: AdminUser[]): string {
  if (!users.length) return '<p class="dim">찾는 사용자가 없어요</p>';
  return users.map((u) =>
    `<div class="row admin-user" data-uid="${esc(u.uid)}"><span class="name">${esc(u.name)}${u.banned ? ' <span class="bad">정지됨</span>' : ''}` +
    `<br><span class="dim">${esc(u.uid)}</span></span><span class="num">${won(u.money)}</span>` +
    `<span class="admin-acts"><button class="plain-btn small" data-act="give">돈</button>` +
    `<button class="plain-btn small" data-act="rename">이름</button>` +
    `<button class="plain-btn small" data-act="ban" data-on="${u.banned ? 0 : 1}">${u.banned ? '정지 풀기' : '정지'}</button></span></div>`).join('');
}

export function logHtml(rows: AdminLogRow[]): string {
  if (!rows.length) return '<p class="dim">기록이 없어요</p>';
  return rows.map((r) =>
    `<div class="row"><span class="pos">${clock(r.at)}</span><span class="name">${OP[r.op] ?? esc(r.op)}${r.target ? ` · ${esc(r.target)}` : ''}` +
    `${r.amount !== null && r.op === 'give' ? ` · ${r.amount > 0 ? '+' : ''}${won(r.amount)}` : r.amount !== null ? ` · ${r.amount}건` : ''}` +
    `${r.reason ? `<br><span class="dim">${esc(r.reason)}</span>` : ''}</span></div>`).join('');
}

/** 리셋 확인 문구를 그대로 쳤나 */
export const resetReady = (text: string) => text === '리셋';
