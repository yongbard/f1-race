import { intelText } from './intel';
import { makeRound, type Weather } from '../../sim/round';
import { DRIVERS, TEAMS } from '../../sim/grid';

const base = makeRound(1, 1, 2, Array(11).fill(0)).pub;
const pub = (weather: Weather) => ({ ...base, weather });

test('날씨 정보 글은 출발 날씨에 따라', () => {
  expect(intelText({ what: 'weather', chance: 0.37 }, pub('sun'))).toContain('비가 올 확률 37%');
  expect(intelText({ what: 'weather', chance: 0.5 }, pub('rain'))).toContain('비가 그칠 확률 50%');
});

test('타이어 계획은 팀마다', () => {
  const plan = TEAMS.map((_, i) => (i === 0 ? { start: 'S' as const, pitLap: 2 } : i === 1 ? { start: 'H' as const, pitLap: null } : i === 2 ? { start: 'S' as const, pitLap: null } : { start: 'W' as const, pitLap: null }));
  const html = intelText({ what: 'tyres', plan }, pub('sun'));
  expect(html).toContain('맥라렌');
  expect(html).toContain('소프트 출발, 2바퀴 끝에 새 소프트로');
  expect(html).toContain('하드로 끝까지');
  expect(html).toContain('소프트로 끝까지');
  expect(html).toContain('웨트 출발');
});

test('컨디션은 좋은 순', () => {
  const condition = Array(22).fill(0);
  condition[5] = -0.4;
  condition[2] = 0.3;
  const html = intelText({ what: 'form', condition }, pub('sun'));
  expect(html.indexOf(DRIVERS[5].ko)).toBeLessThan(html.indexOf(DRIVERS[0].ko));
  expect(html.indexOf(DRIVERS[2].ko)).toBeGreaterThan(html.indexOf(DRIVERS[0].ko));
  expect(html).toContain('−0.40');
  expect(html).toContain('+0.30');
});

test('컨디션 폭이 작아도(5단계 0.015) 차이가 보이게 소수 셋째 자리', () => {
  const condition = Array(22).fill(0);
  condition[1] = -0.012;
  expect(intelText({ what: 'form', condition }, pub('sun'))).toContain('−0.012초');
});
