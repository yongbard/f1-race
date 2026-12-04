// 화면: 서버 시각보다 DELAY_MS 늦게, 30fps 로 그린다.
import { DELAY_MS } from '../shared/protocol';
import { phaseAt } from '../sim/schedule';
import { RACE_SECONDS } from '../sim/race';
import { Net, type Full, type State } from './net';
import { carStates, wetAt, type CarState } from './playback';
import { drawSide, drawBanner } from './draw/side';
import { displayTime, leaderFinish, slowing, SLOW_AFTER } from './finish';
import { DRIVERS } from '../sim/grid';
import { stepLanes, type LaneState } from './draw/lanes';
import { drawMinimap } from './draw/minimap';
import { drawChase } from './draw/chase';
import { drawPodium } from './draw/podium';
import { renderBoard } from './ui/board';
import { initTabs, selectTab, type Tab } from './ui/tabs';
import { renderNext, courseText, WEATHER } from './ui/next';
import { makeAuth } from './auth';
import { openLogin, loginOnStart } from './ui/login';
import { openBetSheet } from './ui/betsheet';
import { settledNow } from './settle';
import { renderMe } from './ui/me';
import { renderRank } from './ui/rank';
import { openCard } from './ui/card';
import { renderIntel } from './ui/intel';
import { renderSponsor, openSponsorSheet } from './ui/sponsor';
import { nextBarHtml, noticeHtml, GUIDE_HTML, guideSeen, markGuideSeen, type NextState } from './ui/top';
import { roundLabel, won } from './ui/ko';
import { BET_MSG } from './ui/betsheet';
import { isOpener } from '../shared/economy';
import type { BetView, FameRow, Look, SeasonInfo, SponsorInfo } from '../shared/protocol';
import type { IntelWhat } from '../shared/spend';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const main = $<HTMLCanvasElement>('main').getContext('2d')!;
const mini = $<HTMLCanvasElement>('mini').getContext('2d')!;
const hudLeft = $('hud-left'), hudRight = $('hud-right'), camtag = $('camtag');
const noticeEl = $('notice'), nextbar = $('nextbar'), guide = $('guide');
const board = $('board'), bet = $('bet'), intel = $('intel'), sponsorPanel = $('sponsor'), rankPanel = $('rank'), mePanel = $('me'), moneyBtn = $<HTMLButtonElement>('money'), toastEl = $('toast');

const url = import.meta.env.VITE_SERVER_URL ?? 'ws://127.0.0.1:8787/ws';
let state: State | null = null;
let prev: Full | null = null; // 화면이 아직 지난 회차를 그리는 동안 쓴다
let cam: number | null = null;
let tab: Tab = 'board';
let frame = 0;
let lanes = new Map<number, LaneState>(); // 차마다 줄 (옆 화면·1인칭), 회차가 바뀌면 새로
let lanesRound = -1;
let holdResult = false; // 결승 슬로모션·우승 띠를 보여 주는 동안 결과 알림을 미룬다
const resultQueue: string[] = [];

const auth = makeAuth();
const net = new Net(url, (s) => {
  if (state && s.cur.round !== state.cur.round) prev = state.cur;
  const done = state?.me && s.me ? settledNow(state.me.bets, s.me.bets) : null;
  if (done) {
    const msg = `${roundLabel(done.round)} 결과: ${done.paid ? won(done.paid) + ' 받았어요' : '못 맞혔어요'} (건 돈 ${won(done.staked)})`;
    if (holdResult) resultQueue.push(msg); // 결승 장면이 끝난 뒤에 띄운다
    else toast(msg);
  }
  state = s;
  renderMoney();
  noticeEl.innerHTML = noticeHtml(s.notice);
  noticeEl.hidden = !s.notice;
}, () => auth?.token() ?? Promise.resolve(null));
auth?.onChange(() => {
  net.reauth();
  renderMoney();
  if (tab === 'me' || tab === 'rank') setTimeout(() => void loadMe(), 1000); // 로그인·로그아웃 뒤 내 기록을 다시
  if (tab === 'sponsor') setTimeout(() => void loadSponsor(), 1000);
});
if (auth) void loginOnStart(auth);

