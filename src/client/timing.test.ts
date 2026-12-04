import { DELAY_MS, SYNC_MS } from '../shared/protocol';
import { runRace, RACE_SECONDS } from '../sim/race';
import { makeRound } from '../sim/round';

// 화면 시각 t 에 받은 자료의 끝은 최악으로 t + (DELAY − SYNC − 왕복 1초).
// 그 안에 달리는 차의 다음 경계 통과가 들어 있어야 차가 구간 끝에서 멈칫하지 않는다.
// (출발 직후 첫 구간과 피트 구간은 차가 서 있는 게 자연스러워 뺀다)
test('화면 시각에 달리는 차의 다음 통과를 늘 안다', () => {
  const margin = (DELAY_MS - SYNC_MS - 1000) / 1000;
  const zero = Array(11).fill(0);
  let misses = 0, checks = 0;
  for (let i = 0; i < 60; i++) {
    const { pub, secret } = makeRound(i, i * 3 + 1, i * 5 + 2, zero);
    const tl = runRace(pub, secret, i * 7 + 3, zero);
    tl.cross.forEach((c, car) => {
      const pitAt = new Set(tl.pits.filter(p => p.car === car).map(p => p.t));
      for (let k = 1; k < c.length; k++) {
        if (pitAt.has(c[k - 1])) continue;
        for (let t = Math.ceil(c[k - 1]); t < c[k] && t <= RACE_SECONDS; t++) {
          checks++;
          if (c[k] > t + margin) misses++;
        }
      }
    });
  }
  expect(checks).toBeGreaterThan(100_000); // 3바퀴 2분 경기 60판
  expect(misses).toBe(0);
});
