// 선수·팀 스타일 (5단계, 설계 5.1)
import { DRIVERS, TEAMS, STYLE_KO, STYLE_FX, type DriverStyle, type TeamStyle } from './grid';
import { careOf, wetSlow, teamStyleFactor } from './round';
import { passChance, pitLossOf, wetSwitch, startPenalty, incidentChance, pitLoss, GRID_GAP } from './race';

const byStyle = (s: DriverStyle) => DRIVERS.map((d, i) => [d.ko, i, d.style] as const).filter((x) => x[2] === s);
const names = (s: DriverStyle) => byStyle(s).map((x) => x[0]);
const teams = (s: TeamStyle) => TEAMS.filter((t) => t.style === s).map((t) => t.ko);
const car = (s: DriverStyle) => byStyle(s)[0][1];
const team = (s: TeamStyle) => TEAMS.findIndex((t) => t.style === s);

test('스타일 배정이 설계 표와 같다', () => {
  expect(names('attack')).toEqual(['노리스', '페르스타펜', '안토넬리', '로슨', '콜라핀토', '베어먼']);
  expect(names('defend')).toEqual(['러셀', '알론소', '사인츠', '오콘']);
  expect(names('tyre')).toEqual(['알본', '보르툴레투', '페레스']);
  expect(names('wet')).toEqual(['해밀턴', '스트롤']);
  expect(names('start')).toEqual(['르클레르', '하자르', '린드블라드', '보타스']);
  expect(names('steady')).toEqual(['피아스트리', '가슬리', '휠켄베르크']);
  expect(teams('straight')).toEqual(['페라리', '메르세데스', '윌리엄스']);
  expect(teams('corner')).toEqual(['맥라렌', '애스턴 마틴', '레이싱 불스']);
  expect(teams('pit')).toEqual(['레드불', '아우디']);
  expect(teams('weather')).toEqual(['알핀', '하스', '캐딜락']);
});

test('스타일마다 화면 이름과 뜻이 있다', () => {
  for (const k of ['attack', 'defend', 'tyre', 'wet', 'start', 'steady', 'straight', 'corner', 'pit', 'weather'] as const) {
    expect(STYLE_KO[k].name.length).toBeGreaterThan(1);
    expect(STYLE_KO[k].desc).toMatch(/요$/);
  }
  expect(STYLE_KO.attack.name).toBe('공격형');
  expect(STYLE_KO.weather.name).toBe('날씨 대응');
});

test('추월: 공격형은 더 잘하고, 수비형 상대로는 덜 된다, 0 ~ 1', () => {
  const plain = car('steady'), att = car('attack'), def = car('defend');
  const base = passChance(plain, plain, 0.5, 0.2, 0.4);
  expect(passChance(att, plain, 0.5, 0.2, 0.4)).toBeCloseTo(base + STYLE_FX.pass, 6);
  expect(passChance(plain, def, 0.5, 0.2, 0.4)).toBeCloseTo(base - STYLE_FX.defend, 6);
  expect(passChance(plain, null, 0.5, 0.2, 0.4)).toBeCloseTo(base, 6);
  expect(passChance(att, plain, 1, 1, 0.95)).toBe(1);
  expect(passChance(plain, def, 0, 0, 0)).toBe(0);
});

test('타이어: 관리형은 덜 닳고 공격형은 더 닳는다 (같은 타이어 능력이면)', () => {
  const ratio = (c: number) => careOf(c) / careOf(c, false);
  expect(ratio(car('tyre'))).toBeLessThan(1);
  expect(ratio(car('attack'))).toBeGreaterThan(1);
  expect(ratio(car('defend'))).toBe(1);
});

test('빗길 강자는 젖은 길에서 덜 느려진다, 마른 길은 차이 없음', () => {
  const w = car('wet');
  expect(wetSlow(w, 0.8)).toBeLessThan(wetSlow(w, 0.8, false));
  expect(wetSlow(w, 0)).toBe(0);
  expect(wetSlow(car('attack'), 0.8)).toBe(wetSlow(car('attack'), 0.8, false));
});

test('스타트형은 출발 칸 손해가 적다', () => {
  const s = car('start'), p = car('steady');
  expect(startPenalty(s, 10, 8)).toBeLessThan(startPenalty(p, 10, 8));
  expect(startPenalty(s, 0, 8)).toBe(0);
  expect(startPenalty(p, 10, 8)).toBeCloseTo(10 * GRID_GAP * 8, 9);
});

test('안정형은 사고·고장이 적다', () => {
  const s = car('steady');
  expect(incidentChance(s, 0, 0.0017)).toBeCloseTo(incidentChance(s, 0, 0.0017, false) * STYLE_FX.steady, 12);
  expect(incidentChance(car('attack'), 0, 0.0017)).toBe(incidentChance(car('attack'), 0, 0.0017, false));
});

test('빠른 피트 팀은 덜 잃는다', () => {
  const f = team('pit'), o = team('straight');
  expect(pitLossOf(f, 0.3)).toBeCloseTo(pitLoss(TEAMS[f].crew, 0.3) - STYLE_FX.pit, 9);
  expect(pitLossOf(o, 0.3)).toBeCloseTo(pitLoss(TEAMS[o].crew, 0.3), 9);
});

test('날씨 대응 팀은 날씨 때문에 바꾸는 피트에서 덜 잃는다', () => {
  const w = team('weather'), o = team('corner');
  expect(pitLossOf(w, 0.3, true)).toBeCloseTo(pitLoss(TEAMS[w].crew, 0.3) - STYLE_FX.weatherPit, 9);
  expect(pitLossOf(w, 0.3, false)).toBeCloseTo(pitLoss(TEAMS[w].crew, 0.3), 9);
  expect(pitLossOf(o, 0.3, true)).toBeCloseTo(pitLoss(TEAMS[o].crew, 0.3), 9);
});

test('날씨 대응 팀은 타이어를 더 일찍 바꾼다', () => {
  expect(wetSwitch(team('weather'))).toEqual({ toWet: 0.4, toDry: 0.4 });
  expect(wetSwitch(team('corner'))).toEqual({ toWet: 0.5, toDry: 0.3 });
});

test('직선형 팀은 직선에서 빠르고 코너에서 느리다, 코너형은 반대', () => {
  const st = team('straight'), co = team('corner'), pi = team('pit');
  expect(teamStyleFactor(st, 1)).toBeGreaterThan(0);
  expect(teamStyleFactor(st, 0)).toBeLessThan(0);
  expect(teamStyleFactor(co, 1)).toBeLessThan(0);
  expect(teamStyleFactor(co, 0)).toBeGreaterThan(0);
  expect(teamStyleFactor(pi, 1)).toBe(0);
  expect(teamStyleFactor(st, 0.5)).toBe(0);
});
