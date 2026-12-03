// 화면: 서버 시각보다 DELAY_MS 늦게, 30fps 로 그린다.
import { DELAY_MS } from '../shared/protocol';
import { phaseAt } from '../sim/schedule';
import { RACE_SECONDS } from '../sim/race';
import { Net, type Full, type State } from './net';
import { carStates, wetAt, type CarState } from './playback';
import { drawSide } from './draw/side';
import { drawMinimap } from './draw/minimap';
import { drawChase } from './draw/chase';
import { renderBoard } from './ui/board';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const main = $<HTMLCanvasElement>('main').getContext('2d')!;
const mini = $<HTMLCanvasElement>('mini').getContext('2d')!;
const hudLeft = $('hud-left'), hudRight = $('hud-right'), camtag = $('camtag'), camicon = $('camicon'), board = $('board');

const url = import.meta.env.VITE_SERVER_URL ?? 'ws://127.0.0.1:8787/ws';
let state: State | null = null;
let prev: Full | null = null; // 화면이 아직 지난 회차를 그리는 동안 쓴다
let cam: number | null = null;
let frame = 0;

const net = new Net(url, (s) => {
  if (state && s.cur.round !== state.cur.round) prev = state.cur;
  state = s;
});

function setCam(car: number | null) {
  cam = car;
  camicon.textContent = car === null ? '📺' : '📷';
  camtag.textContent = car === null ? '중계' : '따라가기';
}

function weatherText(r: Full, wet: number): string {
  if (wet > 0.3) return '☂ 비';
  return r.pub?.weather === 'cloud' ? '☁ 흐림' : '☀ 맑음';
}

function shown(round: number): Full | null {
  if (state?.cur.round === round) return state.cur;
  if (prev?.round === round) return prev;
  return null;
}

function tick() {
  frame++;
  const ph = phaseAt(net.serverNow() - DELAY_MS);
  const r = shown(ph.round);
  if (!r?.pub || !r.race) {
    hudLeft.textContent = net.connected ? '경기 준비 중…' : '연결 중…';
    hudRight.textContent = '';
    return;
  }
  const t = Math.min(ph.elapsed / 1000, RACE_SECONDS);
  const states: CarState[] = carStates(r.pub, r.race, t);
  const wet = wetAt(r.race, t);
  const slow = r.race.sc.some((s) => t >= s.from && t < s.to);
  const lead = states[0];
  const lap = Math.min(r.pub.laps, Math.max(1, Math.floor(lead.dist) + 1));
  hudLeft.textContent = `R#${r.round} · LAP ${lap}/${r.pub.laps}${slow ? ' · SC' : ''}`;
  hudRight.textContent = weatherText(r, wet);
  const focus = cam !== null && states.some((s) => s.car === cam && !s.retired) ? cam : null;
  if (focus === null) drawSide(main, states, wet, frame, null, slow);
  else drawChase(main, r.pub.track, states, focus, wet, frame);
  drawMinimap(mini, r.pub.track, states, cam);
  if (frame % 15 === 1) renderBoard(board, states, cam, (car) => { setCam(car); renderBoard(board, states, cam, setCam); });
}

let last = 0;
function loop(ts: number) {
  if (ts - last >= 1000 / 30) {
    last = ts;
    tick();
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
