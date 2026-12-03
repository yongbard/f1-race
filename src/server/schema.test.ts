// vite 5 는 node:sqlite 를 모르므로 Node 내장 모듈을 직접 꺼낸다
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
import { SCHEMA, Q_RECENT, Q_PENDING } from './schema';

// 무료 플랜은 하루 읽는 줄 수에 한도가 있다(500만). 알람마다 표 전체를 읽으면 넘는다.
test('회차 상태 쿼리는 표 전체를 읽지 않는다', () => {
  const db = new DatabaseSync(':memory:');
  for (const s of SCHEMA) db.exec(s);
  const ins = db.prepare("INSERT INTO rounds(round, status, pub, secret, pub_seed) VALUES (?, ?, '{}', '{}', 0)");
  for (let r = 0; r < 1008; r++) ins.run(r, r === 500 ? 'ready' : 'raced');
  for (const [q, args] of [[Q_RECENT, [1000]], [Q_PENDING, []]] as const) {
    const plan = db.prepare('EXPLAIN QUERY PLAN ' + q).all(...args) as { detail: string }[];
    expect(plan.map(p => p.detail).join(' | ')).not.toMatch(/^SCAN rounds$|SCAN rounds(?! USING)/);
  }
  expect((db.prepare(Q_PENDING).all() as { round: number }[]).map(r => r.round)).toEqual([500]);
  expect((db.prepare(Q_RECENT).all(1000) as { round: number }[]).map(r => r.round)).toHaveLength(8);
});
