// 시험 도구: node:sqlite 를 Db 모양으로 감싼다.
import type { DatabaseSync } from 'node:sqlite';
import type { Db } from './schema';

export function toDb(db: DatabaseSync): Db {
  return {
    exec<T>(query: string, ...args: unknown[]) {
      const st = db.prepare(query);
      const rows = st.columns().length ? (st.all(...(args as never[])) as T[]) : (st.run(...(args as never[])), []);
      return { toArray: () => rows.map((r) => ({ ...r })) as T[] };
    },
  };
}
