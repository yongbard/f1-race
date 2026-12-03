// 웹소켓 연결: 5초마다 sync, 받은 조각을 이어 붙여 넘겨준다. 끊기면 1초부터 두 배씩(최대 30초) 다시 붙는다.
import { SYNC_MS, type ClientMsg, type RoundView, type ServerMsg } from '../shared/protocol';
import { mergeSlice, type TimelineSlice } from '../sim/slice';
import { updateOffset } from './clock';
import type { RoundPublic } from '../sim/round';
import type { Odds } from '../sim/odds';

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
  connected = false;

  constructor(private url: string, private onState: (s: State) => void) {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      if (this.ws?.readyState === WebSocket.OPEN) this.sync();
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
    ws.onopen = () => {
      this.connected = true;
      this.sync();
      clearInterval(this.timer);
      this.timer = window.setInterval(() => !document.hidden && this.sync(), SYNC_MS);
    };
    ws.onmessage = (e) => this.receive(JSON.parse(String(e.data)) as ServerMsg);
    ws.onclose = () => {
      this.connected = false;
      clearInterval(this.timer);
      if (this.ws !== ws || this.closed) return;
      setTimeout(() => this.ws === ws && this.connect(), this.backoff);
      this.backoff = Math.min(this.backoff * 2, 30_000);
    };
  }

  private reconnectNow(): void {
    this.backoff = 1000;
    const old = this.ws;
    this.ws = null;
    old?.close();
    this.connect();
  }

  private sync(): void {
    const known = [...this.info].filter(([, v]) => v.odds).map(([k]) => k);
    const msg: ClientMsg = { t: 'sync', have: this.race?.upTo ?? -1, known };
    this.sentAt = Date.now();
    this.ws?.send(JSON.stringify(msg));
  }

  private full(v: RoundView): Full {
    if (v.pub) this.info.set(v.round, { pub: v.pub, odds: v.odds ?? null });
    const i = this.info.get(v.round);
    return { round: v.round, startAt: v.startAt, pub: i?.pub ?? null, odds: i?.odds ?? null, race: null };
  }

  private receive(m: ServerMsg): void {
    this.backoff = 1000;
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
    const cur = this.full(m.cur);
    cur.race = this.race;
    this.onState({ cur, next: m.next ? this.full(m.next) : null });
  }
}
