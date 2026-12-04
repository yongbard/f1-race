// 웹소켓 연결: 3초마다 sync, 받은 조각을 이어 붙여 넘겨준다. 끊기면 1초부터 두 배씩(최대 30초) 다시 붙는다.
// 열리면 토큰으로 auth 를 먼저 보낸다. 베팅·조회는 request 로 보내고 답(reply)을 기다린다.
import { setSeasonShift } from '../shared/economy';
import { SYNC_MS, type ClientMsg, type Me, type Reply, type Request, type RoundView, type ServerMsg, type StateMsg } from '../shared/protocol';
import { mergeSlice, type TimelineSlice } from '../sim/slice';
import { updateOffset } from './clock';
import type { RoundPublic } from '../sim/round';
import type { Odds } from '../sim/odds';

const STALE_MS = SYNC_MS * 2 + 1000; // 이만큼 답이 없으면 다시 붙는다
const REPLY_MS = 8000; // request 답을 기다리는 시간
const FULL_RETRY_MS = 60_000; // 자리가 꽉 차 닫혔을 때 다시 붙기까지
const REAUTH_MS = 30_000; // 토큰이 있는데 me 가 없을 때 auth 를 다시 보내는 간격
const FULL_CODE = 4000;

export type Answer = { ok: boolean; code?: string; data?: unknown };
type Ask = Request extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never;

export interface Full {
  round: number;
  startAt: number;
  pub: RoundPublic | null;
  odds: Odds | null;
  race: TimelineSlice | null;
}

export interface State {
  cur: Full;
  next: Full | null;
  me: Me | null;
  notice: string | null; // 관리자 공지
}

export class Net {
  private ws: WebSocket | null = null;
  private offset: number | null = null;
  private race: TimelineSlice | null = null;
  private round = -1;
  private info = new Map<number, { pub: RoundPublic; odds: Odds | null }>();
  private backoff = 1000;
  private sentAt = 0;
  private timer: number | undefined;
  private closed = false;
  private lastMsg = 0; // 마지막으로 답을 받은 시각
  private reqId = 0;
  private pending = new Map<number, (a: Answer) => void>();
  private lastAuth = 0;
  private hasToken = false;
  connected = false;
  full = false; // 자리가 꽉 차 닫힘

