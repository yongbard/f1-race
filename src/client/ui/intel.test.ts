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
  const plan = TEAMS.map((_, i) => ({ start: i === 0 ? 'S' as const : i === 1 ? 'H' as const : 'W' as const, pitLap: 6 }));
  const html = intelText({ what: 'tyres', plan }, pub('sun'));
  expect(html).toContain(`${TEAMS[0].name}`);
  expect(html).toContain('소프트 출발, 6바퀴에 하드로');
  expect(html).toContain('하드 출발, 6바퀴에 소프트로');
  expect(html).toContain('비 타이어 출발');
});

test('컨디션은 좋은 순', () => {
  const condition = Array(22).fill(0);
  condition[5] = -0.4;
  condition[2] = 0.3;
  const html = intelText({ what: 'form', condition }, pub('sun'));
  expect(html.indexOf(DRIVERS[5].code)).toBeLessThan(html.indexOf(DRIVERS[0].code));
  expect(html.indexOf(DRIVERS[2].code)).toBeGreaterThan(html.indexOf(DRIVERS[0].code));
  expect(html).toContain('−0.40');
  expect(html).toContain('+0.30');
});
