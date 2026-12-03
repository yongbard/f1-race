import { checkToken, type AuthDeps } from './auth';

const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = (exp: number) => `x.${b64({ exp })}.y`;
const now = 1_800_000_000_000;
const deps = (status: number, body: unknown, calls: string[] = [], devAuth = false): AuthDeps => ({
  url: 'https://p.supabase.co', key: 'anon', devAuth,
  fetch: (async (u: string, init?: RequestInit) => {
    calls.push(`${u} ${(init?.headers as Record<string, string>)?.Authorization ?? ''}`);
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch,
});

test('Supabase 가 확인한 토큰은 사용자로', async () => {
  const calls: string[] = [];
  const t = jwt(now / 1000 + 600);
  expect(await checkToken(t, now, deps(200, { id: 'u1', email: 'abcd1@f1-race.invalid' }, calls)))
    .toEqual({ uid: 'u1', name: 'abcd1', exp: now + 600_000 });
  expect(calls).toEqual([`https://p.supabase.co/auth/v1/user Bearer ${t}`]);
});

test('Supabase 가 거절하면 null', async () => {
  expect(await checkToken(jwt(now / 1000 + 600), now, deps(401, {}))).toBeNull();
});

test('만료된 토큰은 Supabase 에 묻지도 않고 거절', async () => {
  const calls: string[] = [];
  expect(await checkToken(jwt(now / 1000 - 1), now, deps(200, { id: 'u1', email: 'abcd1@f1-race.invalid' }, calls))).toBeNull();
  expect(calls).toEqual([]);
});

test('다른 도메인 이메일은 null', async () => {
  expect(await checkToken(jwt(now / 1000 + 600), now, deps(200, { id: 'u1', email: 'abcd1@jamo-word.invalid' }))).toBeNull();
});

test('dev 토큰은 devAuth 일 때만', async () => {
  const calls: string[] = [];
  expect(await checkToken('dev:tester1', now, deps(401, {}, calls, true))).toEqual({ uid: 'dev-tester1', name: 'tester1', exp: now + 3600_000 });
  expect(calls).toEqual([]);
  expect(await checkToken('dev:tester1', now, deps(200, { id: 'u1', email: 'abcd1@f1-race.invalid' }))).toBeNull();
  expect(await checkToken('dev:x', now, deps(401, {}, [], true))).toBeNull(); // 아이디 규칙
});

test('토큰 모양이 이상하면 null', async () => {
  for (const t of ['abc', '', 'a.!!!.b', `a.${b64({ nope: 1 })}.b`])
    expect(await checkToken(t, now, deps(200, { id: 'u1', email: 'abcd1@f1-race.invalid' }))).toBeNull();
});

test('Supabase 에 연결이 안 되면 null', async () => {
  const d = deps(200, {});
  d.fetch = (async () => { throw new Error('down'); }) as typeof fetch;
  expect(await checkToken(jwt(now / 1000 + 600), now, d)).toBeNull();
});
