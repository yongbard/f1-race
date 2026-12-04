// 꾸민 이름: 응원 깃발(팀 색 ⚑), 닉네임 색, 칭호. 색은 번호로만 받아 정해진 색표에서 고른다.
import { TEAMS } from '../../sim/grid';
import { COLORS, titleText } from '../../shared/spend';
import type { Look } from '../../shared/protocol';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pick = <T>(list: readonly T[], i: number | null) => (i !== null && Number.isInteger(i) && i >= 0 && i < list.length ? list[i] : null);

export function lookName(name: string, look: Look | null): string {
  const flag = pick(TEAMS, look?.flag ?? null);
  const color = pick(COLORS, look?.color ?? null);
  const title = look?.title ? titleText(look.title) : null;
  return (flag ? `<span class="flag" style="color:${flag.color}">⚑</span>` : '') +
    (color ? `<span style="color:${color}">${esc(name)}</span>` : esc(name)) +
    (title ? ` <span class="title">${esc(title)}</span>` : '');
}
