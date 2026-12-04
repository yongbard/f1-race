import { josa, roundLabel, betPhrase, TYRE_KO } from './ko';
import { DRIVERS, TEAMS } from '../../sim/grid';
import { setSeasonShift } from '../../shared/economy';

test('조사는 받침에 맞춰', () => {
  expect(josa('노리스', '이', '가')).toBe('노리스가');
  expect(josa('페르스타펜', '이', '가')).toBe('페르스타펜이');
  expect(josa('르클레르', '은', '는')).toBe('르클레르는');
});

test('모든 선수·팀에 한글 이름', () => {
  for (const d of DRIVERS) expect(d.ko).toMatch(/^[가-힣]+$/);
  for (const t of TEAMS) expect(t.ko).toMatch(/^[가-힣 ]+$/);
  expect(DRIVERS[0].ko).toBe('노리스');
  expect(TEAMS[0].ko).toBe('맥라렌');
});

test('경기 번호는 오늘 몇 번째', () => {
  expect(roundLabel(360 + 36)).toBe('오늘 37번째 경기');
  expect(roundLabel(360)).toBe('오늘 1번째 경기');
});

test('베팅 글은 문장으로', () => {
  expect(betPhrase('win', 0)).toBe('노리스가 1위로 들어온다');
  expect(betPhrase('top3', 4)).toBe('페르스타펜이 3위 안에 든다');
  expect(TYRE_KO).toEqual({ S: '소프트', H: '하드', W: '웨트' });
});

test('시즌 시작이 옮겨지면 경기 번호도 그 시각부터', () => {
  setSeasonShift(15 * 15);
  try {
    expect(roundLabel(225)).toBe('오늘 1번째 경기');
    expect(roundLabel(224)).toBe('오늘 360번째 경기');
  } finally {
    setSeasonShift(0);
  }
});