// 머리줄 오른쪽: 로그인했으면 내 돈, 아니면 [로그인] (로그인 서버가 없으면 숨김)
function renderMoney() {
  const me = state?.me;
  moneyBtn.hidden = !auth;
  moneyBtn.textContent = me ? `내 돈 ${won(me.money)}` : auth?.name() ? '내 돈 …' : '로그인';
  moneyBtn.classList.toggle('in', !!me);
}
moneyBtn.onclick = () => {
  if (auth && !state?.me && !auth.name()) openLogin(auth);
};
renderMoney();

let toastTimer: number | undefined;
function toast(text: string) {
  toastEl.textContent = text;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toastEl.hidden = true), 3000);
}

// 베팅 탭에 넘기는 것: 내 정보, 드라이버를 누르면 베팅 창
function nextCtx() {
  return {
    me: state?.me ?? null,
    canLogin: !!auth,
    onLogin: () => auth && openLogin(auth),
    onPick: (car: number) => {
      const next = nextOf(phaseAt(net.serverNow() - DELAY_MS).round);
      const me = state?.me;
      if (!next?.odds || !me) return;
      openBetSheet({
        round: next.round, car, odds: next.odds, money: me.money,
        usedStake: me.bets.filter((b) => b.round === next.round).reduce((a, b) => a + b.stake, 0),
        place: (b) => net.request({ t: 'bet', bet: b }).then((r) => (r.ok && net.refresh(), r)),
        onPlaced: toast,
      });
    },
    onCancel: (bet: number) => void net.request({ t: 'cancel', bet }).then((r) => {
      toast(r.ok ? '취소했어요. 건 돈을 돌려받았어요' : r.code === 'closed' ? '이미 출발해서 취소할 수 없어요' : BET_MSG[r.code ?? 'network'] ?? '취소할 수 없어요');
      if (r.ok) net.refresh();
    }),
  };
}

// 정보 탭에 넘기는 것: 사면 바로 sync 로 돈을 받는다
function intelCtx() {
  return {
    me: state?.me ?? null,
    canLogin: !!auth,
    onLogin: () => auth && openLogin(auth),
    buy: (round: number, what: IntelWhat) => net.request({ t: 'intel', round, what }).then((r) => (r.ok && net.refresh(), r)),
  };
}

// 화면에 보이는 회차에 내가 건 드라이버
function mineIn(round: number): Set<number> {
  return new Set(state?.me?.bets.filter((b) => b.round === round).map((b) => b.car) ?? []);
}

// 내 정보·랭킹 탭: 열 때와 열려 있는 동안 30초마다 서버에 묻는다 (오늘 순위·명예의 전당은 랭킹, 내 기록은 내 정보)
const meData: { season: SeasonInfo | null; fame: FameRow[] | null; history: BetView[] | null } = { season: null, fame: null, history: null };
let meTimer: number | undefined;
function drawMe() {
  renderMe(mePanel, {
    ...meData, me: state?.me ?? null, now: net.serverNow(), canLogin: !!auth,
    onLogin: () => auth && openLogin(auth),
    onLogout: () => void auth?.signOut(),
    onShop: (item: string) => void spend({ t: 'shop', item }),
    onWear: (look: Look) => void spend({ t: 'wear', look }),
  });
}
// 꾸미기 사기·달기: 바로 sync 로 돈·모양을 받고 내 정보 탭을 다시 그린다
const DECO_MSG: Record<string, string> = { money: '돈이 모자라요', owned: '이미 있어요', network: '연결이 안 돼요', bad: '달 수 없어요', banned: '이용이 정지된 계정이에요' };
async function spend(msg: { t: 'shop'; item: string } | { t: 'wear'; look: Look }) {
  const r = await net.request(msg);
  if (!r.ok) return toast(DECO_MSG[r.code ?? ''] ?? '할 수 없어요');
  net.refresh();
  setTimeout(() => { if (tab === 'me') { drawMe(); void loadMe(); } }, 500);
}