  constructor(private url: string, private onState: (s: State) => void, private token: () => Promise<string | null> = async () => null) {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      if (this.ws?.readyState === WebSocket.OPEN && !this.stale()) this.sync();
      else this.reconnectNow();
    });
    this.connect();
  }

  serverNow(): number {
    return Date.now() + (this.offset ?? 0);
  }

  close(): void {
    this.closed = true;
    clearInterval(this.timer);
    this.ws?.close();
  }

  private connect(): void {
    const ws = new WebSocket(this.url);
    this.ws = ws;
    // 옛 소켓의 알림은 무시한다 (새 소켓의 타이머를 끄지 않게)
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.connected = true;
      this.full = false;
      this.lastMsg = Date.now();
      void this.authThenSync(ws);
      clearInterval(this.timer);
      this.timer = window.setInterval(() => {
        if (document.hidden) return;
        if (this.stale()) this.reconnectNow(); // 열린 채로 죽은 소켓
        else this.sync();
      }, SYNC_MS);
    };
    ws.onmessage = (e) => {
      if (this.ws !== ws) return;
      this.lastMsg = Date.now();
      const m = JSON.parse(String(e.data)) as ServerMsg;
      if (m.t === 'state') this.receive(m);
      else this.answer(m);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws || this.closed) return;
      this.connected = false;
      clearInterval(this.timer);
      this.full = e.code === FULL_CODE;
      setTimeout(() => this.ws === ws && this.connect(), this.full ? FULL_RETRY_MS : this.backoff);
      this.backoff = Math.min(this.backoff * 2, 30_000);
    };
  }

  /** 답을 기다리는 메시지. 연결이 없거나 8초 안에 답이 없으면 { ok: false, code: 'network' } */
  request(msg: Ask): Promise<Answer> {
    return new Promise((resolve) => {
      if (this.ws?.readyState !== WebSocket.OPEN) return resolve({ ok: false, code: 'network' });
      const id = ++this.reqId;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve({ ok: false, code: 'network' });
      }, REPLY_MS);
      this.pending.set(id, (a) => {
        clearTimeout(timer);
        resolve(a);
      });
      this.ws.send(JSON.stringify({ ...msg, id }));
    });
  }

  /** 내 돈이 바뀌었을 때 바로 받기 */
  refresh(): void {
    this.sync();
  }

  /** 로그인·로그아웃·토큰 갱신 뒤 서버에 다시 알리고 바로 sync */
  reauth(): void {
    if (this.ws) void this.authThenSync(this.ws, true);
  }

  /** auth 를 보내고 곧바로 sync (중계는 바로), auth 답이 오면 sync 를 한 번 더 (내 정보가 들어가게) */
  private async authThenSync(ws: WebSocket, logoutIfNone = false): Promise<void> {
    const token = await this.token();
    if (this.ws !== ws) return;
    this.hasToken = !!token;
    let reply: Promise<Answer> | null = null;
    if (token || logoutIfNone) {
      this.lastAuth = Date.now();
      reply = this.request({ t: 'auth', token: token ?? '' });
    }
    this.sync();
    if (reply && (await reply).ok && this.ws === ws) this.sync();
  }

  private answer(m: Reply): void {
    const done = this.pending.get(m.id);
    this.pending.delete(m.id);
    const a: Answer = { ok: m.ok };
    if (m.code !== undefined) a.code = m.code;
    if (m.data !== undefined) a.data = m.data;
    done?.(a);
  }

  private stale(): boolean {
    return Date.now() - this.lastMsg > STALE_MS;
  }

  private reconnectNow(): void {
    clearInterval(this.timer);
    this.connected = false;
    this.backoff = 1000;
    const old = this.ws;
    this.ws = null;
    old?.close();
    this.connect();
  }

  private sync(): void {
    const known = [...this.info].filter(([, v]) => v.odds).map(([k]) => k);
    const msg: ClientMsg = { t: 'sync', have: this.race?.upTo ?? -1, known };
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.sentAt = Date.now();
    this.ws.send(JSON.stringify(msg));
  }

  private view(v: RoundView): Full {
    if (v.pub) this.info.set(v.round, { pub: v.pub, odds: v.odds ?? null });
    const i = this.info.get(v.round);
    return { round: v.round, startAt: v.startAt, pub: i?.pub ?? null, odds: i?.odds ?? null, race: null };
  }

  private receive(m: StateMsg): void {
    this.backoff = 1000;
    setSeasonShift(m.shift ?? 0); // 시즌 시작 정시 (관리자 리셋으로 바뀐다)
    this.offset = updateOffset(this.offset, m.now, this.sentAt, Date.now());
    if (m.cur.round !== this.round) {
      this.round = m.cur.round;
      this.race = null;
    }
    if (m.cur.race) {
      const merged = mergeSlice(this.race, m.cur.race);
      this.race = merged;
      if (!merged) this.sync(); // 빈틈 → 처음부터 다시 받는다
    }
    for (const k of this.info.keys()) if (k < m.cur.round) this.info.delete(k);
    const cur = this.view(m.cur);
    cur.race = this.race;
    this.onState({ cur, next: m.next ? this.view(m.next) : null, me: m.me, notice: m.notice ?? null });
    // 토큰이 있는데 서버가 나를 모르면(토큰 만료 등) 다시 알린다
    if (!m.me && this.hasToken && this.ws && Date.now() - this.lastAuth > REAUTH_MS) void this.authThenSync(this.ws);
  }
}
