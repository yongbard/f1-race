import * as S from './spend';
import { seasonStartMs } from './economy';
import { BOOST_MAX, TEAMS } from '../sim/grid';

test('보상 배수: 순위 + 오른 만큼, 0.5 ~ 2배', () => {
  expect(S.payoutMult(1, 1)).toBe(1.5); // McLaren 1위 지킴
  expect(S.payoutMult(2, 1)).toBe(1.2); // McLaren 1 → 2위
  expect(S.payoutMult(1, 4)).toBe(2); // Mercedes 4 → 1위 (상한)
  expect(S.payoutMult(6, 11)).toBe(2); // Cadillac 11 → 6위
  expect(S.payoutMult(11, 11)).toBe(0.5);
  expect(S.payoutMult(11, 1)).toBe(0.5); // 하한
  expect(S.payoutMult(5, 5)).toBe(1.1);
  expect(S.payoutMult(3, 2)).toBe(1.1);
});

test('일요일 밤 후원은 몫이 거의 없다', () => {
  const s1 = seasonStartMs(1);
  expect(S.sponsorWeight(1000, seasonStartMs(0))).toBe(1000);
  expect(S.sponsorWeight(1000, (seasonStartMs(0) + s1) / 2)).toBe(500);
  expect(S.sponsorWeight(1000, s1 - 60_000)).toBe(0); // 1분 남음: 1000 × 1/10080 → 0
  expect(S.sponsorWeight(1000, s1)).toBe(1000); // 새 시즌 시작
});

test('돌려받는 돈은 정수', () => {
  expect(S.sponsorReturn(1000, 1.5)).toBe(1500);
  expect(S.sponsorReturn(333, 1.1)).toBe(366);
  expect(S.sponsorReturn(1000, 1.2)).toBe(1200);
  expect(S.sponsorReturn(0, 2)).toBe(0);
});

test('후원 효과는 상한 1% 를 넘지 않는다', () => {
  expect(BOOST_MAX).toBe(0.01);
  expect(S.boostOf(0)).toBe(0);
  expect(S.boostOf(20000)).toBe(0.005);
  expect(S.boostOf(1e12)).toBeLessThanOrEqual(0.01);
});

test('팀 순위: 점수 없는 팀은 뒤에 번호 순', () => {
  const r = S.teamRanks([{ id: 3, pts: 50, wins: 2 }, { id: 0, pts: 40, wins: 1 }]);
  expect(r).toHaveLength(11);
  expect(r[3]).toBe(1);
  expect(r[0]).toBe(2);
  expect(r[1]).toBe(3);
  expect(r[10]).toBe(11);
});

test('물건 가격: 모르는 물건은 null', () => {
  expect(S.itemPrice('color:0')).toBe(S.COLOR_PRICE);
  expect(S.itemPrice('color:7')).toBe(300);
  expect(S.itemPrice('flag:10')).toBe(200);
  for (const bad of ['color:8', 'flag:11', 'flag:-1', 'color:1.5', 'color:01', 'hat:1', '', 'color:']) expect(S.itemPrice(bad)).toBeNull();
  expect(S.COLORS).toHaveLength(8);
});

test('칭호 글', () => {
  expect(S.titleText('main:0')).toBe(`${TEAMS[0].name} 메인 스폰서`);
  expect(S.titleText('champ')).toBe('후원 팀 시즌 우승');
  expect(S.titleText('rank1')).toBe('시즌 챔피언');
  expect(S.titleText('rank3')).toBe('시즌 3위');
  expect(S.titleText('main:11')).toBeNull();
  expect(S.titleText('<b>')).toBeNull();
});

test('정보 가격은 그 회차 베팅 한도에 비례 (최종전 10배)', () => {
  expect(S.intelPrice('form', 601)).toBe(S.INTEL_PRICE.form);
  expect(S.intelPrice('form', 990)).toBe(S.INTEL_PRICE.form * 10);
  expect(S.intelPrice('weather', 990 + 1008)).toBe(S.INTEL_PRICE.weather * 10);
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
