import * as S from './spend';
import { hourAt } from './economy';
import { BOOST_MAX } from '../sim/grid';

const kst = (t: string) => Date.parse(t + '+09:00');
test('후원받는 시간: 다음 1시간, 그 시간 마지막 경기(56분) 출발부터 마감, 23시에도 받는다', () => {
  expect(S.sponsorTarget(kst('2026-12-03T13:10:00'))).toBe(hourAt(kst('2026-12-03T14:00:00')));
  expect(S.sponsorTarget(kst('2026-12-03T13:55:59'))).toBe(hourAt(kst('2026-12-03T14:00:00')));
  expect(S.sponsorTarget(kst('2026-12-03T13:56:00'))).toBeNull();
  expect(S.sponsorTarget(kst('2026-12-03T23:10:00'))).toBe(hourAt(kst('2026-12-04T00:00:00')));
  expect(S.sponsorTarget(kst('2026-12-04T00:10:00'))).toBe(hourAt(kst('2026-12-04T01:00:00')));
  expect(S.hourOfRound(14)).toBe(0);
  expect(S.hourOfRound(15)).toBe(1);
  expect(S.ROUNDS_PER_HOUR).toBe(15);
});

test('후원 배수표: 11팀, 범위 안, 강팀일수록 낮다', () => {
  expect(S.SPONSOR_ODDS).toHaveLength(11);
  // 최대 30배 (사용자 결정 5단계), 넘는 팀은 0 (가능성 낮음, 후원 안 받음)
  for (const o of S.SPONSOR_ODDS) if (o !== 0) { expect(o).toBeGreaterThanOrEqual(1.01); expect(o).toBeLessThanOrEqual(30); }
  expect(S.SPONSOR_ODDS.filter((o) => o > 0).length).toBeGreaterThanOrEqual(3);
  const on = S.SPONSOR_ODDS.filter((o) => o > 0);
  expect([0, 1, 2]).toContain(S.SPONSOR_ODDS.indexOf(Math.min(...on))); // 맥라렌·페라리·레드불 중 하나가 가장 낮다
  expect(S.SPONSOR_ODDS[10]).toBe(0); // 캐딜락은 가능성 낮음
});

test('후원 효과는 상한을 넘지 않고, 절반값에서 상한의 절반', () => {
  expect(S.boostOf(0)).toBe(0);
  expect(S.boostOf(S.BOOST_HALF)).toBe(Math.round((BOOST_MAX / 2) * 1e5) / 1e5);
  expect(S.boostOf(1e12)).toBeLessThanOrEqual(BOOST_MAX);
});

test('물건 가격: 모르는 물건은 null', () => {
  expect(S.itemPrice('color:0')).toBe(S.COLOR_PRICE);
  expect(S.itemPrice('color:7')).toBe(300);
  expect(S.itemPrice('flag:10')).toBe(200);
  for (const bad of ['color:8', 'flag:11', 'flag:-1', 'color:1.5', 'color:01', 'hat:1', '', 'color:']) expect(S.itemPrice(bad)).toBeNull();
  expect(S.COLORS).toHaveLength(8);
});

test('칭호 글', () => {
  expect(S.titleText('patron')).toBe('오늘의 큰손');
  expect(S.titleText('main:0')).toBeNull(); // 3단계 칭호는 없앴다
  expect(S.titleText('champ')).toBeNull();
  expect(S.titleText('rank1')).toBe('시즌 챔피언');
  expect(S.titleText('rank3')).toBe('시즌 3위');
  expect(S.titleText('main:11')).toBeNull();
  expect(S.titleText('<b>')).toBeNull();
});

test('정보 가격은 그 회차 베팅 한도에 비례 (최종전 10배)', () => {
  // 측정한 평균 이익 × 1.5 이상 (npm run intelvalue -- 600, 한도 300): 날씨 +6, 타이어 +277, 컨디션 +133
  expect(S.INTEL_PRICE).toEqual({ weather: 20, tyres: 110, form: 170 }); // 추월을 늘린 뒤 다시 잰 값 (모두 한 경기 한도 300 아래)
  expect(S.intelPrice('form', 601)).toBe(S.INTEL_PRICE.form);
  expect(S.intelPrice('form', 359)).toBe(S.INTEL_PRICE.form * 10);
  expect(S.intelPrice('weather', 359 + 360)).toBe(S.INTEL_PRICE.weather * 10);
});

test('hourWinners: 우승 수 1위 하나, 같으면 점수, 그래도 같으면 모두', () => {
  const z = Array(11).fill(0);
  const pts = z.slice(); pts[3] = 40; pts[0] = 60;
  const w = z.slice(); w[3] = 3; w[0] = 2;
  expect(S.hourWinners(pts, w)).toEqual([3]); // 점수는 0번이 많아도 우승 수로
  const w2 = z.slice(); w2[3] = 2; w2[0] = 2;
  expect(S.hourWinners(pts, w2)).toEqual([0]);
  const tie = z.slice(); tie[2] = 30; tie[5] = 30;
  const w3 = z.slice(); w3[2] = 1; w3[5] = 1;
  expect(S.hourWinners(tie, w3)).toEqual([2, 5]);
  expect(S.hourWinners(z, z)).toEqual([]); // 경기가 없던 시간
});
