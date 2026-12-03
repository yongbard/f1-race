// 화면이 보낸 메시지 검사. 모르는 칸은 버리고, 모양이 틀리면 null.
import type { ClientMsg, InfoWhat } from '../shared/protocol';
import type { BetKind } from '../shared/economy';

const MAX_LEN = 4096; // 토큰이 1 ~ 2KB
const KINDS: BetKind[] = ['win', 'top3', 'h2h'];
const WHATS: InfoWhat[] = ['season', 'fame', 'history'];
const int = (x: unknown): x is number => Number.isInteger(x);

export function parse(message: string | ArrayBuffer): ClientMsg | null {
  if (typeof message !== 'string' || message.length > MAX_LEN) return null;
  let m;
  try {
    m = JSON.parse(message);
  } catch {
    return null;
  }
  if (m?.t === 'sync') {
    if (typeof m.have !== 'number' || !Number.isFinite(m.have) || !Array.isArray(m.known)) return null;
    return { t: 'sync', have: m.have, known: m.known.filter(int).slice(0, 4) };
  }
  if (!int(m?.id)) return null;
  if (m.t === 'auth') return typeof m.token === 'string' ? { t: 'auth', id: m.id, token: m.token } : null;
  if (m.t === 'info') return WHATS.includes(m.what) ? { t: 'info', id: m.id, what: m.what } : null;
  if (m.t === 'bet') {
    const b = m.bet;
    if (!b || !int(b.round) || !KINDS.includes(b.kind) || !int(b.car) || !(b.other === null || int(b.other)) || typeof b.stake !== 'number')
      return null;
    return { t: 'bet', id: m.id, bet: { round: b.round, kind: b.kind, car: b.car, other: b.other, stake: b.stake } };
  }
  return null;
}
