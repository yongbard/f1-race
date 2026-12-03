// 탭: 순위 / 베팅 / 내 정보 (정보·후원은 3단계에서)
export type Tab = 'board' | 'bet' | 'me';

export function initTabs(el: HTMLElement, onChange: (tab: Tab) => void): void {
  const tabs: [Tab, string][] = [['board', '순위'], ['bet', '베팅'], ['me', '내 정보']];
  el.innerHTML = tabs.map(([id, label], i) => `<button data-tab="${id}"${i ? '' : ' class="on"'}>${label}</button>`).join('');
  el.onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    for (const x of el.querySelectorAll('button')) x.classList.toggle('on', x === b);
    onChange(b.dataset.tab as Tab);
  };
}
