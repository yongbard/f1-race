// 패독: 회차를 진행하는 Durable Object 하나. 알람 한 번에 일 하나 (CPU 10ms 한도).
// 무엇을 할지는 cycle.ts, 무엇을 보낼지는 view.ts 가 정한다.
import { DurableObject } from 'cloudflare:workers';
import { nextAction, type Action, type Status } from './cycle';
import { buildState, type RoundRow } from './view';
import { roundAt } from '../sim/schedule';
import { randomSeed } from '../sim/rng';
import { makeRound, boostOfPub, type RoundPublic, type RoundSecret } from '../sim/round';
import { runRace } from '../sim/race';
import { newAcc, oddsChunk, finalizeOdds, ODDS_CHUNK, ODDS_RUNS, type OddsAcc } from '../sim/odds';
import type { AdminOp, AdminStatus, Me, Reply } from '../shared/protocol';
import { seasonOf } from '../shared/economy';
import { hourOfRound } from '../shared/spend';
import { parse } from './parse';
import { checkToken } from './auth';
import { pickEvict, betGate, isAdmin, oddsForBet, secretForIntel, MAX_SOCKETS, FULL_CODE, type Att } from './sockets';
import * as A from './admin';
import { migrate, type Db } from './schema';
import * as L from './ledger';
import type { Timeline } from '../sim/race';

const KEEP_ROUNDS = 2520; // 7일
const ODDS_GAP_MS = 500;

