import { displayTime, leaderFinish, slowing, SLOW, SLOW_BEFORE, SLOW_AFTER } from './finish';
import { sliceTimeline } from '../sim/slice';
import { makeRound } from '../sim/round';
import { runRace, RACE_SECONDS } from '../sim/race';

test('결승 시각을 모르면 그대로, 결승 2초 전까지도 그대로', () => {
  expect(displayTime(50, null)).toBe(50);
  expect(displayTime(100 - SLOW_BEFORE, 100)).toBe(98);
});

test('결승 2초 전부터 0.3배, 결승 1초 뒤에 닿는 실제 시각은 2초 전 + 10초', () => {
  expect(SLOW).toBe(0.3);
  expect(displayTime(99, 100)).toBeCloseTo(98 + 0.3, 9);
  const reach = 100 - SLOW_BEFORE + (SLOW_BEFORE + SLOW_AFTER) / SLOW;
  expect(reach).toBeCloseTo(108, 9);
  expect(displayTime(reach, 100)).toBeCloseTo(101, 9);
  expect(slowing(99, 100)).toBe(true);
  expect(slowing(reach + 0.01, 100)).toBe(false);
});

test('그 뒤 2배로 따라잡아 실제 시각과 같아지고, 언제나 실제보다 늦거나 같고 줄지 않는다', () => {
  expect(displayTime(108 + 3.5, 100)).toBeCloseTo(101 + 7, 9);
  expect(displayTime(115, 100)).toBeCloseTo(115, 9);
  expect(displayTime(130, 100)).toBe(130);
  let prev = -1;
  for (let r = 90; r < 130; r += 0.05) {
    const d = displayTime(r, 100);
    expect(d).toBeLessThanOrEqual(r + 1e-9);
    expect(d).toBeGreaterThanOrEqual(prev - 1e-9);
    prev = d;
  }
});

test('1위가 결승선을 지난 시각: 받은 조각에 있으면 그 시각, 아직 없거나 120초 안에 못 들어오면 null', () => {
  const zero = Array(11).fill(0);
  const { pub, secret } = makeRound(1, 4, 7, zero);
  const tl = runRace(pub, secret, 10, zero);
  const w = tl.finish[0], last = tl.cross[w][tl.cross[w].length - 1];
  expect(tl.cross[w].length).toBe(tl.laps * tl.segs);
  expect(leaderFinish(sliceTimeline(tl, -1, RACE_SECONDS))).toBe(last);
  expect(leaderFinish(sliceTimeline(tl, -1, last - 0.5))).toBeNull();
  const none = { ...tl, cross: tl.cross.map((c) => c.slice(0, -1)) }; // 아무도 못 들어온 경기
  expect(leaderFinish(sliceTimeline(none, -1, RACE_SECONDS))).toBeNull();
});
