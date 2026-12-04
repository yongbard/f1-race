// 탭: 순위 / 베팅 / 정보 / 후원 / 내 정보
export type Tab = 'board' | 'bet' | 'intel' | 'sponsor' | 'me';

export function initTabs(el: HTMLElement, onChange: (tab: Tab) => void): void {
  const tabs: [Tab, string][] = [['board', '순위'], ['bet', '베팅'], ['intel', '정보'], ['sponsor', '후원'], ['me', '내 정보']];
  el.innerHTML = tabs.map(([id, label], i) => `<button data-tab="${id}"${i ? '' : ' class="on"'}>${label}</button>`).join('');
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
