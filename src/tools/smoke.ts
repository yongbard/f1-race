// 서버 확인: sync 를 두 번(6초 간격) 보내 이어 받기가 되는지 본다.
// npm run smoke [-- wss://주소/ws]
import type { ServerMsg } from '../shared/protocol';

const url = process.argv[2] ?? 'ws://127.0.0.1:8787/ws';
const ws = new WebSocket(url);
const replies: ServerMsg[] = [];

function show(m: ServerMsg) {
  const r = m.cur.race;
  const elapsed = ((m.now - m.cur.startAt) / 1000).toFixed(1);
  const crossings = r ? r.cross.reduce((s, c) => s + c.length, 0) : 0;
  console.log(`회차 ${m.cur.round} 경과 ${elapsed}s | race ${r ? `from ${r.from} upTo ${r.upTo} 통과 ${crossings}` : '없음'}` +
    ` | next ${m.next ? `회차 ${m.next.round} odds ${m.next.odds ? '있음' : 'null'}` : '없음'}`);
}

ws.addEventListener('open', () => ws.send(JSON.stringify({ t: 'sync', have: -1, known: [] })));
ws.addEventListener('message', (e) => {
  const m = JSON.parse(String(e.data)) as ServerMsg;
  replies.push(m);
  show(m);
  if (replies.length === 1) setTimeout(() => ws.send(JSON.stringify({ t: 'sync', have: m.cur.race?.upTo ?? -1, known: [] })), 6000);
  else {
    const [a, b] = replies;
    const ok = !a.cur.race || !b.cur.race || b.cur.race.from === a.cur.race.upTo || b.cur.round !== a.cur.round;
    console.log(ok ? 'OK: 이어 받기 맞음' : 'FAIL: 이어 받기 어긋남');
    ws.close();
    process.exitCode = ok ? 0 : 1;
  }
});
ws.addEventListener('error', (e) => { console.error('연결 실패', (e as ErrorEvent).message ?? ''); process.exitCode = 1; });
