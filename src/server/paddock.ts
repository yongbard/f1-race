// 패독: 회차를 진행하는 Durable Object 하나. 알람 한 번에 일 하나 (CPU 10ms 한도).
// 무엇을 할지는 cycle.ts, 무엇을 보낼지는 view.ts 가 정한다.
import { DurableObject } from 'cloudflare:workers';
import { nextAction, type Action, type Status, type World } from './cycle';
import { buildState, type RoundRow } from './view';
import { roundAt } from '../sim/schedule';
import { randomSeed } from '../sim/rng';
import { makeRound, type RoundPublic, type RoundSecret } from '../sim/round';
import { runRace } from '../sim/race';
import { newAcc, oddsChunk, finalizeOdds, ODDS_CHUNK, ODDS_RUNS, type OddsAcc } from '../sim/odds';
import type { ClientMsg } from '../shared/protocol';
import { migrate, Q_RECENT, Q_PENDING, Q_META, type Db } from './schema';

const BOOST = new Array(11).fill(0); // 팀 후원은 3단계
const KEEP_ROUNDS = 1008; // 7일
const ODDS_GAP_MS = 500;

export class Paddock extends DurableObject<Env> {
  private sql: SqlStorage;
  private db: Db;
  private cache = new Map<number, RoundRow>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.db = this.sql as unknown as Db; // SqlStorage 의 제네릭 제약만 다르다
    migrate(this.db, Date.now());
  }

  private world(now: number): World {
    const rows = [
      ...this.sql.exec<{ round: number; status: Status }>(Q_RECENT, roundAt(now)),
      ...this.sql.exec<{ round: number; status: Status }>(Q_PENDING),
    ];
    const meta = new Map(this.sql.exec<{ k: string; v: number }>(Q_META).toArray().map((r) => [r.k, r.v]));
    return { status: new Map(rows.map((r) => [r.round, r.status])), grantedHour: meta.get('granted_hour')!, closedSeason: meta.get('closed_season')! };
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
    if (a.kind === 'settle' || a.kind === 'grant' || a.kind === 'close') return; // Task 3
    this.cache.delete(a.round);
    if (a.kind === 'prep') {
      const pubSeed = randomSeed();
      const { pub, secret } = makeRound(a.round, pubSeed, randomSeed(), BOOST);
      this.sql.exec('INSERT OR REPLACE INTO rounds(round, status, pub, secret, pub_seed, odds_acc) VALUES (?, ?, ?, ?, ?, ?)',
        a.round, 'prepped', JSON.stringify(pub), JSON.stringify(secret), pubSeed, JSON.stringify(newAcc()));
      this.sql.exec('DELETE FROM rounds WHERE round < ?', roundAt(now) - KEEP_ROUNDS);
      for (const k of this.cache.keys()) if (k < roundAt(now) - 1) this.cache.delete(k);
    } else if (a.kind === 'odds') {
      const r = this.sql.exec<{ pub: string; pub_seed: number; odds_acc: string }>(
        'SELECT pub, pub_seed, odds_acc FROM rounds WHERE round = ?', a.round).one();
      const pub: RoundPublic = JSON.parse(r.pub);
      const acc = oddsChunk(pub, BOOST, JSON.parse(r.odds_acc) as OddsAcc, ODDS_CHUNK, (r.pub_seed ^ 0x9e3779b9) >>> 0);
      if (acc.runs >= ODDS_RUNS)
        this.sql.exec('UPDATE rounds SET odds_acc = ?, odds = ?, status = ? WHERE round = ?',
          JSON.stringify(acc), JSON.stringify(finalizeOdds(acc)), 'ready', a.round);
      else this.sql.exec('UPDATE rounds SET odds_acc = ? WHERE round = ?', JSON.stringify(acc), a.round);
    } else {
      const r = this.sql.exec<{ pub: string; secret: string }>('SELECT pub, secret FROM rounds WHERE round = ?', a.round).one();
      const raceSeed = randomSeed(); // 베팅이 닫히는 이 순간에 만든다
      const tl = runRace(JSON.parse(r.pub) as RoundPublic, JSON.parse(r.secret) as RoundSecret, raceSeed, BOOST);
      this.sql.exec('UPDATE rounds SET status = ?, race_seed = ?, timeline = ? WHERE round = ?',
        'raced', raceSeed, JSON.stringify(tl), a.round);
    }
  }

  private async schedule(): Promise<void> {
    const now = Date.now();
    const { action, wakeAt } = nextAction(now, this.world(now));
    await this.ctx.storage.setAlarm(action ? now + (action.kind === 'odds' ? ODDS_GAP_MS : 0) : wakeAt);
  }

  async alarm(): Promise<void> {
    const now = Date.now();
    const { action } = nextAction(now, this.world(now));
    if (action) this.run(action, now);
    await this.schedule();
  }

  async fetch(req: Request): Promise<Response> {
    if ((await this.ctx.storage.getAlarm()) === null) await this.schedule();
    if (new URL(req.url).pathname === '/kick') return new Response('ok');
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const msg = parse(message);
    if (!msg) return;
    ws.send(JSON.stringify(buildState(Date.now(), (n) => this.row(n), msg)));
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    ws.close(code === 1005 ? 1000 : code);
  }
}

function parse(message: string | ArrayBuffer): ClientMsg | null {
  if (typeof message !== 'string' || message.length > 200) return null;
  try {
    const m = JSON.parse(message);
    if (m?.t !== 'sync' || typeof m.have !== 'number' || !Number.isFinite(m.have) || !Array.isArray(m.known)) return null;
    const known = m.known.filter((x: unknown) => Number.isInteger(x)).slice(0, 4) as number[];
    return { t: 'sync', have: m.have, known };
  } catch {
    return null;
  }
}
