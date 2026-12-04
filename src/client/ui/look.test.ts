import { lookName } from './look';
import { COLORS } from '../../shared/spend';
import { TEAMS } from '../../sim/grid';

test('이름과 칭호는 이스케이프', () => {
  const html = lookName('<img>', { title: 'rank1', color: null, flag: null });
  expect(html).not.toContain('<img>');
  expect(html).toContain('시즌 챔피언');
});

test('범위 밖 색·깃발·모르는 칭호는 무시', () => {
  expect(lookName('abcd', { title: 'zzz', color: 99, flag: -1 })).toBe(lookName('abcd', null));
  expect(lookName('abcd', { title: null, color: 1.5, flag: 11 })).toBe(lookName('abcd', null));
});

test('색과 깃발', () => {
  const html = lookName('abcd', { title: null, color: 0, flag: 2 });
  expect(html).toContain(COLORS[0]);
  expect(html).toContain(TEAMS[2].color);
});
