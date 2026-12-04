import { carStates, wetAt } from './playback';
import { sliceTimeline, mergeSlice } from '../sim/slice';
import { runRace, RACE_SECONDS } from '../sim/race';
import { makeRound } from '../sim/round';

const zero = Array(11).fill(0);
function pick(ok: (tl: ReturnType<typeof runRace>) => boolean) {
  for (let i = 0; ; i++) {
    const { pub, secret } = makeRound(i, i * 3 + 1, i * 5 + 2, zero);
    const tl = runRace(pub, secret, i * 7 + 3, zero);
    if (ok(tl)) return { pub, tl };
  }
}
// 타이어 종류가 바뀌는 피트가 있는 경기 (새 소프트로만 바꾸는 피트는 종류가 같다)
const changes = (t: ReturnType<typeof runRace>) => t.pits.filter((p) => p.to !== t.startTyre[p.car]);
const { pub, tl } = pick(t => t.retires.length > 0 && changes(t).length > 0 && t.wet.length > 1);
const full = sliceTimeline(tl, -1, RACE_SECONDS);

test('출발 전에는 그리드 순서', () => {
  expect(carStates(pub, full, 0).map(c => c.car)).toEqual(pub.grid);
});
test('통과 시각에는 그 경계에 있다', () => {
  const car = pub.grid[0], k = 10;
  const st = carStates(pub, full, tl.cross[car][k]).find(c => c.car === car)!;
  expect(st.dist).toBeCloseTo((k + 1) / tl.segs, 6);
});
test('거리는 줄지 않는다', () => {
  const last = new Map<number, number>();
  for (let t = 0; t <= RACE_SECONDS; t += 0.5)
    for (const s of carStates(pub, full, t)) {
      expect(s.dist).toBeGreaterThanOrEqual((last.get(s.car) ?? -Infinity) - 1e-9);
      last.set(s.car, s.dist);
    }
});
test('리타이어 뒤에는 retired 이고 맨 뒤', () => {
  const r = tl.retires[0];
  const sts = carStates(pub, full, r.t + 1);
  const me = sts.find(s => s.car === r.car)!;
  expect(me.retired).toBe(true);
  expect(me.gap).toBeNull();
  const firstOut = sts.findIndex(s => s.retired);
  expect(sts.slice(firstOut).every(s => s.retired)).toBe(true);
});
test('피트 시각 뒤 타이어가 바뀐다', () => {
  const p = changes(tl)[0];
  expect(carStates(pub, full, p.t - 0.01).find(s => s.car === p.car)!.tyre).not.toBe(p.to);
  const after = carStates(pub, full, p.t + 0.5).find(s => s.car === p.car)!;
  expect(after.tyre).toBe(p.to);
  expect(after.inPit).toBe(true);
});
test('선두의 차이는 0, 순위는 1부터', () => {
  const sts = carStates(pub, full, 200);
  expect(sts[0].pos).toBe(1);
  expect(sts[0].gap).toBe(0);
  expect(sts.map(s => s.pos)).toEqual([...Array(22).keys()].map(i => i + 1));
});
test('끝나면 최종 순위대로, 완주 표시', () => {
  const sts = carStates(pub, full, RACE_SECONDS);
  expect(sts.map(s => s.car)).toEqual(tl.finish);
  expect(sts[0].finished).toBe(true);
});
test('끊긴 뒤 다시 받으면 같은 결과', () => {
  const a = mergeSlice(mergeSlice(null, sliceTimeline(tl, -1, 100))!, sliceTimeline(tl, 100, 200))!;
  const b = sliceTimeline(tl, -1, 200);
  expect(carStates(pub, a, 150)).toEqual(carStates(pub, b, 150));
});
test('받은 것보다 뒤를 물으면 받은 끝에서 멈춘다', () => {
  const s = sliceTimeline(tl, -1, 100);
  expect(carStates(pub, s, 180)).toEqual(carStates(pub, s, 100));
});
test('젖은 정도는 기록 점 사이 선형', () => {
  const w = tl.wet;
  const a = w[1], b = w[2];
  expect(wetAt(full, (a.t + b.t) / 2)).toBeCloseTo((a.wetness + b.wetness) / 2, 6);
  expect(wetAt(full, 0)).toBe(w[0].wetness);
});
