import { describe, expect, it } from 'vitest';
import { formatLocalDateTime, isValidLocalDateTime, parseDayFirstDateTime } from './localDateTime';

describe('local date/time input', () => {
  it('accepts blank filters and a valid leap day', () => {
    expect(isValidLocalDateTime('')).toBe(true);
    expect(isValidLocalDateTime('2024-02-29T23:59')).toBe(true);
    expect(parseDayFirstDateTime('29/02/2024 23:59')).toBe('2024-02-29T23:59');
  });

  it.each(['29/02/2026 10:00', '31/04/2026 10:00', '00/10/2026 10:00',
    '01/13/2026 10:00', '07/10/2026 24:00', '07/10/2026 10:60', '7/10/2026 10:00'])
  ('rejects invalid or incomplete text %s instead of rolling the date forward', value => {
    expect(parseDayFirstDateTime(value)).toBeNull();
  });

  it.each(['2026-02-29T10:00', '2026-04-31T10:00', '2026-10-07T24:00', '2026-10-07T10:00Z'])
  ('rejects invalid picker value %s', value => {
    expect(isValidLocalDateTime(value)).toBe(false);
  });
});

describe('local date/time presentation', () => {
  it.each(['2026-10-07 09:05', '2026-10-07T09:05:59', '2026-10-07T09:05:00+07:00'])
  ('formats %s without converting its timezone', value => {
    expect(formatLocalDateTime(value)).toBe('07/10/2026 09:05');
  });

  it('keeps existing display text and supplies a missing-value placeholder', () => {
    expect(formatLocalDateTime('07/10/2026 09:05')).toBe('07/10/2026 09:05');
    expect(formatLocalDateTime(null)).toBe('-');
  });
});
