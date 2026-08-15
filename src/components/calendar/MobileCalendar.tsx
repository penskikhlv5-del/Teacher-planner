import { CalendarX2 } from 'lucide-react';
import type { CalendarView, LessonOccurrence } from '../../types/domain';
import { addDaysToKey, dateKeyToUtcDate, formatDayHeading, formatTimeInZone, startOfIsoWeekKey } from '../../lib/calendar';
import { cn, getTargetName } from '../../lib/utils';

interface MobileCalendarProps {
  view: CalendarView;
  anchorDate: string;
  todayKey: string;
  occurrencesByDate: Record<string, LessonOccurrence[]>;
  timeZone: string;
  onDayClick: (dateKey: string) => void;
  onOccurrenceClick: (occurrence: LessonOccurrence) => void;
}

export function MobileCalendar({ view, anchorDate, todayKey, occurrencesByDate, timeZone, onDayClick, onOccurrenceClick }: MobileCalendarProps) {
  const weekStart = startOfIsoWeekKey(anchorDate);
  const weekDays = Array.from({ length: 7 }, (_, index) => addDaysToKey(weekStart, index));
  const availableDates = view === 'week'
    ? weekDays
    : Object.keys(occurrencesByDate).filter((key) => occurrencesByDate[key].length).sort();

  if (view === 'list' && !availableDates.length) {
    return <section className="mobile-empty"><CalendarX2 size={30} /><h2>Уроков пока нет</h2><p>Добавьте занятие или измените фильтры.</p></section>;
  }

  return (
    <section className={cn('mobile-calendar', view === 'list' && 'list-view')} aria-label={view === 'week' ? 'Календарь недели' : 'Список уроков'}>
      {availableDates.map((day) => {
        const events = occurrencesByDate[day] ?? [];
        return (
          <article key={day} className={cn('mobile-day', day === todayKey && 'today')}>
            <button type="button" className="mobile-day-heading" onClick={() => onDayClick(day)}>
              <span>{formatDayHeading(day)}</span>
              <small>{events.length ? `${events.length} ${events.length === 1 ? 'урок' : 'урока'}` : 'Свободно'}</small>
            </button>
            {events.length ? (
              <div className="mobile-lesson-list">
                {events.map((occurrence) => (
                  <button key={occurrence.key} className={cn('mobile-lesson-card', `status-${occurrence.status}`)} onClick={() => onOccurrenceClick(occurrence)}>
                    <span className="mobile-lesson-time">{formatTimeInZone(occurrence.startAt, timeZone)}</span>
                    <span className="mobile-lesson-main"><strong>{getTargetName(occurrence.series)}</strong><small>{occurrence.series.subject || 'Урок'} · {occurrence.series.duration_minutes} мин</small></span>
                    <i style={{ background: occurrence.color }} />
                  </button>
                ))}
              </div>
            ) : view === 'week' ? <button className="add-inline" onClick={() => onDayClick(day)}>+ Добавить урок</button> : null}
          </article>
        );
      })}
      {view === 'week' && <p className="week-caption">{new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(dateKeyToUtcDate(anchorDate))}</p>}
    </section>
  );
}
