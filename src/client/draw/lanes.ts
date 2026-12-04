// 옆 화면·1인칭이 같이 쓰는 줄: 차마다 줄(0 ~ 3 길, 4 피트)을 기억한다. 같은 줄 앞차에 붙으면 비어 있는 옆 줄로 비켜 나란히 달리다 앞선다.
// y 는 그릴 줄 위치로, 한 번(프레임)에 줄 간격의 1/8 씩 따라가 순간 이동이 없다.
import type { CarState } from '../playback';

export interface LaneState { lane: number; y: number }
// 경기는 한 덩어리로 달린다 (30초에 22대가 약 1.4초 안). 그래서 옆 화면을 바퀴당 8000px 로 당겨 보고 줄을 4개 쓴다.
export const LANES = 4;
export const PIT_LANE = LANES;
export const PX_PER_LAP = 8000;
export const CAR_PX = 32; // 옆 화면 차 한 대 길이 (그림 30px + 틈)
export const CAR_LEN = CAR_PX / PX_PER_LAP;
export const Y_STEP = 1 / 8;

const MID = (LANES - 1) / 2;
const ROAD_LANES = [...Array(LANES).keys()];
const NEAR_MIDDLE = [...ROAD_LANES].sort((a, b) => Math.abs(a - MID) - Math.abs(b - MID) || a - b);

export function stepLanes(prev: Map<number, LaneState>, states: CarState[]): Map<number, LaneState> {
  const next = new Map<number, LaneState>();
  const run = states.filter((s) => !s.retired).sort((a, b) => b.dist - a.dist);
  const laneNow = (car: number) => next.get(car)?.lane ?? prev.get(car)?.lane;
  // 그 줄에 앞뒤 차 한 대 길이 안의 차가 있나 (ahead 면 앞차만)
  const taken = (s: CarState, l: number, ahead: boolean) =>
    run.some((o) => o !== s && !o.inPit && laneNow(o.car) === l && Math.abs(o.dist - s.dist) < CAR_LEN && (!ahead || o.dist >= s.dist));
  for (const s of run) {
    const p = prev.get(s.car);
    let lane = p ? p.lane : (s.pos - 1) % LANES;
    if (s.inPit) lane = PIT_LANE;
    else if (lane === PIT_LANE) lane = NEAR_MIDDLE.find((l) => !taken(s, l, false)) ?? NEAR_MIDDLE[0];
    else if (taken(s, lane, true)) {
      const cur = lane;
      const other = ROAD_LANES.filter((l) => l !== cur).sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur) || Math.abs(a - MID) - Math.abs(b - MID));
      lane = other.find((l) => !taken(s, l, false)) ?? lane; // 가까운 줄부터
    }
    const y0 = p ? p.y : lane;
    next.set(s.car, { lane, y: y0 + Math.max(-Y_STEP, Math.min(Y_STEP, lane - y0)) });
  }
  return next;
}

/** 옆 화면에 그릴 자리. 카메라 차가 camX, 거리 차이로 x. 줄이 꽉 차 겹칠 때는 같은 줄 앞차 뒤로 한 대 길이만큼 물려 그린다 (겹쳐 보이지 않게) */
export function placeSide(states: CarState[], lanes: Map<number, LaneState>, camDist: number, camX: number): { car: number; x: number; y: number }[] {
  const run = states.filter((s) => !s.retired && lanes.has(s.car)).sort((a, b) => b.dist - a.dist);
  const lastX = new Map<number, number>(); // 줄마다 바로 앞에 그린 차의 x
  return run.map((s) => {
    const y = lanes.get(s.car)!.y, row = Math.round(y);
    let x = camX - (camDist - s.dist) * PX_PER_LAP;
    const ahead = lastX.get(row);
    if (ahead !== undefined) x = Math.min(x, ahead - CAR_PX);
    lastX.set(row, x);
    return { car: s.car, x, y };
  });
}
