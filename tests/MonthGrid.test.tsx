import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MonthGrid } from '../src/components/calendar/MonthGrid';
import { getMonthGrid } from '../src/lib/calendar';

describe('MonthGrid', () => {
  it('renders every date and opens creation from a day', () => {
    const onDayClick = vi.fn();
    const grid = getMonthGrid('2026-08-15');
    render(<MonthGrid days={grid.days} rows={grid.rows} monthKey="2026-08-15" todayKey="2026-08-15" occurrencesByDate={{}} timeZone="Asia/Yekaterinburg" onDayClick={onDayClick} onOccurrenceClick={vi.fn()} />);
    const day = screen.getByRole('button', { name: /15 августа 2026/i });
    fireEvent.click(day);
    expect(onDayClick).toHaveBeenCalledWith('2026-08-15');
    expect(screen.getAllByRole('button', { name: /2026/i }).length).toBeGreaterThanOrEqual(35);
  });
});
