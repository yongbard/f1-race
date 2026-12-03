import { nextAction, type Status } from './cycle';
import { roundStart } from '../sim/schedule';

const T = roundStart(600);
const S = (o: Record<number, Status>) => new Map(Object.entries(o).map(([k, v]) => [Number(k), v]));

test('처음 켜지면 지금 회차를 준비', () => {
  expect(nextAction(T + 5000, S({})).action).toEqual({ kind: 'prep', round: 600 });
});
test('준비된 지금 회차는 경기', () => {
  expect(nextAction(T + 5000, S({ 600: 'prepped' })).action).toEqual({ kind: 'race', round: 600 });
});
test('경기 뒤 다음 회차 준비, 배당, 그리고 쉼', () => {
  expect(nextAction(T + 6000, S({ 600: 'raced' })).action).toEqual({ kind: 'prep', round: 601 });
  expect(nextAction(T + 7000, S({ 600: 'raced', 601: 'prepped' })).action).toEqual({ kind: 'odds', round: 601 });
  expect(nextAction(T + 9000, S({ 600: 'raced', 601: 'ready' }))).toEqual({ action: null, wakeAt: roundStart(601) });
});
test('출발 전에는 경기하지 않는다', () => {
  expect(nextAction(roundStart(601) - 1, S({ 600: 'raced', 601: 'ready' })).action).toBeNull();
  expect(nextAction(roundStart(601), S({ 600: 'raced', 601: 'ready' })).action).toEqual({ kind: 'race', round: 601 });
});
test('늦게 깨어나면 준비된 회차만 따라잡는다', () => {
  const late = roundStart(603) + 1000;
  expect(nextAction(late, S({ 600: 'raced', 601: 'ready' })).action).toEqual({ kind: 'race', round: 601 });
  expect(nextAction(late, S({ 600: 'raced', 601: 'raced' })).action).toEqual({ kind: 'prep', round: 603 });
});
test('할 일이 있으면 wakeAt 은 지금', () => {
  expect(nextAction(T + 5000, S({})).wakeAt).toBe(T + 5000);
});
