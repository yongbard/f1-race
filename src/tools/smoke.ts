// 서버 확인: sync 두 번(6초 간격)으로 이어 받기를 보고, 토큰을 주면 로그인 → 다음 회차에 100 걸기 → 취소 → 내 돈·베팅 → 순위, 후원, 정보, 관리자 거절까지 본다.
// npm run smoke [-- 주소 [토큰]]   로컬 dev 서버는 토큰 dev:{아이디} (.dev.vars 의 DEV_AUTH=1)
import type { ServerMsg, StateMsg, Reply, SeasonInfo, SponsorInfo, IntelData } from '../shared/protocol';
import { DRIVERS } from '../sim/grid';

const url = process.argv[2] ?? 'ws://127.0.0.1:8787/ws';
const token = process.argv[3];
const ws = new WebSocket(url);
let waitState: ((m: StateMsg) => void) | null = null;
const waitReply = new Map<number, (r: Reply) => void>();
let id = 0;

ws.addEventListener('message', (e) => {
  const m = JSON.parse(String(e.data)) as ServerMsg;
  if (m.t === 'state') waitState?.(m);
  else waitReply.get(m.id)?.(m);
});
ws.addEventListener('error', () => { console.error('연결 실패'); process.exit(1); });

const sync = (have: number) => new Promise<StateMsg>((ok) => { waitState = ok; ws.send(JSON.stringify({ t: 'sync', have, known: [] })); });
const ask = (m: object) => new Promise<Reply>((ok) => { const i = ++id; waitReply.set(i, ok); ws.send(JSON.stringify({ ...m, id: i })); });
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const check = (ok: boolean, what: string) => { console.log(`${ok ? 'OK' : 'FAIL'}: ${what}`); if (!ok) process.exitCode = 1; };

function show(m: StateMsg) {
  const r = m.cur.race;
  const crossings = r ? r.cross.reduce((s, c) => s + c.length, 0) : 0;
  console.log(`회차 ${m.cur.round} 경과 ${((m.now - m.cur.startAt) / 1000).toFixed(1)}s | race ${r ? `from ${r.from} upTo ${r.upTo} 통과 ${crossings}` : '없음'}` +
    ` | next ${m.next ? `회차 ${m.next.round} odds ${m.next.odds ? '있음' : 'null'}` : '없음'}` +
    ` | me ${m.me ? `${m.me.name} 💰${m.me.money} 베팅 ${m.me.bets.length}` : '없음'}`);
}

ws.addEventListener('open', async () => {
  if (token) {
    const r = await ask({ t: 'auth', token });
    check(r.ok, `로그인 ${JSON.stringify(r.data ?? r.code)}`);
  }
  const a = await sync(-1);
  show(a);
  await sleep(6000);
  const b = await sync(a.cur.race?.upTo ?? -1);
  show(b);
  check(!a.cur.race || !b.cur.race || b.cur.race.from === a.cur.race.upTo || b.cur.round !== a.cur.round, '이어 받기');
  if (token) {
    let s = b;
    for (let i = 0; i < 60 && !s.next?.odds; i++) { await sleep(3000); s = await sync(-1); } // 다음 회차 배당 기다리기
    show(s);
    const next = s.next!;
    const fav = DRIVERS.map((_, c) => c).sort((x, y) => next.odds!.win[x] - next.odds!.win[y])[0];
    const before = s.me!.money;
    const r = await ask({ t: 'bet', bet: { round: next.round, kind: 'win', car: fav, other: null, stake: 100 } });
    check(r.ok, `R#${next.round} ${DRIVERS[fav].code} 우승 100 걸기 ${r.code ?? ''}`);
    const after = await sync(-1);
    show(after);
    check(after.me!.money === before - 100 && after.me!.bets.some((x) => x.round === next.round && x.car === fav), '돈 100 빠지고 내 베팅에 보임');
    check('notice' in after, `상태에 공지 칸 (${JSON.stringify(after.notice)})`);
    check(typeof after.shift === 'number', `상태에 시즌 시작 정시 (${after.shift} 회차)`);
    // 4단계: 출발 전 취소 → 돈이 돌아온다 (다시 걸어 둔다)
    const mineBet = after.me!.bets.find((x) => x.round === next.round && x.car === fav)!;
    const cx = await ask({ t: 'cancel', bet: mineBet.id });
    check(cx.ok && (await sync(-1)).me!.money === before, `출발 전 취소 → 돈 돌아옴 ${cx.code ?? ''}`);
    await ask({ t: 'bet', bet: { round: next.round, kind: 'win', car: fav, other: null, stake: 100 } });
    const info = await ask({ t: 'info', what: 'season' });
    check(!!(info.data as SeasonInfo).players.some((p) => p.name === after.me!.name), '시즌 순위에 내 이름');
    const bad = await ask({ t: 'bet', bet: { round: after.cur.round, kind: 'win', car: fav, other: null, stake: 100 } });
    check(!bad.ok && bad.code === 'closed', `지금 회차 베팅은 거절 (${bad.code})`);
    // 1시간 후원 (그 시간 마지막 경기 출발 뒤면 closed), 정보 (같은 정보는 두 번 돈을 빼지 않음), 꾸미기, 관리자 거절
    const si0 = (await ask({ t: 'info', what: 'sponsor' })).data as SponsorInfo;
    const m0 = (await sync(-1)).me!.money;
    const sp = await ask({ t: 'sponsor', team: 3, amount: 50 });
    if (si0.open) {
      check(sp.ok && (await sync(-1)).me!.money === m0 - 50, `후원 50 → 돈 줄어듦 ${sp.code ?? ''}`);
      const si = await ask({ t: 'info', what: 'sponsor' });
      check(!!(si.data as SponsorInfo).mine.some((x) => x.team === 3 && x.amount >= 50), '후원 정보에 내 후원');
    } else check(!sp.ok && sp.code === 'closed', `마감 뒤 후원은 거절 (${sp.code})`);
    const ad = await ask({ t: 'admin', op: { op: 'status' } });
    check(!ad.ok && ad.code === 'bad', `관리자가 아니면 관리 거절 (${ad.code})`);
    const m1 = (await sync(-1)).me!.money;
    const f1 = await ask({ t: 'intel', round: next.round, what: 'form' });
    const m2 = (await sync(-1)).me!.money;
    const f2 = await ask({ t: 'intel', round: next.round, what: 'form' });
    const m3 = (await sync(-1)).me!.money;
    check(f1.ok && (f1.data as IntelData & { what: 'form' }).condition.length === 22, `컨디션 정보 22명 (${m1} → ${m2}) ${f1.code ?? ''}`);
    check(f2.ok && m3 === m2, '같은 정보를 다시 받아도 돈 그대로');
    const now = await ask({ t: 'intel', round: after.cur.round, what: 'form' });
    check(!now.ok && now.code === 'closed', `지금 회차 정보는 거절 (${now.code})`);
    const wr = await ask({ t: 'wear', look: { title: 'rank1', color: null, flag: null } });
    check(!wr.ok && wr.code === 'bad', `없는 칭호는 거절 (${wr.code})`);
  }
  ws.close();
});
