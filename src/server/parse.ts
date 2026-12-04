// 화면이 보낸 메시지 검사. 모르는 칸은 버리고, 모양이 틀리면 null.
import type { ClientMsg, InfoWhat } from '../shared/protocol';
import type { BetKind } from '../shared/economy';
import { INTEL_WHATS } from '../shared/spend';

const MAX_LEN = 4096; // 토큰이 1 ~ 2KB
const KINDS: BetKind[] = ['win', 'top3', 'h2h'];
const WHATS: InfoWhat[] = ['season', 'fame', 'history', 'sponsor'];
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
  if (m.t === 'sponsor') return int(m.team) && typeof m.amount === 'number' ? { t: 'sponsor', id: m.id, team: m.team, amount: m.amount } : null;
  if (m.t === 'intel') return int(m.round) && INTEL_WHATS.includes(m.what) ? { t: 'intel', id: m.id, round: m.round, what: m.what } : null;
  if (m.t === 'cancel') return int(m.bet) ? { t: 'cancel', id: m.id, bet: m.bet } : null;
  if (m.t === 'shop') return typeof m.item === 'string' ? { t: 'shop', id: m.id, item: m.item } : null;
  if (m.t === 'wear') {
    const l = m.look;
    const slot = (x: unknown) => x === null || int(x);
    if (!l || !(l.title === null || typeof l.title === 'string') || !slot(l.color) || !slot(l.flag)) return null;
    return { t: 'wear', id: m.id, look: { title: l.title, color: l.color, flag: l.flag } };
  }
  if (m.t === 'bet') {
    const b = m.bet;
    if (!b || !int(b.round) || !KINDS.includes(b.kind) || !int(b.car) || !(b.other === null || int(b.other)) || typeof b.stake !== 'number')
      return null;
    return { t: 'bet', id: m.id, bet: { round: b.round, kind: b.kind, car: b.car, other: b.other, stake: b.stake } };
  }
  return null;
}
