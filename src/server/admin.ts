// 관리자 동작. 모두 동기 함수라 패독은 transactionSync 안에서 부른다. 바꾸는 동작은 admin_log 에 한 줄씩 남긴다.
// 관리자인지는 패독이 sockets.ts 의 isAdmin 으로 먼저 본다.
import { resetGame, startSeasonNow, type Db } from './schema';
import type { AdminLogRow, AdminUser } from '../shared/protocol';

export const NAME_MAX = 12;
export const NOTICE_MAX = 200;
const MONEY_MAX = 10_000_000;

const exists = (db: Db, uid: string) => db.exec('SELECT 1 FROM players WHERE uid = ?', uid).toArray().length > 0;
const write = (db: Db, now: number, op: string, target: string | null, amount: number | null, reason: string | null) =>
  db.exec('INSERT INTO admin_log(at, op, target, amount, reason) VALUES (?, ?, ?, ?, ?)', now, op, target, amount, reason);

/** 돈 주기(음수면 빼기, 0 아래로는 안 내려감). uid null 이면 전체 */
export function give(db: Db, uid: string | null, amount: number, reason: string, now: number): 'bad' | null {
  if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > MONEY_MAX) return 'bad';
  if (uid !== null && !exists(db, uid)) return 'bad';
  if (uid === null) db.exec('UPDATE players SET money = max(0, money + ?)', amount);
  else db.exec('UPDATE players SET money = max(0, money + ?) WHERE uid = ?', amount, uid);
  write(db, now, 'give', uid ?? '*', amount, reason);
  return null;
}

/** 이름 일부로 찾기, 돈 많은 순 50명 */
export function users(db: Db, q: string): AdminUser[] {
  const like = '%' + q.replace(/[\\%_]/g, (c) => '\\' + c) + '%';
  return db.exec<{ uid: string; name: string; money: number; banned: number; created: number }>(
    "SELECT uid, name, money, banned, created FROM players WHERE name LIKE ? ESCAPE '\\' ORDER BY money DESC, created ASC LIMIT 50", like)
    .toArray().map((u) => ({ uid: u.uid, name: u.name, money: u.money, banned: u.banned === 1, created: u.created }));
}

/** 정지·해제: 정지되면 베팅·취소·후원·정보·구매·꾸미기를 거절한다 (로그인과 구경은 된다) */
export function ban(db: Db, uid: string, on: boolean, reason: string, now: number): 'bad' | null {
  if (!exists(db, uid)) return 'bad';
  db.exec('UPDATE players SET banned = ? WHERE uid = ?', on ? 1 : 0, uid);
  write(db, now, on ? 'ban' : 'unban', uid, null, reason);
  return null;
}

/** 이름 바꾸기: admin_name 에 적어 두면 다음 로그인 때 아이디로 되돌아가지 않는다 (ensurePlayer) */
export function rename(db: Db, uid: string, name: string, now: number): 'bad' | null {
  const n = name.trim();
  if (!n || [...n].length > NAME_MAX || !exists(db, uid)) return 'bad';
  db.exec('UPDATE players SET name = ?, admin_name = ? WHERE uid = ?', n, n, uid);
  write(db, now, 'rename', uid, null, n);
  return null;
}

/** 회차 무효: 정산 안 된 베팅을 건 돈 그대로 돌려준다 (payout = stake 라 정산이 다시 건드리지 않는다) */
export function voidRound(db: Db, round: number, now: number): 'bad' | 'closed' | null {
  const r = db.exec<{ status: string }>('SELECT status FROM rounds WHERE round = ?', round).toArray()[0];
  if (!r) return 'bad';
  if (r.status === 'settled') return 'closed';
  const rows = db.exec<{ uid: string; stake: number }>('SELECT uid, stake FROM bets WHERE round = ? AND payout IS NULL', round).toArray();
  const gain: Record<string, number> = {};
  for (const b of rows) gain[b.uid] = (gain[b.uid] ?? 0) + b.stake;
  db.exec('UPDATE bets SET payout = stake WHERE round = ? AND payout IS NULL', round);
  db.exec('UPDATE players SET money = money + j.value FROM json_each(?) AS j WHERE players.uid = j.key', JSON.stringify(gain));
  write(db, now, 'void', String(round), rows.length, null);
  return null;
}

export const notice = (db: Db): string | null => db.exec<{ text: string }>('SELECT text FROM notice WHERE id = 1').toArray()[0]?.text ?? null;

/** 공지 한 줄 (모든 화면 위). null 이면 끈다 */
export function setNotice(db: Db, text: string | null, now: number): 'bad' | null {
  const t = text?.trim() ?? '';
  if ([...t].length > NOTICE_MAX) return 'bad';
  if (t) db.exec('INSERT OR REPLACE INTO notice(id, text) VALUES (1, ?)', t);
  else db.exec('DELETE FROM notice');
  write(db, now, 'notice', null, null, t || null);
  return null;
}

/** 전체 리셋: 확인 문구 '리셋' 을 그대로 쳐야 한다. 그 시각의 정시부터 24시간이 새 시즌 */
export function reset(db: Db, confirm: string, now: number): 'bad' | null {
  if (confirm !== '리셋') return 'bad';
  resetGame(db, now);
  startSeasonNow(db, now);
  write(db, now, 'reset', null, null, null);
  return null;
}

/** 관리자 기록, 최근 100줄 */
export function recent(db: Db): AdminLogRow[] {
  return db.exec<AdminLogRow>('SELECT at, op, target, amount, reason FROM admin_log ORDER BY id DESC LIMIT 100').toArray();
}
