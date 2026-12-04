// 탭: 경기(실시간 순위표) / 베팅 / 정보 / 후원 / 랭킹 / 내 정보
export type Tab = 'board' | 'bet' | 'intel' | 'sponsor' | 'rank' | 'me';
export const TAB_LABELS: [Tab, string][] = [['board', '경기'], ['bet', '베팅'], ['intel', '정보'], ['sponsor', '후원'], ['rank', '랭킹'], ['me', '내 정보']];

export function initTabs(el: HTMLElement, onChange: (tab: Tab) => void): void {
  el.innerHTML = TAB_LABELS.map(([id, label], i) => `<button data-tab="${id}"${i ? '' : ' class="on"'}>${label}</button>`).join('');
  el.onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    for (const x of el.querySelectorAll('button')) x.classList.toggle('on', x === b);
    onChange(b.dataset.tab as Tab);
  };
}

/** 코드에서 탭 바꾸기 (다음 경기 줄의 [베팅하기]) */
export function selectTab(el: HTMLElement, tab: Tab): void {
  el.querySelector<HTMLButtonElement>(`button[data-tab="${tab}"]`)?.click();
}