export class Paddock extends DurableObject<Env> {
  private sql: SqlStorage;
  private db: Db;
  private cache = new Map<number, RoundRow>();
  private meCache = new Map<string, { round: number; me: Me }>();
  private notice: string | null = null; // 공지 (바뀔 때만 표를 다시 읽는다)
  private lastAlarm = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.db = this.sql as unknown as Db; // SqlStorage 의 제네릭 제약만 다르다
    migrate(this.db, Date.now());
    this.notice = A.notice(this.db);
  }

  private row(n: number): RoundRow | null {
    const hit = this.cache.get(n);
    if (hit) return hit;
    const r = this.sql.exec<{ status: Status; pub: string; odds: string | null; timeline: string | null }>(
      'SELECT status, pub, odds, timeline FROM rounds WHERE round = ?', n).toArray()[0];
    if (!r) return null;
    const row: RoundRow = {
      round: n, status: r.status, pub: JSON.parse(r.pub),
      odds: r.odds ? JSON.parse(r.odds) : null, timeline: r.timeline ? JSON.parse(r.timeline) : null,
    };
    this.cache.set(n, row);
    return row;
  }

  private run(a: Action, now: number): void {
    // 돈이 움직이는 일은 한 트랜잭션으로
    if (a.kind === 'grant' || a.kind === 'close' || a.kind === 'settle' || a.kind === 'payhour') this.meCache.clear(); // 돈이 바뀐다
    if (a.kind === 'grant') return this.ctx.storage.transactionSync(() => L.grantTo(this.db, a.hour));
    if (a.kind === 'close') return this.ctx.storage.transactionSync(() => L.closeSeason(this.db, a.season));
    if (a.kind === 'payhour') return this.ctx.storage.transactionSync(() => L.payHour(this.db, a.hour));
    this.cache.delete(a.round);
    if (a.kind === 'settle') {
      const r = this.sql.exec<{ timeline: string }>('SELECT timeline FROM rounds WHERE round = ?', a.round).one();
      return this.ctx.storage.transactionSync(() => L.settleRound(this.db, a.round, JSON.parse(r.timeline) as Timeline));
    }
    if (a.kind === 'prep') {
      const pubSeed = randomSeed();
      // 후원 효과는 이 회차가 속한 시간의 후원금으로 정하고 이 회차 동안 바꾸지 않는다 (4단계 설계 5.6)
      const { pub, secret } = makeRound(a.round, pubSeed, randomSeed(), L.teamBoost(this.db, hourOfRound(a.round)));
      this.sql.exec('INSERT OR REPLACE INTO rounds(round, status, pub, secret, pub_seed, odds_acc) VALUES (?, ?, ?, ?, ?, ?)',
        a.round, 'prepped', JSON.stringify(pub), JSON.stringify(secret), pubSeed, JSON.stringify(newAcc()));
      this.sql.exec('DELETE FROM rounds WHERE round < ?', roundAt(now) - KEEP_ROUNDS);
      for (const k of this.cache.keys()) if (k < roundAt(now) - 1) this.cache.delete(k);
    } else if (a.kind === 'odds') {
      const r = this.sql.exec<{ pub: string; pub_seed: number; odds_acc: string }>(
        'SELECT pub, pub_seed, odds_acc FROM rounds WHERE round = ?', a.round).one();
      const pub: RoundPublic = JSON.parse(r.pub);
      const acc = oddsChunk(pub, boostOfPub(pub), JSON.parse(r.odds_acc) as OddsAcc, ODDS_CHUNK, (r.pub_seed ^ 0x9e3779b9) >>> 0);
      if (acc.runs >= ODDS_RUNS)
        this.sql.exec('UPDATE rounds SET odds_acc = ?, odds = ?, status = ? WHERE round = ?',
          JSON.stringify(acc), JSON.stringify(finalizeOdds(acc)), 'ready', a.round);
      else this.sql.exec('UPDATE rounds SET odds_acc = ? WHERE round = ?', JSON.stringify(acc), a.round);
    } else {
      const r = this.sql.exec<{ pub: string; secret: string }>('SELECT pub, secret FROM rounds WHERE round = ?', a.round).one();
      const raceSeed = randomSeed(); // 베팅이 닫히는 이 순간에 만든다
      const pub = JSON.parse(r.pub) as RoundPublic;
      const tl = runRace(pub, JSON.parse(r.secret) as RoundSecret, raceSeed, boostOfPub(pub));
      this.sql.exec('UPDATE rounds SET status = ?, race_seed = ?, timeline = ? WHERE round = ?',
        'raced', raceSeed, JSON.stringify(tl), a.round);
    }
  }

  private async schedule(): Promise<void> {
    const now = Date.now();
    const { action, wakeAt } = nextAction(now, L.readWorld(this.db, now));
    await this.ctx.storage.setAlarm(action ? now + (action.kind === 'odds' ? ODDS_GAP_MS : 0) : wakeAt);
  }

  async alarm(): Promise<void> {
    const now = Date.now();
    this.lastAlarm = now;
    const { action } = nextAction(now, L.readWorld(this.db, now));
    if (action) this.run(action, now);
    await this.schedule();
  }

  async fetch(req: Request): Promise<Response> {
    if ((await this.ctx.storage.getAlarm()) === null) await this.schedule();
    if (new URL(req.url).pathname === '/kick') return new Response('ok');
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ uid: null, name: null, exp: 0, at: Date.now() } satisfies Att);
    // 동시 접속 상한: 가장 오래된 비회원부터 닫는다
    const all = this.ctx.getWebSockets();
    const evict = pickEvict(all.map((w) => ({ guest: !att(w).uid, at: att(w).at })), MAX_SOCKETS);
    if (evict !== null) all[evict].close(FULL_CODE, 'full');
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /** 내 돈과 지금 회차부터의 내 베팅. 하루 읽기 한도 때문에 돈이 바뀔 때까지 메모리에 둔다 */
  private me(a: Att, now: number): Me | null {
    if (!a.uid || a.exp <= now) return null;
    const cur = roundAt(now);
    const hit = this.meCache.get(a.uid);
    if (hit && hit.round === cur) return hit.me;
    const me = L.meView(this.db, a.uid, cur);
    if (me) this.meCache.set(a.uid, { round: cur, me });
    return me;
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const msg = parse(message);
    if (!msg) return;
    const now = Date.now();
    const a = att(ws);
    if (msg.t === 'sync') {
      ws.send(JSON.stringify(buildState(now, (n) => this.row(n), msg, this.me(a, now), this.notice)));
      return;
    }
    const reply = (r: Omit<Reply, 't' | 'id'>) => ws.send(JSON.stringify({ t: 'reply', id: msg.id, ...r } satisfies Reply));
    if (msg.t === 'auth') {
      if (!msg.token) {
        ws.serializeAttachment({ ...a, uid: null, name: null, exp: 0 } satisfies Att);
        return reply({ ok: true });
      }
      const who = await checkToken(msg.token, now, {
        url: this.env.SUPABASE_URL, key: this.env.SUPABASE_ANON_KEY, fetch: (u, i) => fetch(u, i), devAuth: this.env.DEV_AUTH === '1',
      });
      if (!who) return reply({ ok: false, code: 'auth' });
      L.ensurePlayer(this.db, who.uid, who.name, now);
      this.meCache.delete(who.uid);
      ws.serializeAttachment({ ...att(ws), uid: who.uid, name: who.name, exp: who.exp } satisfies Att);
      return reply({ ok: true, data: { name: who.name } });
    }
    if (msg.t === 'bet') {
      const gate = betGate(a, now);
      if (gate) return reply({ ok: false, code: gate });
      const odds = oddsForBet(msg.bet.round, now, (n) => this.row(n));
      const err = this.ctx.storage.transactionSync(() => L.placeBet(this.db, a.uid!, msg.bet, now, odds));
      this.meCache.delete(a.uid!);
      return reply(err ? { ok: false, code: err } : { ok: true });
    }
    if (msg.t === 'admin') {
      // 관리자가 아니면 아무것도 읽지 않고 거절
      if (!isAdmin(a, now, this.env.ADMIN_UID ?? '')) return reply({ ok: false, code: 'bad' });
      const r = this.admin(msg.op, now);
      return reply('err' in r ? { ok: false, code: r.err } : { ok: true, data: r.data });
    }
    if (msg.t === 'cancel') {
      const gate = betGate(a, now);
      if (gate) return reply({ ok: false, code: gate });
      const err = this.ctx.storage.transactionSync(() => L.cancelBet(this.db, a.uid!, msg.bet, now));
      this.meCache.delete(a.uid!);
      return reply(err ? { ok: false, code: err } : { ok: true });
    }
    if (msg.t !== 'info') {
      // 돈이 움직이는 일: 로그인·만료를 보고 한 트랜잭션으로
      const gate = betGate(a, now);
      if (gate) return reply({ ok: false, code: gate });
      const uid = a.uid!;
      const res = this.ctx.storage.transactionSync(() => {
        if (msg.t === 'sponsor') return { err: L.sponsor(this.db, uid, msg.team, msg.amount, now) };
        if (msg.t === 'shop') return { err: L.buyItem(this.db, uid, msg.item) };
        if (msg.t === 'wear') return { err: L.wear(this.db, uid, msg.look) };
        const secret = secretForIntel(msg.round, now, (n) => {
          const r = this.sql.exec<{ secret: string }>('SELECT secret FROM rounds WHERE round = ?', n).toArray()[0];
          return r ? (JSON.parse(r.secret) as RoundSecret) : null;
        });
        const b = L.buyIntel(this.db, uid, msg.round, msg.what, now, secret);
        return 'err' in b ? b : { err: null, data: b.data };
      });
      this.meCache.delete(uid);
      return reply(res.err ? { ok: false, code: res.err } : { ok: true, data: 'data' in res ? res.data : undefined });
    }
    if (msg.what === 'sponsor') return reply({ ok: true, data: L.sponsorInfo(this.db, a.uid, now) });
    if (msg.what === 'history') {
      if (!a.uid) return reply({ ok: false, code: 'login' });
      return reply({ ok: true, data: L.history(this.db, a.uid) });
    }
    reply({ ok: true, data: msg.what === 'fame' ? L.fameList(this.db) : L.seasonInfo(this.db, seasonOf(roundAt(now))) });
  }

  private admin(op: AdminOp, now: number): { err: 'bad' | 'closed' } | { data?: unknown } {
    if (op.op === 'status') {
      const cur = roundAt(now);
      const acc = this.sql.exec<{ odds_acc: string | null }>('SELECT odds_acc FROM rounds WHERE round = ?', cur + 1).toArray()[0]?.odds_acc;
      const data: AdminStatus = {
        sockets: this.ctx.getWebSockets().length, round: cur, roundStatus: this.row(cur)?.status ?? null,
        nextStatus: this.row(cur + 1)?.status ?? null, oddsRuns: acc ? (JSON.parse(acc) as OddsAcc).runs : null, lastAlarm: this.lastAlarm,
      };
      return { data };
    }
    if (op.op === 'users') return { data: A.users(this.db, op.q) };
    if (op.op === 'log') return { data: A.recent(this.db) };
    const err = this.ctx.storage.transactionSync(() => {
      if (op.op === 'give') return A.give(this.db, op.uid, op.amount, op.reason, now);
      if (op.op === 'ban') return A.ban(this.db, op.uid, op.on, op.reason, now);
      if (op.op === 'rename') return A.rename(this.db, op.uid, op.name, now);
      if (op.op === 'void') return A.voidRound(this.db, op.round, now);
      if (op.op === 'notice') return A.setNotice(this.db, op.text, now);
      return A.reset(this.db, op.confirm, now);
    });
    if (err) return { err };
    this.meCache.clear(); // 돈·이름·정지가 바뀌었을 수 있다
    if (op.op === 'notice') this.notice = A.notice(this.db);
    if (op.op === 'reset') { this.cache.clear(); void this.schedule(); }
    return {};
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    ws.close(code === 1005 ? 1000 : code);
  }
}

const att = (ws: WebSocket) => ws.deserializeAttachment() as Att;
