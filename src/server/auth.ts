// 토큰 확인: Supabase 가 준 토큰을 Supabase 에 물어 사용자를 안다 (서명 확인을 따로 하지 않음, 키 종류와 상관없음).
import { emailToName, normalizeId } from '../shared/loginid';

export interface AuthDeps { url: string; key: string; fetch: typeof fetch; devAuth: boolean }
export interface Who { uid: string; name: string; exp: number /* ms */ }

const DEV_MS = 3600_000;

function expOf(token: string): number | null {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const exp = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))).exp;
    return Number.isFinite(exp) ? exp * 1000 : null;
  } catch {
    return null;
  }
}

export async function checkToken(token: string, now: number, d: AuthDeps): Promise<Who | null> {
  if (token.startsWith('dev:')) {
    // 로컬 시험용. 배포에는 DEV_AUTH 가 없다
    const name = normalizeId(token.slice(4));
    return d.devAuth && name === token.slice(4) ? { uid: 'dev-' + name, name, exp: now + DEV_MS } : null;
  }
  const exp = expOf(token);
  if (exp === null || exp <= now || !d.url) return null;
  try {
    const res = await d.fetch(`${d.url}/auth/v1/user`, { headers: { apikey: d.key, Authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    const u = (await res.json()) as { id?: unknown; email?: unknown };
    const name = typeof u.email === 'string' ? emailToName(u.email) : null;
    return typeof u.id === 'string' && name ? { uid: u.id, name, exp } : null;
  } catch {
    return null;
  }
}
