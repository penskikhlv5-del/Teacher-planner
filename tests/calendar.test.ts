import { describe, expect, it } from 'vitest';
import { addDaysToKey, expandSeries, getMonthGrid, toDateKey, zonedLocalToUtc } from '../src/lib/calendar';
import type { LessonSeries, OccurrenceOverride } from '../src/types/domain';

function series(overrides: Partial<LessonSeries> = {}): LessonSeries {
  return {
    id: 'series-1', owner_id: 'owner-1', student_id: 'student-1', group_id: null, subject: 'Английский',
    recurrence_kind: 'weekly', start_date: '2026-08-01', local_start_time: '17:00:00', duration_minutes: 60,
    source_timezone: 'Asia/Yekaterinburg', weekdays: [1, 5], repeat_until: null, color: '#d89a28',
    default_amount: 1400, currency: 'RUB', deleted_at: null, created_at: '', updated_at: '',
    student: { id: 'student-1', owner_id: 'owner-1', name: 'Анна', color: '#d89a28', note: null, is_archived: false, created_at: '', updated_at: '' },
    group: null,
    ...overrides,
  };
}

function occurrenceOverride(overrides: Partial<OccurrenceOverride>): OccurrenceOverride {
  return {
    id: 'override-1', owner_id: 'owner-1', series_id: 'series-1', occurrence_date: '2026-08-03',
    rescheduled_from_at: null, actual_start_at: null, duration_minutes: null, status: null, homework: null,
    note: null, is_paid: null, paid_at: null, amount: null, color: null, cancellation_reason: null,
    is_deleted: false, created_at: '', updated_at: '', ...overrides,
  };
}

describe('month grid', () => {
  it('starts on Monday, includes adjacent days and keeps at least five rows', () => {
    const grid = getMonthGrid('2026-08-15');
    expect(grid.start).toBe('2026-07-27');
    expect(grid.end).toBe('2026-09-06');
    expect(grid.rows).toBe(6);
    expect(grid.days).toHaveLength(42);
  });

  it('moves safely across year boundary', () => {
    expect(addDaysToKey('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('recurrence and exceptions', () => {
  it('expands selected weekdays only inside the requested range', () => {
    const result = expandSeries([series()], [], { start: '2026-08-01', end: '2026-08-10' }, 'Asia/Yekaterinburg');
    expect(result.map((item) => item.occurrenceDate)).toEqual(['2026-08-03', '2026-08-07', '2026-08-10']);
  });

  it('stops at repeat_until', () => {
    const result = expandSeries([series({ repeat_until: '2026-08-07' })], [], { start: '2026-08-01', end: '2026-08-31' }, 'Asia/Yekaterinburg');
    expect(result.map((item) => item.occurrenceDate)).toEqual(['2026-08-03', '2026-08-07']);
  });

  it('hides the whole soft-deleted series', () => {
    const result = expandSeries([series({ deleted_at: '2026-08-02T10:00:00Z' })], [], { start: '2026-08-01', end: '2026-08-31' }, 'Asia/Yekaterinburg');
    expect(result).toEqual([]);
  });

  it('deletes only one occurrence', () => {
    const result = expandSeries([series()], [occurrenceOverride({ is_deleted: true })], { start: '2026-08-01', end: '2026-08-10' }, 'Asia/Yekaterinburg');
    expect(result.map((item) => item.occurrenceDate)).toEqual(['2026-08-07', '2026-08-10']);
  });

  it('keeps a cancelled lesson visible', () => {
    const result = expandSeries([series()], [occurrenceOverride({ status: 'cancelled' })], { start: '2026-08-03', end: '2026-08-03' }, 'Asia/Yekaterinburg');
    expect(result).toHaveLength(1);
    expect(result[0].status).toBe('cancelled');
  });

  it('moves an occurrence without duplicating it', () => {
    const moved = zonedLocalToUtc('2026-08-04', '18:30', 'Asia/Yekaterinburg').toISOString();
    const result = expandSeries([series()], [occurrenceOverride({ actual_start_at: moved, status: 'rescheduled' })], { start: '2026-08-01', end: '2026-08-10' }, 'Asia/Yekaterinburg');
    expect(result.filter((item) => item.key === 'series-1:2026-08-03')).toHaveLength(1);
    expect(toDateKey(new Date(result.find((item) => item.key === 'series-1:2026-08-03')!.startAt), 'Asia/Yekaterinburg')).toBe('2026-08-04');
  });

  it('moves an occurrence across year boundary', () => {
    const newYearSeries = series({ start_date: '2026-12-28', weekdays: [1] });
    const moved = zonedLocalToUtc('2027-01-02', '09:00', 'Asia/Yekaterinburg').toISOString();
    const override = occurrenceOverride({ occurrence_date: '2026-12-28', actual_start_at: moved, status: 'rescheduled' });
    const result = expandSeries([newYearSeries], [override], { start: '2027-01-01', end: '2027-01-03' }, 'Asia/Yekaterinburg');
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ occurrenceDate: '2026-12-28', status: 'rescheduled' });
  });

  it('uses a manually confirmed completed status', () => {
    const result = expandSeries([series()], [occurrenceOverride({ status: 'completed' })], { start: '2026-08-03', end: '2026-08-03' }, 'Asia/Yekaterinburg');
    expect(result[0].status).toBe('completed');
  });

  it('keeps homework and payment on one occurrence', () => {
    const result = expandSeries([series()], [occurrenceOverride({ homework: 'Unit 4', is_paid: true })], { start: '2026-08-01', end: '2026-08-10' }, 'Asia/Yekaterinburg');
    expect(result.find((item) => item.occurrenceDate === '2026-08-03')).toMatchObject({ homework: 'Unit 4', isPaid: true });
    expect(result.find((item) => item.occurrenceDate === '2026-08-07')).toMatchObject({ homework: '', isPaid: false });
  });
});

describe('time zones', () => {
  it('shows the same event at different local times', () => {
    const instant = zonedLocalToUtc('2026-08-03', '17:00', 'Asia/Yekaterinburg');
    expect(instant.toISOString()).toBe('2026-08-03T12:00:00.000Z');
    expect(toDateKey(instant, 'Europe/Moscow')).toBe('2026-08-03');
  });

  it('respects DST instead of a fixed offset', () => {
    const winter = zonedLocalToUtc('2026-01-15', '10:00', 'Europe/Berlin');
    const summer = zonedLocalToUtc('2026-07-15', '10:00', 'Europe/Berlin');
    expect(winter.getUTCHours()).toBe(9);
    expect(summer.getUTCHours()).toBe(8);
  });

  it('can move a displayed event to the previous day after changing zone', () => {
    const instant = zonedLocalToUtc('2026-08-03', '01:00', 'Asia/Yekaterinburg');
    expect(toDateKey(instant, 'Asia/Yekaterinburg')).toBe('2026-08-03');
    expect(toDateKey(instant, 'Europe/Moscow')).toBe('2026-08-02');
  });
});
