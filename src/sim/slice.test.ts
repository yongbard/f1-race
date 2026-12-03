import { sliceTimeline, mergeSlice, type TimelineSlice } from './slice';
import { runRace } from './race';
import { makeRound } from './round';

const zero = Array(11).fill(0);
// 세이프티카, 날씨 변화, 리타이어, 피트가 모두 있는 경기
function eventful() {
  for (let i = 0; ; i++) {
    const { pub, secret } = makeRound(i, i * 3 + 1, i * 5 + 2, zero);
    const tl = runRace(pub, secret, i * 7 + 3, zero);
    if (tl.sc.length && tl.wet.length > 1 && tl.retires.length && tl.pits.length) return tl;
  }
}
const tl = eventful();

test('조각을 이어 붙이면 한 번에 자른 것과 같다', () => {
  let acc = null as TimelineSlice | null;
  let prev = -1;
  const cuts = [0, 37.5, 120, 121, tl.sc[0].from + 1, 300, 420];
  for (const cut of cuts.sort((a, b) => a - b)) { acc = mergeSlice(acc, sliceTimeline(tl, prev, cut)); prev = cut; }
  expect(acc).toEqual(sliceTimeline(tl, -1, 420));
});

test('upTo 뒤의 내용은 없다', () => {
  const s = sliceTimeline(tl, -1, 200);
  for (const c of s.cross) for (const x of c) expect(x).toBeLessThanOrEqual(200);
  for (const e of [...s.pits, ...s.retires]) expect(e.t).toBeLessThanOrEqual(200);
  for (const e of s.sc) { expect(e.from).toBeLessThanOrEqual(200); expect(e.to).toBeLessThanOrEqual(200); }
  for (const w of s.wet) expect(w.t).toBeLessThanOrEqual(200);
  expect(s.finish).toBeNull();
  expect(sliceTimeline(tl, -1, 420).finish).toEqual(tl.finish);
});

test('세이프티카 끝은 upTo 로 잘린다', () => {
  const sc = tl.sc[0];
  const s = sliceTimeline(tl, -1, sc.from + 1);
  expect(s.sc.find(x => x.from === sc.from)!.to).toBe(Math.min(sc.to, sc.from + 1));
});

test('빈틈이 있으면 합치지 않는다', () => {
  expect(mergeSlice(sliceTimeline(tl, -1, 100), sliceTimeline(tl, 105, 200))).toBeNull();
  expect(mergeSlice(null, sliceTimeline(tl, 100, 200))).toBeNull();
});
