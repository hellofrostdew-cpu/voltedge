import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDecimalForInput, parseDecimal, slugify } from './utils';

test('formatDecimalForInput uses period decimals', () => {
  assert.equal(formatDecimalForInput(1.09), '1.09');
  assert.equal(formatDecimalForInput(9.55), '9.55');
  assert.equal(formatDecimalForInput('1,09'), '1.09');
  assert.equal(formatDecimalForInput('4,8'), '4.8');
});

test('parseDecimal accepts comma and period forms', () => {
  assert.equal(parseDecimal('1,09'), 1.09);
  assert.equal(parseDecimal('9.55'), 9.55);
});

test('slugify treats punctuation as word separators', () => {
  assert.equal(slugify('240W USB C to Type C Cable,Dual 540° Rotating'), '240w-usb-c-to-type-c-cable-dual-540-rotating');
});
