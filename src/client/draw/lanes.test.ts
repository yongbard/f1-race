import { stepLanes, placeSide, CAR_LEN, CAR_PX, PIT_LANE, Y_STEP, type LaneState } from './lanes';
import { carStates, type CarState } from '../playback';
import { sliceTimeline } from '../../sim/slice';
import { makeRound } from '../../sim/round';
import { runRace, RACE_SECONDS } from '../../sim/race';

const st = (car: number, pos: number, dist: number, o: Partial<CarState> = {}): CarState =>
  ({ car, pos, dist, gap: 0, tyre: 'S', retired: false, finished: false, inPit: false, pitLeft: null, ...o });
const settle = (m: Map<number, LaneState>, states: CarState[], n = 20) => { for (let i = 0; i < n; i++) m = stepLanes(m, states); return m; };

test('처음에는 순위대로 0,1,2,3,0,1…', () => {
  const m = stepLanes(new Map(), [0, 1, 2, 3, 4, 5].map((c) => st(c, c + 1, 1 - c * 0.1)));
  expect([0, 1, 2, 3, 4, 5].map((c) => m.get(c)!.lane)).toEqual([0, 1, 2, 3, 0, 1]);
  expect(m.get(5)!.y).toBe(1);
});

test('같은 줄 앞차에 차 한 대 길이 안으로 붙으면 비어 있는 옆 줄로 비킨다', () => {
  const m = stepLanes(new Map([[0, { lane: 0, y: 0 }], [1, { lane: 0, y: 0 }]]), [st(0, 1, 1), st(1, 2, 1 - CAR_LEN / 2)]);
  expect(m.get(0)!.lane).toBe(0); // 앞차는 그대로
  expect(m.get(1)!.lane).toBe(1); // 뒤차가 옆으로
  expect(m.get(1)!.y).toBeCloseTo(Y_STEP, 9); // 한 번에 다 옮기지 않는다
});

test('옆 줄이 모두 막혀 있으면 그대로 뒤에 붙어 간다', () => {
  const prev = new Map<number, LaneState>([[0, { lane: 1, y: 1 }], [1, { lane: 0, y: 0 }], [2, { lane: 2, y: 2 }], [4, { lane: 3, y: 3 }], [3, { lane: 1, y: 1 }]]);
  const m = stepLanes(prev, [st(0, 1, 1), st(1, 2, 1 - CAR_LEN / 3), st(2, 3, 1 - CAR_LEN / 3), st(4, 4, 1 - CAR_LEN / 3), st(3, 5, 1 - CAR_LEN / 2)]);
  expect(m.get(3)!.lane).toBe(1);
});

test('피트에 멈춘 차는 피트 줄, 나오면 비어 있는 줄로', () => {
  let m = settle(new Map(), [st(0, 1, 1, { inPit: true, pitLeft: 2 }), st(1, 2, 0.5)]);
  expect(m.get(0)!.lane).toBe(PIT_LANE);
  expect(m.get(0)!.y).toBeCloseTo(PIT_LANE, 9);
  m = stepLanes(m, [st(0, 1, 1), st(1, 2, 0.5)]);
  expect(m.get(0)!.lane).toBeLessThan(PIT_LANE);
});

test('y 는 한 번에 줄 간격의 1/8 까지만 움직인다 (순간 이동 없음)', () => {
  const m = stepLanes(new Map([[0, { lane: 3, y: 3 }]]), [st(0, 1, 1)]);
  expect(Math.abs(m.get(0)!.y - 3)).toBeLessThanOrEqual(Y_STEP + 1e-12);
});

test('실제 경기 재생: 보이는 자리에서 같은 줄 두 차가 겹치지 않고, 줄 바꾸기(추월)가 일어난다', () => {
  const zero = Array(11).fill(0);
  let moves = 0;
  for (let r = 0; r < 3; r++) {
    const { pub, secret } = makeRound(r, r * 3 + 1, r * 5 + 2, zero);
    const race = sliceTimeline(runRace(pub, secret, r * 7 + 3, zero), -1, RACE_SECONDS);
    let m = new Map<number, LaneState>();
    for (let t = 0; t < 110; t += 1 / 15) {
      const states = carStates(pub, race, t);
      const before = new Map([...m].map(([c, l]) => [c, l.lane]));
      m = stepLanes(m, states);
      for (const [c, l] of m) if (before.has(c) && before.get(c) !== l.lane && l.lane !== PIT_LANE && before.get(c) !== PIT_LANE) moves++;
      const cam = states.find((s) => !s.retired)!;
      const shown = placeSide(states, m, cam.dist, 260);
      for (const a of shown) for (const b of shown)
        if (a.car < b.car && Math.round(a.y) === Math.round(b.y)) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(CAR_PX - 0.01);
    }
  }
  expect(moves).toBeGreaterThan(30);
});

test('보이는 자리: 앞차와 겹치지 않으면 실제 거리 그대로', () => {
  const states = [st(0, 1, 1), st(1, 2, 1 - 3 * CAR_LEN)];
  const m = new Map<number, LaneState>([[0, { lane: 0, y: 0 }], [1, { lane: 0, y: 0 }]]);
  const p = placeSide(states, m, 1, 260);
  expect(p.find((q) => q.car === 0)!.x).toBe(260);
  expect(p.find((q) => q.car === 1)!.x).toBeCloseTo(260 - 3 * CAR_PX, 6);
});
