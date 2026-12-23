import { describe, it, expect } from 'vitest';
import { formatDuration, timeAgo, STATUS_TRANSITIONS, STATUSES } from '../utils/format';
import { getErrorMessage, getFieldErrors } from '../utils/errors';

describe('format utils', () => {
  it('formats durations', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(45)).toBe('45m');
    expect(formatDuration(60)).toBe('1h');
    expect(formatDuration(135)).toBe('2h 15m');
    expect(formatDuration(60 * 26)).toBe('1d 2h');
  });

  it('formats relative times', () => {
    const now = new Date('2026-01-01T12:00:00Z').getTime();
    expect(timeAgo(new Date(now - 10_000), now)).toBe('just now');
    expect(timeAgo(new Date(now - 5 * 60000), now)).toBe('5m ago');
  });

  it('client status workflow matches the list of statuses', () => {
    expect(Object.keys(STATUS_TRANSITIONS).sort()).toEqual([...STATUSES].sort());
  });
});

describe('error utils', () => {
  it('prefers the API error message', () => {
    const err = { response: { data: { error: { message: 'Nope', details: [{ field: 'title', message: 'Too short' }] } } } };
    expect(getErrorMessage(err)).toBe('Nope');
    expect(getFieldErrors(err)).toEqual({ title: 'Too short' });
  });

  it('explains network failures', () => {
    expect(getErrorMessage({ request: {} })).toMatch(/Cannot reach the server/);
    expect(getFieldErrors(new Error('x'))).toEqual({});
  });
});
