import { addMinutes } from 'date-fns';
import type { DateRange, LessonOccurrence, LessonSeries, OccurrenceOverride } from '../../types/domain';
import { addDaysToKey, isoWeekday, toDateKey, zonedLocalToUtc } from './date';

export function seriesOccursOn(series: LessonSeries, dateKey: string): boolean {
  if (series.deleted_at || dateKey < series.start_date) return false;
  if (series.repeat_until && dateKey > series.repeat_until) return false;
  if (series.recurrence_kind === 'single') return dateKey === series.start_date;
  return series.weekdays.includes(isoWeekday(dateKey));
}

export function expandSeries(
  series: LessonSeries[],
  overrides: OccurrenceOverride[],
  range: DateRange,
  displayTimeZone: string,
): LessonOccurrence[] {
  const overrideByKey = new Map(overrides.map((item) => [`${item.series_id}:${item.occurrence_date}`, item]));
  const result: LessonOccurrence[] = [];
  const paddedStart = addDaysToKey(range.start, -2);
  const paddedEnd = addDaysToKey(range.end, 2);

  for (const item of series) {
    for (let key = paddedStart; key <= paddedEnd; key = addDaysToKey(key, 1)) {
      if (!seriesOccursOn(item, key)) continue;
      const override = overrideByKey.get(`${item.id}:${key}`);
      if (override?.is_deleted) continue;

      const originalStart = zonedLocalToUtc(key, item.local_start_time, item.source_timezone);
      const start = override?.actual_start_at ? new Date(override.actual_start_at) : originalStart;
      const duration = override?.duration_minutes ?? item.duration_minutes;
      const occurrence: LessonOccurrence = {
        key: `${item.id}:${key}`,
        series: item,
        occurrenceDate: key,
        startAt: start.toISOString(),
        endAt: addMinutes(start, duration).toISOString(),
        status: override?.status ?? 'scheduled',
        homework: override?.homework ?? '',
        note: override?.note ?? '',
        isPaid: override?.is_paid ?? false,
        paidAt: override?.paid_at ?? null,
        amount: override?.amount ?? item.default_amount,
        color: override?.color ?? item.color,
        cancellationReason: override?.cancellation_reason ?? '',
        rescheduledFromAt: override?.rescheduled_from_at ?? null,
        override,
      };

      const displayDate = toDateKey(start, displayTimeZone);
      if (displayDate >= range.start && displayDate <= range.end) result.push(occurrence);
    }
  }

  for (const override of overrides) {
    if (!override.actual_start_at || override.is_deleted) continue;
    const key = `${override.series_id}:${override.occurrence_date}`;
    if (result.some((occurrence) => occurrence.key === key)) continue;
    const item = series.find((candidate) => candidate.id === override.series_id);
    if (!item || item.deleted_at) continue;
    const displayDate = toDateKey(new Date(override.actual_start_at), displayTimeZone);
    if (displayDate < range.start || displayDate > range.end) continue;
    const start = new Date(override.actual_start_at);
    const duration = override.duration_minutes ?? item.duration_minutes;
    result.push({
      key,
      series: item,
      occurrenceDate: override.occurrence_date,
      startAt: start.toISOString(),
      endAt: addMinutes(start, duration).toISOString(),
      status: override.status ?? 'rescheduled',
      homework: override.homework ?? '',
      note: override.note ?? '',
      isPaid: override.is_paid ?? false,
      paidAt: override.paid_at,
      amount: override.amount ?? item.default_amount,
      color: override.color ?? item.color,
      cancellationReason: override.cancellation_reason ?? '',
      rescheduledFromAt: override.rescheduled_from_at,
      override,
    });
  }

  return result.sort((left, right) => left.startAt.localeCompare(right.startAt));
}

export function groupOccurrencesByDisplayDate(occurrences: LessonOccurrence[], timeZone: string) {
  return occurrences.reduce<Record<string, LessonOccurrence[]>>((groups, occurrence) => {
    const key = toDateKey(new Date(occurrence.startAt), timeZone);
    groups[key] ??= [];
    groups[key].push(occurrence);
    return groups;
  }, {});
}