async function loadMe() {
  const [s, f, h] = await Promise.all([
    net.request({ t: 'info', what: 'season' }),
    net.request({ t: 'info', what: 'fame' }),
    state?.me ? net.request({ t: 'info', what: 'history' }) : Promise.resolve(null),
  ]);
  if (s.ok) meData.season = s.data as SeasonInfo;
  if (f.ok) meData.fame = f.data as FameRow[];
  meData.history = h?.ok ? (h.data as BetView[]) : null;
  if (tab === 'me') drawMe();
  if (tab === 'rank') drawRank();
}
function drawRank() {
  renderRank(rankPanel, { season: meData.season, fame: meData.fame, myName: state?.me?.name ?? null, now: net.serverNow() }, openDriverCard);
}

// 선수 카드: 순위표·랭킹의 선수 줄을 누르면. 오늘 성적은 받아 둔 랭킹에서
function openDriverCard(car: number) {
  const ds = meData.season?.drivers ?? [];
  const i = ds.findIndex((x) => x.id === car);
  if (!meData.season) void loadMe();
  openCard(car, {
    following: cam === car,
    today: i >= 0 ? ds[i] : null,
    rank: i >= 0 ? i + 1 : null,
    onFollow: () => { setCam(car); selectTab($('tabs'), 'board'); },
    onUnfollow: () => setCam(null),
  });
}

// 후원 탭: 열 때와 열려 있는 동안 30초마다, 후원한 뒤 바로 서버에 묻는다
let sponsorInfo: SponsorInfo | null = null;
function drawSponsor() {
  renderSponsor(sponsorPanel, sponsorInfo, {
    me: state?.me ?? null,
    canLogin: !!auth,
    onLogin: () => auth && openLogin(auth),
    onPick: (team) => {
      const row = sponsorInfo?.teams.find((t) => t.team === team);
      const me = state?.me;
      if (!row || !me) return;
      openSponsorSheet({
        row, hour: sponsorInfo!.hour, money: me.money,
        used: sponsorInfo!.mine.filter((m) => m.hour === sponsorInfo!.hour).reduce((a, m) => a + m.amount, 0),
        send: (amount) => net.request({ t: 'sponsor', team, amount }).then((r) => (r.ok && (net.refresh(), void loadSponsor()), r)),
        onDone: toast,
      });
    },
  });
}
async function loadSponsor() {
  const r = await net.request({ t: 'info', what: 'sponsor' });
  if (r.ok) sponsorInfo = r.data as SponsorInfo;
  if (tab === 'sponsor') drawSponsor();
}

initTabs($('tabs'), (t) => {
  tab = t;
  board.hidden = t !== 'board';
  bet.hidden = t !== 'bet';
  intel.hidden = t !== 'intel';
  sponsorPanel.hidden = t !== 'sponsor';
  rankPanel.hidden = t !== 'rank';
  mePanel.hidden = t !== 'me';
  clearInterval(meTimer);
  if (t === 'me' || t === 'rank') {
    if (t === 'me') drawMe();
    else drawRank();
    void loadMe();
    meTimer = window.setInterval(() => void loadMe(), 30_000);
  }
  if (t === 'sponsor') {
    drawSponsor();
    void loadSponsor();
    meTimer = window.setInterval(() => void loadSponsor(), 30_000);
  }
  if (t === 'intel') renderIntel(intel, nextOf(phaseAt(net.serverNow() - DELAY_MS).round), net.serverNow(), intelCtx());
  if (t === 'bet') renderNext(bet, nextOf(phaseAt(net.serverNow() - DELAY_MS).round), net.serverNow(), nextCtx());
});

function setCam(car: number | null) {
  cam = car;
  camtag.textContent = car === null ? '중계' : '따라가기';
}

// 처음 온 사람 안내 (한 번 닫으면 다시 안 나온다)
if (!guideSeen()) {
  guide.innerHTML = GUIDE_HTML;
  guide.hidden = false;
  guide.onclick = (e) => {
    if (!(e.target as HTMLElement).closest('[data-act="guide-close"]')) return;
    markGuideSeen();
    guide.hidden = true;
  };
}

// 다음 경기 줄: 남은 시간, 지금 할 수 있는 일, [베팅하기]
function renderNextBar(next: Full | null) {
  const now = net.serverNow();
  const st: NextState = !next?.pub || next.startAt <= now ? 'wait' : isOpener(next.round) ? 'opener' : !state?.me ? (auth ? 'login' : 'busy') : !next.odds ? 'busy' : 'open';
  nextbar.innerHTML = nextBarHtml(next ? next.startAt - now : 0, st);
}
nextbar.onclick = (e) => {
  if (!(e.target as HTMLElement).closest('[data-act="go-bet"]')) return;
  if (!state?.me && auth) return openLogin(auth);
  selectTab($('tabs'), 'bet');
};

