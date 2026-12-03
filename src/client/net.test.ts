import { Net } from './net';
import { SYNC_MS } from '../shared/protocol';

class FakeWS {
  static OPEN = 1;
  static all: FakeWS[] = [];
  readyState = 0;
  sent: string[] = [];
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  onclose?: (e: { code: number }) => void;
  constructor(public url: string) { FakeWS.all.push(this); }
  send(d: string) { if (this.readyState !== 1) throw new Error('InvalidStateError'); this.sent.push(d); }
  close() { if (this.readyState < 2) this.readyState = 2; } // 닫힘 알림은 나중에 온다
  open() { this.readyState = 1; this.onopen?.(); }
  closed(code = 1006) { this.readyState = 3; this.onclose?.({ code }); }
  replyWith(o: unknown) { this.onmessage?.({ data: JSON.stringify(o) }); }
  reply() { this.onmessage?.({ data: JSON.stringify({ t: 'state', now: Date.now(), cur: { round: 1, startAt: 0, race: null }, next: null, me: null }) }); }
}

let visibility: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  FakeWS.all = [];
  vi.stubGlobal('WebSocket', FakeWS);
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { hidden: false, addEventListener: (_: string, f: () => void) => (visibility = f) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('열린 채로 죽은 소켓은 답이 끊기면 다시 붙는다', () => {
  new Net('ws://x', () => {});
  FakeWS.all[0].open();
  vi.advanceTimersByTime(SYNC_MS * 3);
  expect(FakeWS.all.length).toBe(2);
});

test('답이 계속 오면 다시 붙지 않는다', () => {
  new Net('ws://x', () => {});
  const ws = FakeWS.all[0];
  ws.open();
  for (let i = 0; i < 6; i++) { vi.advanceTimersByTime(SYNC_MS); ws.reply(); }
  expect(FakeWS.all.length).toBe(1);
});

test('옛 소켓의 닫힘 알림이 새 소켓의 동기화를 끄지 않는다', () => {
  new Net('ws://x', () => {});
  const ws1 = FakeWS.all[0];
  ws1.open();
  ws1.readyState = 2; // 연결이 죽어 닫히는 중
  visibility(); // 다시 보이면 새로 붙는다
  const ws2 = FakeWS.all[1];
  ws2.open();
  ws1.closed(); // 옛 소켓의 닫힘 알림이 늦게 온다
  const before = ws2.sent.length;
  vi.advanceTimersByTime(SYNC_MS);
  ws2.reply();
  vi.advanceTimersByTime(SYNC_MS);
  expect(ws2.sent.length).toBeGreaterThanOrEqual(before + 2);
});

test('열리면 auth 를 먼저 보내고 답을 request 로 받는다', async () => {
  const net = new Net('ws://x', () => {}, async () => 'tok');
  const ws = FakeWS.all[0];
  ws.open();
  await vi.waitFor(() => expect(ws.sent.map((s) => JSON.parse(s).t)).toEqual(['auth', 'sync']));
  expect(JSON.parse(ws.sent[0]).token).toBe('tok');
  const p = net.request({ t: 'info', what: 'fame' });
  const id = JSON.parse(ws.sent.at(-1)!).id;
  ws.replyWith({ t: 'reply', id, ok: true, data: [] });
  expect(await p).toEqual({ ok: true, data: [] });
});

test('답이 8초 없으면 network', async () => {
  const net = new Net('ws://x', () => {}, async () => null);
  FakeWS.all[0].open();
  const p = net.request({ t: 'info', what: 'fame' });
  vi.advanceTimersByTime(8000);
  expect(await p).toEqual({ ok: false, code: 'network' });
});

test('꽉 차서 닫히면 60초 뒤에 다시 붙는다', () => {
  const net = new Net('ws://x', () => {}, async () => null);
  FakeWS.all[0].open();
  FakeWS.all[0].closed(4000);
  expect(net.full).toBe(true);
  vi.advanceTimersByTime(59_000);
  expect(FakeWS.all.length).toBe(1);
  vi.advanceTimersByTime(1_000);
  expect(FakeWS.all.length).toBe(2);
});
