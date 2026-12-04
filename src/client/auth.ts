// 로그인: Supabase Auth (아이디로 만든 가짜 이메일 + 비밀번호, jamo_word 와 같은 방식).
// 환경 변수가 없으면 null (구경만). 개발 중 ?dev={아이디} 면 로컬 서버용 가짜 토큰, ?dev= 면 로그아웃 상태로 시작.
import { createClient } from '@supabase/supabase-js';
import { idToEmail } from '../shared/loginid';

export interface Auth {
  /** 지금 토큰 (만료가 가까우면 supabase-js 가 새로 받아 준다), 로그인 안 했으면 null */
  token(): Promise<string | null>;
  name(): string | null;
  /** 로그인한 사용자 번호 (관리자 지정용), 없으면 null */
  uid(): Promise<string | null>;
  /** 로그인·로그아웃·토큰 갱신 */
  onChange(cb: () => void): void;
  signIn(id: string, pw: string): Promise<'ok' | 'wrong' | 'network'>;
  signUp(id: string, pw: string): Promise<'ok' | 'taken' | 'network'>;
  signOut(): Promise<void>;
}

const nameOf = (email: string | undefined) => email?.split('@')[0] ?? null;

function devAuth(start: string): Auth {
  let id: string | null = start || null;
  const cbs: (() => void)[] = [];
  const set = (v: string | null) => { id = v; cbs.forEach((f) => f()); };
  return {
    token: async () => (id ? 'dev:' + id : null),
    name: () => id,
    uid: async () => (id ? 'dev-' + id : null),
    onChange: (cb) => cbs.push(cb),
    signIn: async (v) => { set(v); return 'ok'; },
    signUp: async (v) => { set(v); return 'ok'; },
    signOut: async () => set(null),
  };
}

export function makeAuth(): Auth | null {
  const q = new URLSearchParams(location.search);
  if (import.meta.env.DEV && q.has('dev')) return devAuth(q.get('dev')!);
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const sb = createClient(url, key);
  let email: string | undefined;
  void sb.auth.getSession().then(({ data }) => (email = data.session?.user.email));
  return {
    async token() {
      return (await sb.auth.getSession()).data.session?.access_token ?? null;
    },
    name: () => nameOf(email),
    uid: async () => (await sb.auth.getSession()).data.session?.user.id ?? null,
    onChange(cb) {
      sb.auth.onAuthStateChange((event, session) => {
        email = session?.user.email;
        if (event !== 'INITIAL_SESSION') cb();
      });
    },
    async signIn(id, pw) {
      const { error } = await sb.auth.signInWithPassword({ email: idToEmail(id), password: pw });
      if (!error) return 'ok';
      return error.code === 'invalid_credentials' || error.message.includes('Invalid login credentials') ? 'wrong' : 'network';
    },
    async signUp(id, pw) {
      const { error } = await sb.auth.signUp({ email: idToEmail(id), password: pw });
      if (!error) return 'ok';
      return error.code === 'user_already_exists' || error.message.includes('already registered') ? 'taken' : 'network';
    },
    async signOut() {
      await sb.auth.signOut();
    },
  };
}
