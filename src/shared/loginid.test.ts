import { normalizeId, idToEmail, emailToName } from './loginid';

test('아이디 ↔ 가짜 이메일', () => {
  expect(normalizeId(' Abcd1 ')).toBe('abcd1');
  expect(normalizeId('ab')).toBeNull();
  expect(normalizeId('한글아이디')).toBeNull();
  expect(emailToName(idToEmail('abcd1'))).toBe('abcd1');
  expect(emailToName('abcd1@other.invalid')).toBeNull();
  expect(emailToName('ab@f1-race.invalid')).toBeNull();
});
