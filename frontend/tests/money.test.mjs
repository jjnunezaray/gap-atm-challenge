import assert from 'node:assert/strict';
import test from 'node:test';
import { formatMoney, validateAmount } from '../src/money.ts';

for (const value of ['0.01', '0.1', '1', '1.20', '100', '999999999.99']) {
  test(`accepts amount ${value}`, () => assert.equal(validateAmount(value), null));
}

for (const value of ['', '0', '0.00', '-1', '1.001', '1.000', '1,00', '1,000.00', '1e2', ' 1 ', 'NaN', '1000000000', '1\n', '.50', '1.']) {
  test(`rejects amount ${JSON.stringify(value)}`, () => assert.equal(typeof validateAmount(value), 'string'));
}

for (const [value, expected] of [
  ['0.00', '$0.00'],
  ['0.01', '$0.01'],
  ['0.30', '$0.30'],
  ['1000.50', '$1,000.50'],
  ['999999999.99', '$999,999,999.99'],
]) {
  test(`formats ${value} without numeric conversion`, () => assert.equal(formatMoney(value), expected));
}

test('rejects malformed server amounts instead of displaying a rounded value', () => {
  for (const value of ['1.001', '1.00\n', 'not-money']) {
    assert.throws(() => formatMoney(value), /invalid monetary amount/);
  }
});
