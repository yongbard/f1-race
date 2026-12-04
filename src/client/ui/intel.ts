// 정보 탭: 다음 회차의 숨은 값(날씨 변화 확률, 팀별 타이어 계획, 드라이버 컨디션)을 사서 본다. 산 사람에게만 보인다.
import { DRIVERS, TEAMS } from '../../sim/grid';
import type { RoundPublic, Tyre } from '../../sim/round';
import { isOpener } from '../../shared/economy';
import { INTEL_WHATS, intelPrice, type IntelWhat } from '../../shared/spend';
import type { IntelData, Me } from '../../shared/protocol';
import type { Answer, Full } from '../net';

export interface IntelCtx {
  me: Me | null;
  canLogin: boolean;
  onLogin(): void;
  buy(round: number, what: IntelWhat): Promise<Answer>;
}

const CARD: Record<IntelWhat, [string, string]> = {
  weather: ['날씨 예보', '경기 중에 날씨가 바뀔 확률'],
  tyres: ['팀별 타이어 계획', '출발 타이어와 계획한 교체 바퀴'],
  form: ['드라이버 컨디션', '이번 경기의 숨은 컨디션 (바퀴당 초, 빼기가 빠름)'],
};
const TYRE: Record<Tyre, string> = { S: '소프트', H: '하드', W: '비 타이어' };
export const INTEL_MSG: Record<string, string> = {
  money: '돈이 모자라요', closed: '이미 출발했어요', opener: '개막전은 정보가 없어요', network: '연결이 안 돼요', login: '로그인이 필요해요',
};

export function intelText(data: IntelData, pub: RoundPublic): string {
  if (data.what === 'weather') {
    const pct = Math.round(data.chance * 100);
    return `<p>경기 중 ${pub.weather === 'rain' ? '비가 그칠' : '비가 올'} 확률 ${pct}%</p>`;
  }
  if (data.what === 'tyres') {
    return data.plan.map((p, t) => {
      const text = p.start === 'W' ? '비 타이어 출발' : p.pitLap === null ? `${TYRE[p.start]}로 끝까지` : `${TYRE[p.start]} 출발, ${p.pitLap}바퀴 끝에 새 소프트로`;
      return `<div class="row"><span class="bar" style="background:${TEAMS[t].color}"></span><span class="name">${TEAMS[t].name}</span><span>${text}</span></div>`;
    }).join('');
  }
  return data.condition.map((c, car) => [c, car]).sort((a, b) => a[0] - b[0]).map(([c, car]) => {
    const d = DRIVERS[car];
    const v = `${c > 0 ? '+' : c < 0 ? '−' : ''}${Math.abs(c).toFixed(2)}`;
    return `<div class="row"><span class="bar" style="background:${TEAMS[d.team].color}"></span><span class="name">${d.code} <span class="team">${TEAMS[d.team].name}</span></span>` +
      `<span class="odd ${c < 0 ? 'good' : c > 0 ? 'bad' : ''}">${v}</span></div>`;
  }).join('');
}

// 산 정보는 회차·종류별로 메모리에 둔다. 새로고침 뒤에는 me.intel 을 보고 서버에서 다시 받는다(무료)
const got = new Map<string, IntelData>();
const asking = new Set<string>();
let msg = '';
let shownKey = '';

export function renderIntel(el: HTMLElement, next: Full | null, now: number, ctx: IntelCtx): void {
  if (!next?.pub) {
    el.innerHTML = '<p class="dim">다음 경기 준비 중…</p>';
    shownKey = '';
    return;
  }
  const { round, pub } = next;
  const open = !!ctx.me && !isOpener(round) && next.startAt > now;
  for (const it of ctx.me?.intel ?? []) {
    const k = `${it.round}:${it.what}`;
    if (it.round === round && !got.has(k) && !asking.has(k) && open) {
      asking.add(k);
      void ctx.buy(round, it.what).then((a) => {
        asking.delete(k);
        if (a.ok) got.set(k, a.data as IntelData);
        shownKey = '';
      });
    }
  }
  const key = `${round}|${open}|${ctx.me?.money}|${INTEL_WHATS.map((w) => got.has(`${round}:${w}`)).join()}|${msg}`;
  if (key === shownKey) return;
  shownKey = key;
  const head = `<p><b>다음 경기 R#${round}</b> 의 숨은 정보 · 산 사람에게만 보여요</p>` +
    (isOpener(round) ? '<p class="dim">개막전은 정보가 없어요</p>' : '') +
    (!ctx.me ? `<p class="dim">${ctx.canLogin ? '로그인하면 살 수 있어요' : '구경 중'}</p>` : '');
  const cards = INTEL_WHATS.map((what) => {
    const data = got.get(`${round}:${what}`);
    const [title, desc] = CARD[what];
    const btn = data ? '' : `<button class="plain-btn small" data-buy="${what}"${open ? '' : ' disabled'}>💰${intelPrice(what, round)} 사기</button>`;
    return `<div class="intel"><div class="intel-head"><b>${title}</b>${btn}</div><p class="dim">${desc}</p>${data ? intelText(data, pub) : ''}</div>`;
  }).join('');
  el.innerHTML = head + `<p class="sheet-msg">${msg}</p>` + cards +
    (!ctx.me && ctx.canLogin ? '<button class="ink-btn small" data-act="login">로그인</button>' : '');
  el.onclick = (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-act="login"]')) return ctx.onLogin();
    const b = t.closest<HTMLButtonElement>('[data-buy]');
    if (!b || b.disabled) return;
    const what = b.dataset.buy as IntelWhat;
    b.disabled = true;
    void ctx.buy(round, what).then((a) => {
      if (a.ok) got.set(`${round}:${what}`, a.data as IntelData);
      msg = a.ok ? '' : INTEL_MSG[a.code ?? ''] ?? '살 수 없어요';
      shownKey = '';
    });
  };
}
