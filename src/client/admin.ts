// 관리자 페이지: 운영자 계정으로 로그인하면 서버 상태, 공지, 사용자(돈·이름·정지), 회차 무효, 기록, 전체 리셋.
// 관리자인지는 서버가 ADMIN_UID 로 본다. 아니면 내 사용자 번호를 보여 준다(서버 변수에 넣을 때 쓰도록).
import { Net } from './net';
import { makeAuth } from './auth';
import { openLogin, loginOnStart } from './ui/login';
import { logHtml, resetReady, statusHtml, usersHtml } from './ui/admin';
import { roundLabel } from './ui/ko';
import type { AdminLogRow, AdminOp, AdminStatus, AdminUser } from '../shared/protocol';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const val = (id: string) => $<HTMLInputElement>(id).value;
const who = $('who'), body = $('body'), msg = $('msg'), loginBtn = $<HTMLButtonElement>('login');

const auth = makeAuth();
const url = import.meta.env.VITE_SERVER_URL ?? 'ws://127.0.0.1:8787/ws';
let checked = false;
const net = new Net(url, (s) => {
  if (!s.me) {
    checked = false;
    body.hidden = true;
    who.textContent = auth ? '운영자 계정으로 로그인해 주세요' : '로그인 서버가 없어요';
    loginBtn.hidden = !auth;
    return;
  }
  loginBtn.hidden = true;
  if (!checked) {
    checked = true;
    void check();
  }
}, () => auth?.token() ?? Promise.resolve(null));
auth?.onChange(() => {
  checked = false;
  net.reauth();
});
if (auth) void loginOnStart(auth);
loginBtn.onclick = () => auth && openLogin(auth);

const ERR: Record<string, string> = { bad: '할 수 없어요 (값을 확인해 주세요)', closed: '이미 정산된 회차예요', network: '연결이 안 돼요' };
async function ask(op: AdminOp): Promise<unknown> {
  const r = await net.request({ t: 'admin', op });
  msg.textContent = r.ok ? '' : ERR[r.code ?? 'network'] ?? '할 수 없어요';
  return r.ok ? (r.data ?? true) : null;
}

async function status() {
  const st = (await ask({ op: 'status' })) as AdminStatus | null;
  if (st) $('status').innerHTML = statusHtml(st) + `<p class="dim">지금 회차 번호 ${st.round} (${roundLabel(st.round)})</p>`;
  return st;
}
async function check() {
  if (!(await status())) {
    body.hidden = true;
    who.textContent = `관리자 계정이 아니에요. 내 사용자 번호: ${(await auth?.uid()) ?? '알 수 없음'}`;
    msg.textContent = '';
    return;
  }
  who.textContent = `${auth?.name() ?? ''} 으로 관리 중`;
  body.hidden = false;
  void users();
  void log();
}
async function users() {
  const r = await ask({ op: 'users', q: val('q') });
  if (r) $('users').innerHTML = usersHtml(r as AdminUser[]);
}
async function log() {
  const r = await ask({ op: 'log' });
  if (r) $('log').innerHTML = logHtml(r as AdminLogRow[]);
}
const done = (text: string) => {
  msg.textContent = text;
  void users();
  void log();
};

body.onclick = async (e) => {
  const t = e.target as HTMLElement;
  const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
  const uid = t.closest<HTMLElement>('[data-uid]')?.dataset.uid;
  if (act === 'status') void status();
  if (act === 'users') void users();
  if (act === 'log') void log();
  if (act === 'notice' && (await ask({ op: 'notice', text: val('notice-text').trim() || null }))) done('공지를 바꿨어요');
  if (act === 'give-all') {
    const amount = Number(val('all-amount'));
    if (window.confirm(`모두에게 ${amount} 을 ${amount > 0 ? '줄까요' : '뺄까요'}?`) && (await ask({ op: 'give', uid: null, amount, reason: val('all-reason') })))
      done('모두에게 반영했어요');
  }
  if (act === 'void') {
    const round = Number(val('void-round'));
    if (window.confirm(`${round} 회차의 정산 전 베팅을 모두 돌려줄까요?`) && (await ask({ op: 'void', round }))) done('회차를 무효로 했어요');
  }
  if (act === 'reset') {
    if (!resetReady(val('reset-text'))) {
      msg.textContent = '확인 문구를 리셋 이라고 정확히 써 주세요';
      return;
    }
    if (window.confirm('정말 모든 게임 기록을 지울까요? 되돌릴 수 없어요') && (await ask({ op: 'reset', confirm: '리셋' }))) done('리셋했어요');
  }
  if (!uid) return;
  if (act === 'give') {
    const amount = Number(window.prompt('줄 금액 (빼려면 -)') ?? '');
    const reason = window.prompt('사유') ?? '';
    if (amount && (await ask({ op: 'give', uid, amount, reason }))) done('돈을 반영했어요');
  }
  if (act === 'rename') {
    const name = window.prompt('새 이름 (1 ~ 12자)');
    if (name && (await ask({ op: 'rename', uid, name }))) done('이름을 바꿨어요');
  }
  if (act === 'ban') {
    const on = t.closest<HTMLElement>('[data-on]')?.dataset.on === '1';
    const reason = on ? (window.prompt('정지 사유') ?? '') : '';
    if (await ask({ op: 'ban', uid, on, reason })) done(on ? '정지했어요' : '정지를 풀었어요');
  }
};
