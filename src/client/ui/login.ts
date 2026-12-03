// 로그인 창: 로그인 / 가입 / 구경만 할게요. jamo_word 의 로그인 창 모양을 따른다.
import type { Auth } from '../auth';
import { MIN_PASSWORD, normalizeId } from '../../shared/loginid';

const GUEST_KEY = 'f1-guest';
const MSG = {
  id: '아이디는 영문 소문자·숫자 4 ~ 16자예요',
  short: `비밀번호는 ${MIN_PASSWORD}자 이상이에요`,
  mismatch: '비밀번호가 서로 달라요',
  wrong: '아이디나 비밀번호가 맞지 않아요',
  taken: '이미 있는 아이디예요',
  network: '연결이 안 돼요. 잠시 뒤 다시 해 주세요',
  forget: '비밀번호를 잊으면 찾을 수 없어요',
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...kids);
  return e;
}

const field = (placeholder: string, type: string, autocomplete: string) =>
  el('input', { type, placeholder, autocomplete, maxLength: 40, className: 'line-input', autocapitalize: 'off', spellcheck: false });

const guestChosen = () => {
  try {
    return localStorage.getItem(GUEST_KEY) === '1';
  } catch {
    return false;
  }
};

export function openLogin(auth: Auth): void {
  let joining = false;
  const id = field('아이디', 'text', 'username');
  const pw = field('비밀번호', 'password', 'current-password');
  const pw2 = field('비밀번호 한 번 더', 'password', 'new-password');
  const msg = el('p', { className: 'sheet-msg' });
  const ok = el('button', { type: 'submit', className: 'ink-btn' });
  const swap = el('button', { type: 'button', className: 'plain-btn' });
  const guest = el('button', { type: 'button', className: 'plain-btn', textContent: '구경만 할게요' });
  const title = el('h2');
  const form = el('form', {}, id, pw, pw2, msg, el('div', { className: 'sheet-actions' }, swap, ok), guest);
  const d = el('dialog', { className: 'sheet' }, el('div', { className: 'sheet-body' }, title, form));
  const render = () => {
    title.textContent = joining ? '가입' : '로그인';
    ok.textContent = joining ? '가입하기' : '로그인';
    swap.textContent = joining ? '로그인으로' : '처음이면 가입';
    pw2.hidden = !joining;
    pw.autocomplete = joining ? 'new-password' : 'current-password';
    msg.textContent = joining ? MSG.forget : '';
  };
  const close = () => { d.close(); d.remove(); };
  swap.onclick = () => { joining = !joining; render(); };
  guest.onclick = () => {
    try { localStorage.setItem(GUEST_KEY, '1'); } catch { /* 못 적으면 다음에 또 묻는다 */ }
    close();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const name = normalizeId(id.value);
    if (!name) return void (msg.textContent = MSG.id);
    if (pw.value.length < MIN_PASSWORD) return void (msg.textContent = MSG.short);
    if (joining && pw.value !== pw2.value) return void (msg.textContent = MSG.mismatch);
    ok.disabled = true;
    const r = joining ? await auth.signUp(name, pw.value) : await auth.signIn(name, pw.value);
    ok.disabled = false;
    if (r === 'ok') return close();
    msg.textContent = MSG[r];
  };
  d.addEventListener('cancel', close);
  render();
  document.body.append(d);
  d.showModal();
}

/** 처음 열 때: 로그인하지 않았고 "구경만" 을 고른 적이 없으면 로그인 창 */
export async function loginOnStart(auth: Auth): Promise<void> {
  if (!(await auth.token()) && !guestChosen()) openLogin(auth);
}
