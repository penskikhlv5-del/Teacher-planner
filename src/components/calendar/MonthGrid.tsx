import { useState } from 'react';
import { cn } from '../../lib/utils';
import { dateKeyToUtcDate, startOfMonthKey } from '../../lib/calendar';
import type { LessonOccurrence } from '../../types/domain';
import { LessonPill } from './LessonPill';

const WEEKDAYS = ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС'];

interface MonthGridProps {
  days: string[];
  rows: number;
  monthKey: string;
  todayKey: string;
  occurrencesByDate: Record<string, LessonOccurrence[]>;
  timeZone: string;
  onDayClick: (dateKey: string) => void;
  onOccurrenceClick: (occurrence: LessonOccurrence) => void;
}

export function MonthGrid({ days, rows, monthKey, todayKey, occurrencesByDate, timeZone, onDayClick, onOccurrenceClick }: MonthGridProps) {
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const currentMonth = startOfMonthKey(monthKey).slice(0, 7);

  return (
    <section className="month-calendar" aria-label="Календарь месяца" style={{ '--calendar-rows': rows } as React.CSSProperties}>
      <div className="weekday-row">{WEEKDAYS.map((day, index) => <div key={day} className={index > 4 ? 'weekend' : ''}>{day}</div>)}</div>
      <div className="month-grid">
        {days.map((day) => {
          const events = occurrencesByDate[day] ?? [];
          const visible = events.slice(0, 3);
          const more = events.length - visible.length;
          const outside = !day.startsWith(currentMonth);
          const isToday = day === todayKey;
          return (
            <div
              key={day}
              className={cn('day-cell', outside && 'outside-month', isToday && 'today')}
              role="button"
              tabIndex={0}
              onClick={() => onDayClick(day)}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onDayClick(day); }}
              aria-label={new Intl.DateTimeFormat('ru-RU', { dateStyle: 'full', timeZone: 'UTC' }).format(dateKeyToUtcDate(day))}
            >
              <span className="day-number">{Number(day.slice(-2))}</span>
              <div className="day-lessons">{visible.map((occurrence) => <LessonPill key={occurrence.key} occurrence={occurrence} timeZone={timeZone} compact onClick={() => onOccurrenceClick(occurrence)} />)}</div>
              {more > 0 && <button type="button" className="more-lessons" onClick={(event) => { event.stopPropagation(); setExpandedDay(day); }}>Ещё {more}</button>}
              {expandedDay === day && (
                <div className="day-popover" onClick={(event) => event.stopPropagation()}>
                  <header><strong>{new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(dateKeyToUtcDate(day))}</strong><button type="button" onClick={() => setExpandedDay(null)} aria-label="Закрыть">×</button></header>
                  <div>{events.map((occurrence) => <LessonPill key={occurrence.key} occurrence={occurrence} timeZone={timeZone} onClick={() => { setExpandedDay(null); onOccurrenceClick(occurrence); }} />)}</div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
