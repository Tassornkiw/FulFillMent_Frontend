import { describe, expect, it } from 'vitest';
import { formatMoney, formatQuantity } from './numberFormat';

describe('number presentation', () => {
  it.each([
    [0, '0.00'], [1200, '1,200.00'], ['1234.567', '1,234.57'], [-12.3, '-12.30'], [null, '0.00'],
  ])('formats money %s with exactly two decimals', (value, expected) => {
    expect(formatMoney(value)).toBe(expected);
  });

  it.each([
    [0, '0'], [1234, '1,234'], [2.5, '2.5'], ['1.23456', '1.235'],
  ])('formats quantity %s without unnecessary trailing zeros', (value, expected) => {
    expect(formatQuantity(value)).toBe(expected);
  });
});
