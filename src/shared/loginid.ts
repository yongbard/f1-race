// 아이디·비밀번호. 속에서는 아이디로 만든 가짜 이메일(메일은 보내지 않는다)의 Supabase 계정이 된다. (jamo_word 와 같은 규칙)
export const MIN_PASSWORD = 6;
export const LOGIN_DOMAIN = 'f1-race.invalid';

/** 앞뒤 공백을 빼고 소문자로. 영문·숫자 4~16자가 아니면 null. */
export function normalizeId(input: string): string | null {
  const s = input.trim().toLowerCase();
  return /^[a-z0-9]{4,16}$/.test(s) ? s : null;
}

export const idToEmail = (id: string) => `${id}@${LOGIN_DOMAIN}`;

export function emailToName(email: string): string | null {
  const at = email.lastIndexOf('@');
  if (at < 0 || email.slice(at + 1) !== LOGIN_DOMAIN) return null;
  const id = email.slice(0, at);
  return normalizeId(id) === id ? id : null;
}