function shown(round: number): Full | null {
  if (state?.cur.round === round) return state.cur;
  if (prev?.round === round) return prev;
  return null;
}

// 화면에 보이는 회차의 다음 회차
function nextOf(round: number): Full | null {
  if (state?.cur.round === round + 1) return state.cur;
  if (state?.next?.round === round + 1) return state.next;
  return null;
}

function tick() {
  frame++;
  const ph = phaseAt(net.serverNow() - DELAY_MS);
  const r = shown(ph.round);
  const next = nextOf(ph.round);
  if (tab === 'bet' && frame % 30 === 1) renderNext(bet, next, net.serverNow(), nextCtx());
  if (tab === 'intel' && frame % 30 === 1) renderIntel(intel, next, net.serverNow(), intelCtx());
  if (frame % 15 === 1) renderNextBar(next);
  if (!r?.pub || !r.race) {
    hudLeft.textContent = net.full ? '자리가 꽉 찼어요 · 잠시 뒤 다시 연결' : net.connected ? '경기 준비 중…' : '연결 중…';
    hudRight.textContent = '';
    return;
  }
  const real = ph.elapsed / 1000;
  const tFin = leaderFinish(r.race);
  const td = displayTime(real, tFin); // 결승 앞뒤는 느리게
  const t = Math.min(td, RACE_SECONDS);
  holdResult = tFin !== null && td < Math.min(RACE_SECONDS, tFin + SLOW_AFTER + 1.5);
  if (!holdResult && resultQueue.length) toast(resultQueue.shift()!);
  const states: CarState[] = carStates(r.pub, r.race, t);
  const wet = wetAt(r.race, t);
  if (lanesRound !== r.round) { lanes = new Map(); lanesRound = r.round; }
  lanes = stepLanes(lanes, states);

  if (ph.phase === 'podium' && td >= RACE_SECONDS && r.race.finish) {
    // 시상: 시상대 + 최종 순위 + 미니맵에 다음 코스
    drawPodium(main, r.race.finish, frame);
    hudLeft.textContent = `${roundLabel(r.round)} 결과`;
    hudRight.textContent = next?.pub
      ? `다음: ${courseText(next.pub.track)} · ${WEATHER[next.pub.weather]}`
      : '';
    if (next?.pub) drawMinimap(mini, next.pub.track, [], null);
    camtag.textContent = '시상';
  } else {
    const slow = r.race.sc.some((s) => t >= s.from && t < s.to);
    const lap = Math.min(r.pub.laps, Math.max(1, Math.floor(states[0].dist) + 1));
    hudLeft.textContent = `${roundLabel(r.round)} · ${lap} / ${r.pub.laps}바퀴${slow ? ' · 안전차' : ''}`;
    hudRight.textContent = wet > 0.3 ? WEATHER.rain : WEATHER[r.pub.weather === 'rain' ? 'cloud' : r.pub.weather];
    const focus = cam !== null && states.some((s) => s.car === cam && !s.retired) ? cam : null;
    const slowMo = slowing(real, tFin);
    if (focus === null) drawSide(main, states, lanes, wet, frame, null, slow || slowMo, r.pub.laps);
    else drawChase(main, r.pub.track, states, lanes, focus, wet, frame, r.pub.laps);
    if (tFin !== null && td >= tFin && td < tFin + SLOW_AFTER + 1.5) drawBanner(main, `우승 ${DRIVERS[states[0].car].ko}`);
    drawMinimap(mini, r.pub.track, states, cam, mineIn(r.round));
    camtag.textContent = focus === null ? '중계' : '따라가기';
  }
  if (tab === 'board' && frame % 15 === 1)
    renderBoard(board, states, cam, openDriverCard, mineIn(r.round));
}

let last = 0;
function loop(ts: number) {
  if (ts - last >= 1000 / 30) {
    last = ts;
    tick();
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
