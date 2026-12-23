import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { renderHook } from '@testing-library/react';
import { SeverityDonut, TrendChart } from '../components/Charts';
import { useTheme } from '../hooks/useTheme';
import { shortDate } from '../utils/format';

const trend = [
  { date: '2026-12-01', opened: 3, resolved: 1 },
  { date: '2026-12-02', opened: 0, resolved: 2 },
];

describe('TrendChart', () => {
  it('summarises the totals for screen readers', () => {
    render(<TrendChart trend={trend} />);
    expect(screen.getByRole('img', { name: 'Last 2 days: 3 incidents opened, 3 resolved' })).toBeInTheDocument();
  });

  it('draws an opened and a resolved bar per day', () => {
    const { container } = render(<TrendChart trend={trend} />);
    expect(container.querySelectorAll('.bar-opened')).toHaveLength(2);
    expect(container.querySelectorAll('.bar-resolved')).toHaveLength(2);
  });
});

describe('SeverityDonut', () => {
  it('shows the total and only draws non-empty segments', () => {
    const { container } = render(<SeverityDonut counts={{ SEV1: 2, SEV2: 0, SEV3: 1, SEV4: 0 }} />);
    expect(screen.getByRole('img', { name: '3 active incidents by severity' })).toBeInTheDocument();
    // 1 background track + 2 coloured segments (SEV2 and SEV4 are zero)
    expect(container.querySelectorAll('circle')).toHaveLength(3);
  });

  it('handles zero active incidents without dividing by zero', () => {
    const { container } = render(<SeverityDonut counts={{ SEV1: 0, SEV2: 0, SEV3: 0, SEV4: 0 }} />);
    expect(container.querySelectorAll('circle')).toHaveLength(1);
  });
});

describe('shortDate', () => {
  it('formats API days in UTC so they never shift a day', () => {
    expect(shortDate('2026-12-01')).toMatch(/Dec.*1|1.*Dec/);
  });
});

describe('useTheme', () => {
  beforeEach(() => localStorage.clear());

  it('toggles, applies data-theme and remembers the choice', () => {
    localStorage.setItem('opspulse-theme', 'light');
    const { result } = renderHook(() => useTheme());
    expect(document.documentElement.dataset.theme).toBe('light');

    act(() => result.current.toggle());
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('opspulse-theme')).toBe('dark');
  });
});
